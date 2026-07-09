import { useState, useEffect, useCallback } from 'react';
import type { SiteRecord, CategoryGroup, Settings, TabHistoryEntry } from '../../types';
import { DEFAULT_SETTINGS } from '../../types';
import { CATEGORY_COLORS } from '../../utils/category';
import { formatTimeAgo } from '../../utils/domain';

const PLACEHOLDER_SVG = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" fill="%23e2e8f0"/></svg>';

function getFavicon(domain: string): string {
  if (domain.includes('.')) return `https://www.google.com/s2/favicons?domain=${domain}&sz=32`;
  return PLACEHOLDER_SVG;
}

function getColor(category: string): string {
  const mainCat = category.split('/')[0];
  return CATEGORY_COLORS[mainCat] || '#6b7280';
}

export default function App() {
  const [groups, setGroups] = useState<CategoryGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [cleaning, setCleaning] = useState(false);
  const [cleanResult, setCleanResult] = useState<string | null>(null);
  const [classifying, setClassifying] = useState(false);
  const [classifyResult, setClassifyResult] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<string | null>(null);
  const [importingBookmarks, setImportingBookmarks] = useState(false);
  const [bookmarkResult, setBookmarkResult] = useState<string | null>(null);
  const [topSites, setTopSites] = useState<SiteRecord[]>([]);
  const [viewMode, setViewMode] = useState<'category' | 'recent'>('category');
  const [recentTabs, setRecentTabs] = useState<TabHistoryEntry[]>([]);

  useEffect(() => {
    chrome.runtime.sendMessage({ type: 'GET_SETTINGS' }).then(s => {
      setSettings({ ...DEFAULT_SETTINGS, ...s });
    }).catch(() => {});
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [sitesData, top] = await Promise.all([
        chrome.runtime.sendMessage({ type: 'GET_SITES_BY_CATEGORY' }),
        chrome.runtime.sendMessage({ type: 'GET_TOP_SITES' }),
      ]);
      const sorted = (sitesData || []).sort(
        (a: CategoryGroup, b: CategoryGroup) => {
          if (a.category === '其他') return 1;
          if (b.category === '其他') return -1;
          return b.sites.length - a.sites.length;
        }
      );
      setGroups(sorted);
      setTopSites(top || []);
    } catch {
      setGroups([]);
      setTopSites([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const fetchRecentTabs = useCallback(async () => {
    try {
      const tabs = await chrome.runtime.sendMessage({ type: 'GET_RECENT_TABS' });
      setRecentTabs(tabs || []);
    } catch {
      setRecentTabs([]);
    }
  }, []);

  useEffect(() => {
    if (viewMode === 'recent') fetchRecentTabs();
  }, [viewMode, fetchRecentTabs]);

  const handleClean = async () => {
    setCleaning(true);
    setCleanResult(null);
    try {
      const result = await chrome.runtime.sendMessage({ type: 'ONE_CLICK_CLEAN' });
      if (result?.closed > 0) {
        setCleanResult(`已清理 ${result.closed} 个标签页`);
      } else {
        setCleanResult('没有需要清理的标签页');
      }
    } catch {
      setCleanResult('清理失败');
    }
    setCleaning(false);
    setTimeout(() => setCleanResult(null), 3000);
  };

  const handleClassify = async () => {
    setClassifying(true);
    setClassifyResult(null);
    try {
      const result = await chrome.runtime.sendMessage({ type: 'CLASSIFY_NOW' });
      if (result?.error) {
        setClassifyResult(result.error);
      } else if (result?.classified > 0) {
        setClassifyResult(`已分类 ${result.classified} 个网站`);
        fetchData();
      } else {
        setClassifyResult('所有网站已分类完毕');
      }
    } catch {
      setClassifyResult('分类失败');
    }
    setClassifying(false);
    setTimeout(() => setClassifyResult(null), 3000);
  };

  const handleExport = async () => {
    try {
      const data = await chrome.runtime.sendMessage({ type: 'EXPORT_DATA' });
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tab-ai-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  };

  const handleImportBookmarks = async () => {
    setImportingBookmarks(true);
    setBookmarkResult(null);
    try {
      const result = await chrome.runtime.sendMessage({ type: 'IMPORT_BOOKMARKS' });
      if (result?.error) {
        setBookmarkResult(`导入失败：${result.error}`);
      } else {
        setBookmarkResult(`已从收藏夹导入 ${result.imported} 个网页${result.skipped > 0 ? `（跳过 ${result.skipped} 个）` : ''}`);
        fetchData();
      }
    } catch {
      setBookmarkResult('导入失败');
    }
    setImportingBookmarks(false);
    setTimeout(() => setBookmarkResult(null), 5000);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportResult(null);
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const result = await chrome.runtime.sendMessage({ type: 'IMPORT_DATA', data });
      if (result?.error) {
        setImportResult(`导入失败：${result.error}`);
      } else {
        setImportResult(`成功导入 ${result?.imported ?? 0} 条新记录`);
        fetchData();
      }
    } catch {
      setImportResult('导入失败：文件格式错误');
    }
    setImporting(false);
    e.target.value = '';
    setTimeout(() => setImportResult(null), 5000);
  };

  const saveSettings = async (partial: Partial<Settings>) => {
    const updated = { ...settings, ...partial };
    setSettings(updated);
    await chrome.runtime.sendMessage({ type: 'SAVE_SETTINGS', settings: updated });
  };

  const filteredGroups = (() => {
    let result = groups;
    if (activeCategory) {
      result = result.filter(g => g.category === activeCategory);
    }
    if (searchQuery) {
      result = result.map(g => ({
        ...g,
        sites: g.sites.filter(s =>
          s.domain.toLowerCase().includes(searchQuery.toLowerCase()) ||
          s.title.toLowerCase().includes(searchQuery.toLowerCase())
        ),
      })).filter(g => g.sites.length > 0);
    }
    return result;
  })();

  const filteredRecentTabs = (() => {
    if (!searchQuery) return recentTabs;
    const q = searchQuery.toLowerCase();
    return recentTabs.filter(t =>
      t.domain.toLowerCase().includes(q) ||
      t.title.toLowerCase().includes(q)
    );
  })();

  const totalSites = groups.reduce((s, g) => s + g.sites.length, 0);

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="max-w-5xl mx-auto px-6 py-8">
        {/* Header */}
        <header className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-800">Tab AI</h1>
              <p className="text-sm text-slate-500 mt-1">
                AI 自动分类 · {groups.length} 个分类 · {totalSites} 个网站
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={handleClassify}
                disabled={classifying}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-500 text-white hover:bg-indigo-600 disabled:opacity-50 transition-colors flex items-center gap-1.5"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" />
                </svg>
                {classifying ? '分类中...' : 'AI 分类'}
              </button>
              <button
                onClick={handleClean}
                disabled={cleaning}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-red-500 text-white hover:bg-red-600 disabled:opacity-50 transition-colors flex items-center gap-1.5"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                {cleaning ? '清理中...' : '一键清理'}
              </button>
              <button
                onClick={handleImportBookmarks}
                disabled={importingBookmarks}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 disabled:opacity-50 transition-colors flex items-center gap-1.5"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                </svg>
                {importingBookmarks ? '导入中...' : '导入收藏夹'}
              </button>
              <button
                onClick={() => setShowSettings(true)}
                className="p-2 rounded-lg hover:bg-slate-200 text-slate-500 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </button>
            </div>
          </div>

          {/* Search */}
          <div className="relative">
            <svg
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
              fill="none" stroke="currentColor" viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="搜索域名或网站名..."
              className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          {cleanResult && (
            <p className="text-sm text-green-600 mt-2">{cleanResult}</p>
          )}
          {classifyResult && (
            <p className={`text-sm mt-2 ${classifyResult.includes('失败') || classifyResult.includes('未启用') ? 'text-red-500' : 'text-indigo-600'}`}>
              {classifyResult}
            </p>
          )}
          {bookmarkResult && (
            <p className={`text-sm mt-2 ${bookmarkResult.includes('失败') ? 'text-red-500' : 'text-emerald-600'}`}>
              {bookmarkResult}
            </p>
          )}

          {/* Quick Access - Top 10 */}
          {!loading && topSites.length > 0 && (
            <div className="mt-3">
              <div className="flex items-center gap-4 overflow-x-auto pb-1">
                {topSites.map(site => (
                  <a
                    key={site.domain}
                    href={site.urls[site.urls.length - 1] || `https://${site.domain}`}
                    title={`${site.title} · ${site.visitCount} 次访问`}
                    className="flex flex-col items-center gap-1 flex-shrink-0 w-16 group"
                  >
                    <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center group-hover:border-blue-300 group-hover:shadow-sm transition-all">
                      <img
                        src={getFavicon(site.domain)}
                        alt=""
                        className="w-6 h-6 rounded"
                        onError={e => {
                          (e.target as HTMLImageElement).src = PLACEHOLDER_SVG;
                        }}
                      />
                    </div>
                    <span className="text-xs text-slate-500 truncate w-full text-center group-hover:text-slate-700">
                      {site.title}
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Category tabs */}
          <div className="flex items-center gap-1 mt-3 overflow-x-auto pb-1">
            <button
              onClick={() => { setViewMode('category'); setActiveCategory(null); }}
              className={`flex-shrink-0 px-3 py-1.5 text-sm rounded-lg transition-colors whitespace-nowrap ${
                viewMode === 'category' && activeCategory === null
                  ? 'bg-blue-600 text-white font-medium'
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              全部
            </button>
            {viewMode === 'category' && groups.map(g => {
              const color = getColor(g.category);
              return (
                <button
                  key={g.category}
                  onClick={() => { setViewMode('category'); setActiveCategory(g.category); }}
                  className={`flex-shrink-0 px-3 py-1.5 text-sm rounded-lg transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                    activeCategory === g.category
                      ? 'text-white font-medium'
                      : 'text-slate-600 hover:bg-slate-200'
                  }`}
                  style={activeCategory === g.category ? { backgroundColor: color } : {}}
                >
                  <span
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: activeCategory === g.category ? '#fff' : color }}
                  />
                  {g.category}
                </button>
              );
            })}
            <button
              onClick={() => { setViewMode('recent'); setActiveCategory(null); }}
              className={`flex-shrink-0 px-3 py-1.5 text-sm rounded-lg transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                viewMode === 'recent'
                  ? 'bg-emerald-500 text-white font-medium'
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              最近访问
            </button>
          </div>
        </header>

        {/* Content */}
        {loading ? (
          <div className="flex items-center justify-center py-20 text-slate-400">
            <div className="animate-pulse">加载中...</div>
          </div>
        ) : viewMode === 'recent' ? (
          /* Recent tabs view */
          filteredRecentTabs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400">
              <svg className="w-16 h-16 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-base">
                {searchQuery ? '没有匹配的页面' : '还没有最近访问记录'}
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="divide-y divide-slate-100">
                {filteredRecentTabs.map(entry => (
                  <a
                    key={entry.id}
                    href={entry.url}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 transition-colors group"
                  >
                    <img
                      src={getFavicon(entry.domain)}
                      alt=""
                      className="w-5 h-5 rounded flex-shrink-0"
                      onError={e => {
                        (e.target as HTMLImageElement).src = PLACEHOLDER_SVG;
                      }}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-700 truncate">{entry.title}</p>
                      <p className="text-xs text-slate-400 truncate">{entry.domain}</p>
                    </div>
                    <span className="text-xs text-slate-400 flex-shrink-0">
                      {formatTimeAgo(entry.accessTime)}
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )
        ) : filteredGroups.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <svg className="w-16 h-16 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <p className="text-base">
              {searchQuery ? '没有匹配的网站' : '还没有浏览记录'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {filteredGroups.map(group => {
              const color = getColor(group.category);

              return (
                <section key={group.category} className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                  {/* Category header */}
                  <div className="flex items-center gap-3 px-5 py-3 border-b border-slate-100">
                    <span
                      className="w-3 h-3 rounded-full flex-shrink-0"
                      style={{ backgroundColor: color }}
                    />
                    <h2 className="text-sm font-semibold text-slate-700">{group.category}</h2>
                    <span className="text-xs text-slate-400">{group.sites.length} 个网站</span>
                  </div>

                  {/* Site grid */}
                  <div className="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
                    {group.sites.map(site => (
                      <a
                        key={site.domain}
                        href={site.urls[site.urls.length - 1] || `https://${site.domain}`}
                        className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg hover:bg-slate-50 border border-transparent hover:border-slate-200 transition-all group"
                      >
                        <img
                          src={getFavicon(site.domain)}
                          alt=""
                          className="w-5 h-5 rounded flex-shrink-0"
                          onError={e => {
                            (e.target as HTMLImageElement).src = PLACEHOLDER_SVG;
                          }}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-700 truncate">{site.title}</p>
                          <p className="text-xs text-slate-400 truncate">{site.domain}</p>
                        </div>
                        <span className="text-xs text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded flex-shrink-0 group-hover:hidden">
                          {site.visitCount}
                        </span>
                      </a>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      {/* Settings modal */}
      {showSettings && (
        <div className="fixed inset-0 z-50 bg-black/30 flex items-start justify-center pt-20">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-800">设置</h2>
              <button onClick={() => setShowSettings(false)} className="p-1 rounded-md hover:bg-slate-100 text-slate-400">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-5 space-y-4">
              <section>
                <h3 className="text-sm font-semibold text-slate-700 mb-3">AI 自动分类</h3>

                <label className="flex items-center justify-between mb-3">
                  <span className="text-sm text-slate-600">启用 DeepSeek AI 分类</span>
                  <Toggle
                    checked={settings.aiEnabled}
                    onChange={v => saveSettings({ aiEnabled: v })}
                  />
                </label>

                {settings.aiEnabled && (
                  <div className="space-y-3">
                    <div>
                      <label className="text-sm text-slate-600 block mb-1">API Key</label>
                      <input
                        type="password"
                        value={settings.aiApiKey}
                        onChange={e => saveSettings({ aiApiKey: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        placeholder="sk-..."
                      />
                    </div>
                    <div>
                      <label className="text-sm text-slate-600 block mb-1">API 地址 (可选，默认 DeepSeek)</label>
                      <input
                        type="text"
                        value={settings.aiApiBaseUrl}
                        onChange={e => saveSettings({ aiApiBaseUrl: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        placeholder="https://api.deepseek.com"
                      />
                      <p className="text-xs text-slate-400 mt-1">
                        兼容 OpenAI 格式的 API 地址。更换为 Ofox 等聚合 API 后可复用同一套 Key 体系。
                      </p>
                    </div>
                  </div>
                )}
              </section>

              <section>
                <h3 className="text-sm font-semibold text-slate-700 mb-3">数据管理</h3>

                <div className="flex gap-2 mb-3">
                  <button
                    onClick={handleExport}
                    className="flex-1 px-3 py-2 text-sm font-medium rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors"
                  >
                    导出数据
                  </button>
                  <label className="flex-1 px-3 py-2 text-sm font-medium rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer text-center">
                    {importing ? '导入中...' : '导入数据'}
                    <input
                      type="file"
                      accept=".json"
                      onChange={handleImport}
                      className="hidden"
                    />
                  </label>
                </div>

                {importResult && (
                  <p className={`text-xs ${importResult.includes('失败') ? 'text-red-500' : 'text-green-600'}`}>
                    {importResult}
                  </p>
                )}
                <p className="text-xs text-slate-400">
                  数据会自动备份到本地。重装扩展后数据将自动恢复。
                  也可手动导出 JSON 文件作为额外保障。
                </p>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={`relative w-9 h-5 rounded-full transition-colors ${
        checked ? 'bg-blue-600' : 'bg-slate-300'
      }`}
    >
      <span
        className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}
