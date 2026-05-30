# T-Code 项目 GitHub 上传报告

## 项目概述

**T-Code** 是一款本地桌面 AI 智能助手应用，基于 Electron + React + Vite + Express 构建。它支持多种大语言模型（LLM）服务商，提供文件操作、Shell 执行、Markdown 渲染、工作区预览、自动化任务和可配置的模型路由等核心能力。

**仓库名称：** `t-code`
**可见性：** 公开（Public）
**许可证：** 未指定（建议后续添加 MIT 或其他开源许可证）

---

## 安全审查结果

### 已确认无风险

- **无硬编码 API Key**：所有 API 密钥均在运行时由用户输入，通过 localStorage 混淆存储（XOR + Base64 编码），不以明文形式存在于代码中
- **无 .env 文件**：项目中不存在任何 `.env` 文件
- **无证书/密钥文件**：不存在 `.pem`、`.key`、`.p12` 等文件
- **无日志文件**：不存在任何 `.log` 文件
- **无 node_modules**：依赖目录已被 `.gitignore` 排除
- **无构建产物**：`dist/`、`t-code-dist/` 等目录已被排除
- **无个人隐私信息**：代码中不包含用户名、邮箱、地址等个人信息
- **Vision API Key 保护**：视觉识别 API Key 仅存储在内存中，不持久化到 localStorage

### .gitignore 覆盖范围

```
# 运行时数据
.automations.json, .tmp-code-runner/, .workbuddy/, .codex/

# 构建产物
node_modules, dist, dist-ssr, t-code-dist/, release/

# 敏感文件
.env*, *.pem, *.key, *.p12, *.pfx, *.crt, *.cer, id_rsa*, *.sqlite, *.db

# 编辑器配置
.vscode/*, .idea, .DS_Store
```

---

## 项目架构

```
t-code/
├── electron/                    # Electron 桌面应用层
│   ├── main.js                  # 主进程：窗口管理、后端启动、IPC 处理
│   └── preload.js               # 预加载脚本：安全暴露 IPC 接口
├── public/                      # 静态资源
│   ├── icon.png                 # 应用图标
│   ├── favicon.svg              # 网站图标
│   └── icons.svg                # 图标集合
├── src/                         # React 前端源码
│   ├── components/              # UI 组件
│   │   ├── chat/                # 聊天界面组件
│   │   ├── common/              # 通用组件（GlassCard, NeonButton 等）
│   │   ├── connectors/          # 连接器菜单
│   │   ├── effects/             # 视觉特效（粒子场、网格、扫描线）
│   │   ├── layout/              # 布局组件（AppShell, StatusBar）
│   │   ├── model/               # 模型管理（ApiKeyManager, ModelSelector）
│   │   ├── opensource/          # 开源项目菜单
│   │   ├── right-panel/         # 右侧面板（文件树、预览）
│   │   ├── settings/            # 设置界面
│   │   └── sidebar/             # 侧边栏
│   ├── providers/               # LLM 提供商适配层
│   │   └── index.js             # 统一流式接口（OpenAI/Anthropic/Google/Zhipu）
│   ├── stores/                  # Zustand 状态管理
│   │   ├── chatStore.js         # 聊天状态
│   │   ├── modelStore.js        # 模型配置与 API Key 管理
│   │   ├── visionStore.js       # 视觉识别配置
│   │   ├── automationStore.js   # 自动化任务
│   │   ├── connectorStore.js    # 连接器
│   │   ├── skillsStore.js       # 技能系统
│   │   ├── workspaceStore.js    # 工作区
│   │   ├── previewStore.js      # 预览面板
│   │   ├── uiStore.js           # UI 状态
│   │   └── referenceStore.js    # 引用管理
│   ├── styles/                  # 样式文件
│   │   ├── index.css            # 主样式
│   │   ├── animations.css       # 动画
│   │   ├── glass.css            # 玻璃态效果
│   │   └── theme.css            # 主题变量
│   ├── tools/                   # 工具注册表
│   │   └── index.js             # 文件读写、Shell、搜索等工具定义
│   ├── utils/                   # 工具函数
│   │   ├── tokenStats.js        # Token 统计
│   │   ├── costTracker.js       # 成本追踪
│   │   ├── messageHelpers.js    # 消息辅助
│   │   ├── formatToolResult.js  # 工具结果格式化
│   │   ├── streamErrorRecovery.js # 流式错误恢复
│   │   └── pretextIntegration.js  # Pretext 集成
│   ├── App.jsx                  # 应用根组件
│   └── main.jsx                 # React 入口
├── server.cjs                   # Express 后端服务器（3000+ 行）
├── index.html                   # HTML 入口
├── package.json                 # 项目配置
├── vite.config.js               # Vite 构建配置
├── eslint.config.js             # ESLint 配置
└── .gitignore                   # Git 忽略规则
```

