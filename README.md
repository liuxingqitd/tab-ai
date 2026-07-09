# Tab AI

<p align="center">
  <img src="screenshots/tabai-screenshot.png" alt="Tab AI 截图" width="800" />
</p>

AI 驱动的 Chrome 标签页管理器。替代浏览器新标签页，自动整理你的浏览历史并按 AI 分类展示，支持一键清理重复和闲置标签页。

## 功能

- **智能分类** — 接入 AI 自动将网站分类（开发、设计、新闻、购物等），无需手动整理
- **域名聚合** — 按域名去重展示浏览历史，每个网站只保留一条记录
- **一键清理** — 自动关闭重复标签页、同域名重复页面和空白页
- **搜索过滤** — 按域名或网站名快速搜索
- **数据备份** — 支持 JSON 导入/导出，数据本地存储，不依赖云端

## 安装

### 从源码构建

需要 Node.js >= 18 和 pnpm：

```bash
# 进入扩展目录
cd extension

# 安装依赖
pnpm install

# 构建
pnpm build
```

构建产物在 `extension/.output/chrome-mv3/`。

### 加载到 Chrome

1. 打开 `chrome://extensions`
2. 开启右上角「开发者模式」
3. 点击「加载已解压的扩展程序」
4. 选择 `extension/.output/chrome-mv3/` 目录
5. 打开新标签页即可看到 Tab AI

## 使用 AI 分类

Tab AI 默认使用 DeepSeek API 进行网站分类：

1. 点击右上角齿轮图标打开设置
2. 开启「启用 AI 分类」
3. 填入你的 [DeepSeek API Key](https://platform.deepseek.com/api_keys)
4. 点击「AI 分类」按钮即可自动分类所有网站

## 许可证

MIT
