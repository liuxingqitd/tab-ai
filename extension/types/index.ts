export interface SiteRecord {
  id?: number;
  domain: string;
  title: string;
  favIconUrl?: string;
  category?: string;
  urls: string[];
  visitCount: number;
  firstVisitTime: number;
  lastVisitTime: number;
}

export interface CategoryGroup {
  category: string;
  sites: SiteRecord[];
}

export interface Settings {
  aiApiKey: string;
  aiEnabled: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  aiApiKey: '',
  aiEnabled: false,
};

export interface ClassificationResult {
  category: string;
  tags: string[];
}