---

## 核心功能

### 1. 多模型支持

支持 8+ 个 LLM 服务商，统一通过流式接口调用：

| 服务商 | 模型示例 | 特性 |
|--------|---------|------|
| OpenAI | GPT-4o, GPT-4 Turbo, o1, o3-mini | 视觉、工具、推理 |
| Anthropic | Claude Sonnet 4, Claude Opus 4 | 视觉、工具、推理 |
| Google | Gemini 2.5 Pro, Gemini 2.0 Flash | 视觉、工具 |
| DeepSeek | DeepSeek-V3, DeepSeek-R1, V4 Pro | 工具、推理 |
| 通义千问 | Qwen-Max, Qwen-Plus, Qwen-Turbo | 工具 |
| 智谱GLM | GLM-4, GLM-4 Flash | 工具 |
| 月之暗面 | Moonshot v1 (8K/32K/128K) | 工具 |
| 自定义 | 任意 OpenAI 兼容接口 | 可配置 |

### 2. 智能模型选择

- **自动模式**：根据用户输入自动选择最佳模型（视觉→视觉模型，代码→工具模型，推理→推理模型）
- **能力检测**：自动识别模型的视觉、工具、推理能力
- **模型别名**：支持简写（如 `gpt4o` → `gpt-4o`）
- **自定义覆盖**：可为内置模型单独修改 API 地址和密钥

### 3. 后端服务器 (server.cjs)

Express 服务器提供以下 API：

- **文件操作**：读取、写入、编辑、删除、重命名、创建目录
- **Shell 执行**：前台/后台命令执行，支持超时控制
- **文档提取**：DOCX、XLSX、PPTX、PDF 文本提取
- **LLM 代理**：解决浏览器 CORS 限制，代理转发到 LLM API
- **网页代理**：iframe 嵌入外部网页
- **搜索引擎**：DuckDuckGo 搜索集成
- **网页抓取**：URL 内容获取与清理
- **代码运行**：Python 代码片段执行
- **文本分析**：统计、词频、句子分割
- **自动化系统**：定时任务管理，集成 Windows 任务计划程序
- **技能系统**：扫描和管理 WorkBuddy/OpenSource 技能
- **连接器**：内置 11 个常用办公/开发平台快捷入口
- **安全控制**：路径白名单、危险命令拦截、速率限制、域名白名单

### 4. Electron 桌面应用

- 自动启动后端服务器（使用 `ELECTRON_RUN_AS_NODE` 模式）
- 轮询等待后端就绪后加载页面
- IPC 通信：文件对话框、外部链接打开、路径操作
- 优雅关闭：SIGTERM → 等待 → 强制终止

### 5. UI/UX 特色

- **玻璃态设计**：GlassCard、毛玻璃效果
- **粒子场背景**：Three.js 驱动的动态粒子效果
- **网格叠加层**：科技感网格线
- **扫描线动画**：CRT 风格扫描线
- **霓虹按钮**：NeonButton 发光效果
- **主题系统**：可自定义主题色、背景图片、透明度
- **响应式布局**：可拖拽调整侧边栏和右侧面板宽度

### 6. 自动化系统

- 支持多种调度类型：单次、每日、每周、每月、定时间隔
- 动作类型：命令执行、URL 打开、AI Prompt 触发
- Windows 任务计划程序集成：支持唤醒电脑执行任务
- 任务持久化：存储在 `.automations.json` 文件

### 7. 安全机制

- **API Key 混淆**：基于机器特征的 XOR 编码，防止 localStorage 明文暴露
- **路径白名单**：后端限制文件访问范围
- **危险命令拦截**：阻止 `rm -rf /` 等破坏性命令
- **速率限制**：写入/删除操作 120 次/分钟
- **LLM 域名白名单**：仅允许已知 LLM API 主机
- **内网地址阻止**：网页代理拒绝访问 localhost 和内网地址

---

## 技术栈

| 层级 | 技术 | 版本 |
|------|------|------|
| 桌面框架 | Electron | ^42.0.1 |
| 前端框架 | React | ^19.2.5 |
| 构建工具 | Vite | ^8.0.10 |
| 后端框架 | Express | ^5.2.1 |
| 状态管理 | Zustand | ^5.0.13 |
| CSS 框架 | Tailwind CSS | ^4.3.0 |
| 动画库 | Framer Motion | ^12.38.0 |
| 3D 渲染 | Three.js | ^0.184.0 |
| Markdown | react-markdown + remark-gfm | ^10.1.0 |
| 图标库 | Lucide React | ^1.14.0 |
| 代码高亮 | react-syntax-highlighter | ^16.1.1 |
| 代码规范 | ESLint | ^10.2.1 |
| 打包工具 | electron-builder | ^26.8.1 |

