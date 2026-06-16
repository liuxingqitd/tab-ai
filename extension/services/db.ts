import Dexie, { type Table } from 'dexie';
import type { SiteRecord } from '../types';

export class TabAIDatabase extends Dexie {
  sites!: Table<SiteRecord, number>;

  constructor() {
    super('TabAIv2');
    this.version(1).stores({
      sites: '++id, &domain, category, lastVisitTime',
    });
    this.version(2).stores({
      sites: '++id, &domain, category, lastVisitTime, visitCount',
    });
  }
}

export const db = new TabAIDatabase();

export async function upsertSite(
  site: {
    domain: string;
    title: string;
    url: string;
    favIconUrl?: string;
  },
  shouldIncrement = true,
): Promise<void> {
  try {
    const existing = await db.sites.where('domain').equals(site.domain).first();

    if (existing) {
      const urls = existing.urls.includes(site.url)
        ? existing.urls
        : [...existing.urls, site.url].slice(-50);

      await db.sites.update(existing.id!, {
        title: site.title || existing.title,
        favIconUrl: site.favIconUrl || existing.favIconUrl,
        urls,
        visitCount: shouldIncrement ? existing.visitCount + 1 : existing.visitCount,
        lastVisitTime: Date.now(),
      });
    } else {
      await db.sites.add({
        domain: site.domain,
        title: site.title,
        favIconUrl: site.favIconUrl,
        urls: [site.url],
        visitCount: shouldIncrement ? 1 : 0,
        firstVisitTime: Date.now(),
        lastVisitTime: Date.now(),
      });
    }
  } catch {
    // silently ignore errors during tab tracking
  }
}

export async function getAllSites(): Promise<SiteRecord[]> {
  return db.sites.orderBy('visitCount').reverse().toArray();
}

export async function getSitesByCategory(): Promise<Map<string, SiteRecord[]>> {
  const sites = await db.sites.orderBy('visitCount').reverse().toArray();
  const map = new Map<string, SiteRecord[]>();

  for (const site of sites) {
    const cat = site.category || '未分类';
    if (!map.has(cat)) map.set(cat, []);
    map.get(cat)!.push(site);
  }

  return map;
}

const BACKUP_KEY = 'site_backup';

export async function exportAllData(): Promise<SiteRecord[]> {
  return db.sites.toArray();
}

export async function importAllData(data: SiteRecord[]): Promise<number> {
  let imported = 0;
  await db.transaction('rw', db.sites, async () => {
    for (const record of data) {
      const existing = await db.sites.where('domain').equals(record.domain).first();
      if (existing) {
        await db.sites.update(existing.id!, {
          title: record.title || existing.title,
          favIconUrl: record.favIconUrl || existing.favIconUrl,
          category: record.category || existing.category,
          urls: [...new Set([...record.urls, ...existing.urls])].slice(-50),
          visitCount: existing.visitCount + record.visitCount,
          firstVisitTime: Math.min(existing.firstVisitTime, record.firstVisitTime),
          lastVisitTime: Math.max(existing.lastVisitTime, record.lastVisitTime),
        });
      } else {
        await db.sites.add({ ...record, id: undefined });
        imported++;
      }
    }
  });
  return imported;
}

export async function backupToStorage(): Promise<void> {
  const data = await exportAllData();
  await chrome.storage.local.set({ [BACKUP_KEY]: data });
}

export async function restoreFromStorage(): Promise<number> {
  const result = await chrome.storage.local.get(BACKUP_KEY);
  const data = result[BACKUP_KEY] as SiteRecord[] | undefined;
  if (!data || data.length === 0) return 0;

  const existingCount = await db.sites.count();
  if (existingCount > 0) return 0;

  return importAllData(data);
}

export async function searchSites(query: string): Promise<SiteRecord[]> {
  const q = query.toLowerCase();
  const all = await db.sites.toArray();
  return all.filter(s =>
    s.domain.toLowerCase().includes(q) ||
    s.title.toLowerCase().includes(q) ||
    (s.category && s.category.toLowerCase().includes(q))
  );
}

export async function updateSiteCategory(domain: string, category: string): Promise<void> {
  try {
    const site = await db.sites.where('domain').equals(domain).first();
    if (site) {
      await db.sites.update(site.id!, { category });
    }
  } catch {
    // ignore
  }
}

export async function getCategoryCounts(): Promise<Record<string, number>> {
  const sites = await db.sites.toArray();
  const counts: Record<string, number> = {};
  for (const s of sites) {
    const cat = s.category || '未分类';
    counts[cat] = (counts[cat] || 0) + 1;
  }
  return counts;
}
