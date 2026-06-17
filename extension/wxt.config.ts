import { defineConfig } from 'wxt';
import react from '@vitejs/plugin-react';

export default defineConfig({
  vite: () => ({
    plugins: [react()],
  }),
  manifest: {
    name: 'Tab AI',
    description: 'AI 驱动的标签页管理：自动分类网站、一键清理重复标签页',
    permissions: ['tabs', 'storage', 'alarms', 'bookmarks'],
    host_permissions: ['<all_urls>'],
    chrome_url_overrides: {
      newtab: 'newtab.html',
    },
    action: {
      default_title: 'Tab AI',
      default_icon: {
        '16': '/icons/icon-128.svg',
        '48': '/icons/icon-128.svg',
        '128': '/icons/icon-128.svg',
      },
    },
    icons: {
      '16': '/icons/icon-128.svg',
      '48': '/icons/icon-128.svg',
      '128': '/icons/icon-128.svg',
    },
  },
});