---

## 上传文件清单

本次上传包含以下内容（共约 70+ 个源文件）：

### 核心代码文件
- `server.cjs` — 后端服务器（3039 行）
- `electron/main.js` — Electron 主进程（298 行）
- `electron/preload.js` — 预加载脚本（13 行）
- `src/providers/index.js` — LLM 提供商适配层（765 行）
- `src/stores/modelStore.js` — 模型状态管理（926 行）
- `src/stores/chatStore.js` — 聊天状态管理
- `src/tools/index.js` — 工具注册表
- `src/components/model/ApiKeyManager.jsx` — API Key 管理界面

### 配置文件
- `package.json` — 项目依赖与脚本
- `vite.config.js` — Vite 构建配置
- `eslint.config.js` — ESLint 规则
- `.gitignore` — Git 忽略规则
- `index.html` — HTML 入口模板

### UI 组件
- `src/App.jsx` — 应用根组件
- `src/main.jsx` — React 入口
- `src/components/layout/AppShell.jsx` — 主布局
- `src/components/chat/` — 聊天界面组件
- `src/components/sidebar/` — 侧边栏
- `src/components/settings/` — 设置界面
- `src/components/effects/` — 视觉特效
- `src/components/common/` — 通用组件

### 样式文件
- `src/styles/index.css` — 主样式
- `src/styles/animations.css` — 动画定义
- `src/styles/glass.css` — 玻璃态效果
- `src/styles/theme.css` — 主题变量

### 工具函数
- `src/utils/tokenStats.js` — Token 统计
- `src/utils/costTracker.js` — 成本追踪
- `src/utils/messageHelpers.js` — 消息辅助
- `src/utils/formatToolResult.js` — 结果格式化
- `src/utils/streamErrorRecovery.js` — 流式错误恢复

### 资源文件
- `public/icon.png` — 应用图标
- `public/favicon.svg` — 网站图标
- `public/icons.svg` — 图标集合
- `assets/icon.png` — 应用资源图标
- `build/icon.ico` — Windows 图标

### 已排除的文件
- `node_modules/` — 依赖包（约数百 MB）
- `dist/` — 构建产物
- `package-lock.json` — 锁定文件（可选排除）
- `.env*` — 环境变量
- `*.log` — 日志文件
- `.automations.json` — 运行时数据
- `.workbuddy/` — WorkBuddy 数据

---

## 使用说明

### 开发环境

```bash
# 安装依赖
npm install

# 启动开发服务器（同时启动前端和后端）
npm run dev

# 仅启动前端
npm run dev:frontend

# 仅启动后端
npm run dev:backend
```

开发模式下：
- 前端：`http://localhost:3000`
- 后端：`http://localhost:3001`

### 构建与打包

```bash
# 构建 Web 版本
npm run build

# 打包 Windows 桌面应用
npm run dist:win
```

### 环境变量

| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| `T_CODE_PORT` | 后端端口 | `3001` |
| `T_CODE_ROOTS` | 允许的文件系统根目录（分号分隔） | 当前目录 + 用户主目录 |
| `T_CODE_OPEN_SOURCE_ROOT` | 开源项目目录 | `~/OpenSourceProjects` |
| `TCODEVTOOLS` | 是否打开 DevTools（开发模式） | `1`（打开） |

---

## GitHub 上传操作

由于工作区环境暂时不可用，已生成一键推送脚本 `push-to-github.ps1`。

### 执行步骤

1. 打开 PowerShell
2. 进入项目目录：`cd C:\Users\23734\Desktop\claude_code_src-master\t-code`
3. 运行脚本：

```powershell
.\push-to-github.ps1 -GitHubToken "你的GitHub Token"
```

脚本将自动完成：
- 验证 Token 有效性
- 创建公开仓库 `t-code`
- 更新 `.gitignore`
- 初始化 Git 仓库
- 添加所有文件并提交
- 推送到 GitHub

### 安全提醒

- Token 仅在本地使用，不会被提交到仓库
- 推送完成后建议撤销或轮换 Token
- 撤销地址：https://github.com/settings/tokens

---

## 后续建议

1. **添加 LICENSE 文件**：建议添加 MIT 或其他开源许可证
2. **添加 .env.example**：提供环境变量示例文件
3. **完善 README**：添加截图、功能演示 GIF
4. **添加 CI/CD**：配置 GitHub Actions 进行自动构建和测试
5. **版本标签**：使用语义化版本号管理发布
6. **依赖审计**：定期检查 `npm audit` 确保依赖安全

---

*报告生成时间：2026年5月30日*
*项目路径：C:\Users\23734\Desktop\claude_code_src-master\t-code*
