interface CleanResult {
  closed: number;
  reasons: string[];
}

const BLANK_URLS = new Set(['about:blank', 'about:newtab']);
const NEWTAB_PREFIXES = ['chrome://newtab', 'edge://newtab', 'brave://newtab'];

function isEmptyTab(tab: chrome.tabs.Tab): boolean {
  if (!tab.url || tab.url === '') return true;
  if (BLANK_URLS.has(tab.url)) return true;
  if (NEWTAB_PREFIXES.some(p => tab.url!.startsWith(p))) return true;
  return false;
}

export async function oneClickClean(): Promise<CleanResult> {
  const allTabs = await chrome.tabs.query({});
  const toClose = new Set<number>();
  const reasons: string[] = [];

  // Helper: sort tabs so active one stays first (won't be closed)
  const sortActiveFirst = (tabs: chrome.tabs.Tab[]) =>
    tabs.sort((a, b) => (b.active ? 1 : 0) - (a.active ? 1 : 0));

  // Phase 0: Close empty / blank tabs (skip the active one)
  let emptyCount = 0;
  for (const tab of allTabs) {
    if (!tab.id || tab.pinned || tab.active) continue;
    if (isEmptyTab(tab)) {
      toClose.add(tab.id);
      emptyCount++;
    }
  }
  if (emptyCount > 0) {
    reasons.push(`${emptyCount} 个空白页面`);
  }

  // Phase 1: Exact duplicate URLs
  const urlMap = new Map<string, chrome.tabs.Tab[]>();
  for (const tab of allTabs) {
    if (!tab.id || !tab.url || tab.pinned) continue;
    if (toClose.has(tab.id)) continue;
    if (tab.url.startsWith('chrome://')) continue;
    if (!urlMap.has(tab.url)) urlMap.set(tab.url, []);
    urlMap.get(tab.url)!.push(tab);
  }

  for (const [url, tabs] of urlMap) {
    if (tabs.length > 1) {
      const sorted = sortActiveFirst(tabs);
      for (let i = 1; i < sorted.length; i++) {
        toClose.add(sorted[i].id!);
      }
      reasons.push(`${sorted.length - 1} 个重复页面 (${new URL(url).hostname})`);
    }
  }

  // Phase 2: Same domain duplicates — keep only 1 per hostname
  const domainMap = new Map<string, chrome.tabs.Tab[]>();
  for (const tab of allTabs) {
    if (!tab.id || !tab.url || tab.pinned) continue;
    if (toClose.has(tab.id)) continue;
    if (tab.url.startsWith('chrome://')) continue;
    try {
      const hostname = new URL(tab.url).hostname.replace(/^www\./, '');
      if (!domainMap.has(hostname)) domainMap.set(hostname, []);
      domainMap.get(hostname)!.push(tab);
    } catch { /* skip */ }
  }

  for (const [hostname, tabs] of domainMap) {
    if (tabs.length > 1) {
      const sorted = sortActiveFirst(tabs);
      for (let i = 1; i < sorted.length; i++) {
        toClose.add(sorted[i].id!);
      }
      reasons.push(`${sorted.length - 1} 个同域名页面 (${hostname})`);
    }
  }

  // Execute close
  for (const id of toClose) {
    try {
      await chrome.tabs.remove(id);
    } catch { /* tab may already be closed */ }
  }

  return { closed: toClose.size, reasons };
}
