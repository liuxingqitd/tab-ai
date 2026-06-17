import { upsertSite, restoreFromStorage, backupToStorage, exportAllData, importAllData, recordTabVisit, restoreTabHistoryFromStorage, backupTabHistoryToStorage } from '../../services/db';
import { importBookmarks } from '../../services/bookmarkImporter';
import { loadCacheFromStorage, saveCacheToStorage, classifyUncategorizedSites } from '../../services/aiClassifier';
import { oneClickClean } from '../../services/oneClickCleaner';
import { extractDomain } from '../../utils/domain';
import { DEFAULT_SETTINGS } from '../../types';

let initPromise: Promise<void> = Promise.resolve();

// 跟踪每个标签页最后一次记录的 URL，避免重复计数
const lastRecordedUrl = new Map<number, string>();

export default defineBackground(() => {
  loadCacheFromStorage().catch(() => {});

  initPromise = (async () => {
    const restored = await restoreFromStorage();
    if (restored > 0) console.log(`[TabAI] 已从备份恢复 ${restored} 条记录`);
    const thRestored = await restoreTabHistoryFromStorage();
    if (thRestored > 0) console.log(`[TabAI] 已从备份恢复 ${thRestored} 条历史记录`);
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (tab.id != null && tab.url) lastRecordedUrl.set(tab.id, tab.url);
      recordTab(tab, false);
    }
    await backupToStorage();
    await backupTabHistoryToStorage();
  })();

  chrome.tabs.onCreated.addListener(tab => { recordTab(tab, false); });
  chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete') recordTab(tab, true);
  });
  chrome.tabs.onRemoved.addListener(tabId => { lastRecordedUrl.delete(tabId); });

  chrome.alarms.create('periodicTasks', { periodInMinutes: 30 });
  chrome.alarms.onAlarm.addListener(alarm => {
    if (alarm.name === 'periodicTasks') {
      doPeriodicTasks().catch(() => {});
    }
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    handleMessage(message).then(sendResponse).catch(e => sendResponse({ error: String(e) }));
    return true;
  });
});

async function doPeriodicTasks() {
  const settings = await getSettings();
  if (settings.aiEnabled && settings.aiApiKey) {
    await classifyUncategorizedSites();
  }
  saveCacheToStorage().catch(() => {});
  backupToStorage().catch(() => {});
  backupTabHistoryToStorage().catch(() => {});
  chrome.storage.local.set({ settings }).catch(() => {});
}

function recordTab(tab: chrome.tabs.Tab, shouldIncrement: boolean) {
  if (!tab.id || !tab.url || tab.url.startsWith('chrome://')) return;

  const lastUrl = lastRecordedUrl.get(tab.id);
  if (shouldIncrement && lastUrl === tab.url) return;

  lastRecordedUrl.set(tab.id, tab.url);

  const domain = extractDomain(tab.url);
  upsertSite({
    domain,
    title: tab.title || domain,
    url: tab.url,
    favIconUrl: tab.favIconUrl,
  }, shouldIncrement).catch(() => {});

  recordTabVisit({
    url: tab.url,
    title: tab.title || domain,
    domain,
    favIconUrl: tab.favIconUrl,
  }).catch(() => {});
}

const SETTINGS_KEY = 'settings';

async function getSettings() {
  const local = await chrome.storage.local.get(SETTINGS_KEY);
  if (local.settings) return { ...DEFAULT_SETTINGS, ...local.settings };
  const sync = await chrome.storage.sync.get(SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...sync.settings };
}

async function handleMessage(message: { type: string; [key: string]: unknown }) {
  switch (message.type) {
    case 'GET_SITES':
      return getSites();
    case 'SEARCH_SITES':
      return searchSites(message.query as string);
    case 'GET_SITES_BY_CATEGORY':
      return getSitesByCategory();
    case 'GET_CATEGORY_COUNTS':
      return getCategoryCountsHandler();
    case 'ONE_CLICK_CLEAN':
      return oneClickClean();
    case 'GET_SETTINGS':
      return getSettings();
    case 'SAVE_SETTINGS':
      return saveSettings(message.settings);
    case 'CLASSIFY_NOW':
      return classifyNow();
    case 'EXPORT_DATA':
      return exportAllData();
    case 'IMPORT_DATA':
      return importDataHandler(message.data);
    case 'IMPORT_BOOKMARKS':
      return importBookmarksHandler();
    case 'GET_TOP_SITES':
      return getTopSites();
    case 'GET_RECENT_TABS':
      return getRecentTabsHandler();
    default:
      return { error: 'Unknown message type' };
  }
}

async function getSites() {
  await initPromise;
  const { getAllSites } = await import('../../services/db');
  return getAllSites();
}

async function searchSites(query: string) {
  await initPromise;
  const { searchSites: search } = await import('../../services/db');
  return search(query);
}

async function getSitesByCategory() {
  await initPromise;
  const { getSitesByCategory: getByCat } = await import('../../services/db');
  const map = await getByCat();
  return Array.from(map.entries()).map(([category, sites]) => ({ category, sites }));
}

async function getCategoryCountsHandler() {
  await initPromise;
  const { getCategoryCounts } = await import('../../services/db');
  return getCategoryCounts();
}

async function saveSettings(settings: unknown) {
  await chrome.storage.sync.set({ settings });
  await chrome.storage.local.set({ settings }).catch(() => {});
  const s = settings as any;
  if (s.aiEnabled && s.aiApiKey) {
    classifyUncategorizedSites().then(() => saveCacheToStorage()).catch(() => {});
  }
  return { success: true };
}

async function classifyNow() {
  const settings = await getSettings();
  if (!settings.aiEnabled || !settings.aiApiKey) {
    return { classified: 0, error: 'AI 未启用' };
  }
  const classified = await classifyUncategorizedSites();
  await saveCacheToStorage();
  return { classified };
}

async function importDataHandler(data: unknown) {
  if (!Array.isArray(data)) return { imported: 0, error: '无效的数据格式' };
  const imported = await importAllData(data);
  await backupToStorage();
  return { imported };
}

async function importBookmarksHandler() {
  const result = await importBookmarks();
  await backupToStorage();
  return result;
}

async function getTopSites() {
  await initPromise;
  const { db } = await import('../../services/db');
  return db.sites.orderBy('visitCount').reverse().limit(10).toArray();
}

async function getRecentTabsHandler() {
  await initPromise;
  const { getRecentTabs } = await import('../../services/db');
  return getRecentTabs(100);
}
