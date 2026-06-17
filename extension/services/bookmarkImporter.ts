import { extractDomain } from '../utils/domain';
import { upsertSite } from './db';

interface BookmarkTreeNode {
  id: string;
  parentId?: string;
  index?: number;
  url?: string;
  title: string;
  dateAdded?: number;
  children?: BookmarkTreeNode[];
}

async function flattenBookmarks(nodes: BookmarkTreeNode[]): Promise<BookmarkTreeNode[]> {
  const result: BookmarkTreeNode[] = [];
  for (const node of nodes) {
    if (node.url) {
      result.push(node);
    }
    if (node.children) {
      result.push(...(await flattenBookmarks(node.children)));
    }
  }
  return result;
}

export async function importBookmarks(): Promise<{ imported: number; skipped: number }> {
  const tree = await chrome.bookmarks.getTree();
  const bookmarks = await flattenBookmarks(tree);

  let imported = 0;
  let skipped = 0;

  for (const bm of bookmarks) {
    if (!bm.url || bm.url.startsWith('chrome://') || bm.url.startsWith('chrome-extension://')) {
      skipped++;
      continue;
    }

    try {
      const domain = extractDomain(bm.url);
      if (!domain) {
        skipped++;
        continue;
      }

      await upsertSite(
        {
          domain,
          title: bm.title || domain,
          url: bm.url,
        },
        false, // don't increment visitCount for imported bookmarks
      );
      imported++;
    } catch {
      skipped++;
    }
  }

  return { imported, skipped };
}
