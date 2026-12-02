# 造景 Studio · 商品图 Agent

本地运行的商品图创作工作台：React / Vinext 页面 + Node 服务端代理。没有嵌入 Dify 窗口，也没有模拟生成结果。

## GitHub Pages 介绍页

静态介绍页在 `docs/`，包含项目说明、真实商品图案例及本地使用方法。GitHub 仓库的 Settings → Pages 选择 `main` 分支和 `/docs` 目录即可发布。此公开页面不运行生图后端，也不要求访问者填写密钥。详细发布配置见 [docs/DEPLOY.md](docs/DEPLOY.md)。

## API Key 配置

推荐：启动项目后点击页面右上角 **API 设置**，填写自己的 Dify Chatflow 应用密钥，点击保存。密钥由本机后端加密保存，界面不回显，也不存入浏览器持久存储。公开仓库不包含任何已有凭据。

也可复制 `.env.example` 为 `.env`，填写 `DIFY_API_KEY=` 后启动。`.env` 已忽略，优先级高于界面保存的配置；修改后需重启。不要把密钥填进 docs、前端源码或 GitHub Pages 设置中。

## 启动

在 Finder 中双击 `启动造景.command`，然后打开 http://127.0.0.1:5173 。启动窗口保持打开，按 Ctrl+C 关闭服务。

也可在终端进入此目录运行 `node scripts/dev.mjs`（Node 24）。首次安装依赖使用 `pnpm install`，然后运行 `pnpm dev`。macOS 如使用 ChatGPT 应用内置的签名 Node，改用标准 Node；启动文件会自动选择本机可用的标准运行时。

## 使用与验收

1. 上传一张商品照片，或点击“试试这只茶碗”。图片只在浏览器内压缩，压缩后不超过 3,000,000 字节，支持 JPG、PNG、WebP、HEIC。
2. 选择尺寸：1:1、3:4、4:3、2:3、3:2、16:9、9:16；选择三类场景之一；数量为 1–4 张，默认 2。描述可留空。
3. 点击“生成”。观察对话中实时显示 Dify 工作流节点名称、阶段、经过时间。通常需要 1–2 分钟，实际取决于 Dify 模型，繁忙时更久。
4. 生成后查看图片墙，点击图片放大，按 Esc 关闭；每张图片可下载原文件。
5. 刷新页面，运行中的任务自动恢复进度连接；已结束的任务可从左侧最近创作打开。每次生成使用新的 Dify 会话，避免旧商品输入影响新参数。
6. 用浏览器 Network 查看 `/api/jobs`：浏览器只上传图片与参数，没有 Dify Authorization 头。密钥、解密材料及服务端源文件无法通过页面 URL 访问。

不包含自动化测试；使用类型检查、构建检查和人工浏览器/API 验收。

## Dify 接入

服务地址 `https://api.dify.ai/v1`。先用 `/files/upload` 上传，然后调用 `/chat-messages`，`response_mode: streaming`，上传与生成使用相同用户 ID。

已用 `/parameters` 确认此应用真实变量：

| 页面参数 | Dify inputs |
| --- | --- |
| 商品照片 | `product_image`，`type: image`、`transfer_method: local_file`、`upload_file_id` |
| 尺寸 | `ratio` |
| 场景 | `scene`，页面“人机交互场景”映射到应用现有的“人机交互场” |
| 数量 | `count`，始终显式传入 1–4，覆盖应用原有默认值 8 |

工作流节点事件用于实际进度，`workflow_finished` 用于确认完成；不显示虚构的完成百分比。图片链接从回复中的 Markdown、文件事件和最终 outputs 解析，保存到本地后再提供下载。返回数量与请求不符时会明确提示。失联时页面会重连本地任务流；服务端重启时旧运行任务标记为中断，不自动重复扣费重跑。

官方依据：[上传文件](https://docs.dify.ai/en/api-reference/files/upload-file)、[Chatflow 消息](https://docs.dify.ai/en/api-reference/chat-messages/send-chat-message)、[应用参数](https://docs.dify.ai/en/api-reference/applications/get-app-parameters)、[SSE 流事件](https://docs.dify.ai/en/api-reference/guides/streaming)。

## 密钥与本地数据

- API Key 仅由后端解密使用。没有 `NEXT_PUBLIC_` / `VITE_` 密钥变量，不把密钥加密后交给浏览器解密。
- `.secrets/dify.enc` 是 AES-256-GCM 密文；本地解密材料 `.secrets/master.key` 权限为 0600，目录权限 0700。它们均已 gitignore，并被 Vite 文件服务拒绝访问。
- 本地自动启动需要能读取解密材料，因此此方案保护浏览器/源码交付边界，不声称能防御已获得本机账户访问权限的人。部署时应把主密钥交给独立 Secret Manager，通过 `DIFY_MASTER_KEY` 注入；也支持服务端 `DIFY_API_KEY` 环境变量。
- 更新凭据：`node scripts/credentials.mjs setup`，交互式隐藏输入，不在命令行参数中写密钥。
- `.local-data/` 保存本地任务、上传图和结果，不提交版本库。任务通过 HttpOnly、SameSite=Strict Cookie 隔离，只监听本机地址，并校验 Host / Origin；不对外网开放。
- macOS 启动时读取现有系统 HTTP 代理设置，不修改系统配置。确保 Dify 可连通；服务未收到完成信号时不会伪装生成成功，也不会自动重复发起生成。

## 本次实际验收记录

- 本地原始商品图：工作区中的竹纹茶碗照片，未修改原文件。
- 直接调用 Dify：`1:1 / 两种都要 / 2 张` 成功，约 125 秒，两张 1024×1024 PNG 已保存在 `public/acceptance/`，页面侧栏可查看。
- 浏览器压缩：119 KB 原图转换为约 19 KB JPEG；生成按钮、三组参数、进度显示和刷新恢复已在页面验收。
- 自建后端完整链路：使用浏览器压缩后的照片，`1:1 / 两种都要 / 2 张` 成功；前端图片墙显示两张不同图片。Dify 重复签名链接通过地址及内容哈希去重。
- 两张原图下载接口均返回 200、`image/png`、attachment；下载内容与本地保存文件逐字节一致。
- 另一次 `3:4 / 纯商品展示场景 / 1 张` 调用出现 Dify `partial-succeeded` 且未出图。已修正该状态的错误提示，不会误报成功或自动重跑。
- TypeScript 检查、Vinext 构建通过。浏览器检查了窄屏布局、结果墙和大图预览；390px 下无水平溢出。
- 前端产物及源码扫描未发现明文 API Key；浏览器访问密文、主密钥及后端源码均返回 403。
- HEIC 转换已实现，尚未使用真实 HEIC 手机照片验证。大于 3 MB 图片的文件选择器验收受到浏览器工具阻塞，未计为通过。
