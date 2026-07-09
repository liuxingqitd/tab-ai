# 集成 Ofox AI

Tab AI 支持通过兼容 OpenAI 格式的 API 服务进行 AI 网站分类。你可以使用 [Ofox AI](https://ofox.ai) 的 API Key 来替代 DeepSeek，享受统一的 API 管理和更灵活的模型选择。

## 步骤

### 1. 注册 Ofox

前往 [ofox.ai](https://ofox.ai) 注册账号并获取 API Key。

### 2. 配置 Tab AI

1. 打开 Chrome 新标签页
2. 点击右上角齿轮图标 ⚙️ 打开设置
3. 开启「启用 AI 分类」
4. 在「API 地址」输入框中填入 Ofox 的 API 地址：`https://api.ofox.ai`
5. 在「API Key」输入框中填入你的 Ofox API Key
6. 关闭设置，点击「AI 分类」按钮即可

### 3. 验证

点击「AI 分类」后，系统会使用 Ofox 的 API 自动对浏览历史中的网站进行分类。分类完成后可在各个类别下查看结果。

## 注意事项

- 需要 Ofox 账户内有足够的余额
- 默认模型使用 `deepseek-chat`（Ofox 支持的模型均可，如有需要可自行修改源码中的 `MODEL` 常量）
- 数据全部存储在你的浏览器本地，不会上传到云端

## 相关链接

- [Ofox AI 官网](https://ofox.ai)
- [Ofox API 文档](https://docs.ofox.ai)
