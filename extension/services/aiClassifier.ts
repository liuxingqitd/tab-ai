import type { Settings, ClassificationResult } from '../types';

const MODEL = 'deepseek-chat';

const CLASSIFY_SITE_PROMPT = `你是一个网页分类助手。根据网站域名和名称，判断这个网站的分类。

## 分类体系
- 技术/开发：GitHub、Stack Overflow、掘金、文档、编程工具
- 工作：企业后台、邮件、文档协作、项目管理
- 学习：教程、课程、论文、知识库
- 新闻/资讯：科技媒体、财经、行业新闻
- 社交/社区：论坛、社交媒体、博客、问答平台
- 购物：电商、比价
- 娱乐：视频、音乐、游戏、动漫、小说
- 工具：翻译、格式转换、图片处理等在线工具
- 其他

## 输入
域名: {domain}
网站名: {title}

## 输出
只输出 JSON：
{"category": "技术/开发", "tags": ["代码托管", "开源"]}`;

async function getSettings(): Promise<Settings> {
  const { DEFAULT_SETTINGS } = await import('../types');
  const result = await chrome.storage.sync.get('settings');
  return { ...DEFAULT_SETTINGS, ...result.settings };
}

async function callAI(prompt: string): Promise<string | null> {
  const settings = await getSettings();
  if (!settings.aiEnabled || !settings.aiApiKey) return null;

  try {
    const baseUrl = settings.aiApiBaseUrl || 'https://api.deepseek.com';
    const response = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.aiApiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 128,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
      }),
    });

    if (!response.ok) return null;
    const data = await response.json();
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

function parseJSON(text: string): ClassificationResult | null {
  try {
    let jsonStr = text;
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) jsonStr = jsonMatch[1].trim();
    const result = JSON.parse(jsonStr);
    return {
      category: result.category || '其他',
      tags: result.tags || [],
    };
  } catch {
    return null;
  }
}

const classifyCache = new Map<string, ClassificationResult>();

export async function classifySite(
  domain: string,
  title: string,
): Promise<ClassificationResult | null> {
  if (classifyCache.has(domain)) {
    return classifyCache.get(domain)!;
  }

  const prompt = CLASSIFY_SITE_PROMPT
    .replace('{domain}', domain)
    .replace('{title}', title);

  const text = await callAI(prompt);
  if (!text) return null;

  const result = parseJSON(text);
  if (result) {
    classifyCache.set(domain, result);
  }
  return result;
}

export async function classifyUncategorizedSites(): Promise<number> {
  const { db, updateSiteCategory } = await import('./db');
  const allSites = await db.sites.toArray();
  const uncategorized = allSites.filter(s => !s.category);
  if (uncategorized.length === 0) return 0;

  let classified = 0;

  for (const site of uncategorized) {
    if (classifyCache.has(site.domain)) {
      const cached = classifyCache.get(site.domain)!;
      await updateSiteCategory(site.domain, cached.category).catch(() => {});
      classified++;
      continue;
    }

    const result = await classifySite(site.domain, site.title);
    if (result) {
      await updateSiteCategory(site.domain, result.category).catch(() => {});
      classified++;
    }

    await new Promise(r => setTimeout(r, 200));
  }

  return classified;
}

export async function loadCacheFromStorage(): Promise<void> {
  try {
    const result = await chrome.storage.local.get('classifyCache');
    if (result.classifyCache) {
      for (const [key, value] of Object.entries(result.classifyCache)) {
        classifyCache.set(key, value as ClassificationResult);
      }
    }
  } catch {
    // ignore
  }
}

export async function saveCacheToStorage(): Promise<void> {
  try {
    const obj: Record<string, ClassificationResult> = {};
    for (const [key, value] of classifyCache) {
      obj[key] = value;
    }
    await chrome.storage.local.set({ classifyCache: obj });
  } catch {
    // ignore
  }
}
