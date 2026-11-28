<p align="center">
  <img src="assets/virtual-office-logo.svg" alt="Virtual Office AI Logo" width="520" />
</p>

# Virtual Office AI

[English](README.md) | [Bahasa Indonesia](README.id.md) | **简体中文**

面向 **Antigravity CLI (`agy`)** 的**本地优先（Local-First）实时 2D 像素风虚拟办公室与多智能体角色编排工具**，同时内置 **Claude Code**、**Codex** 与 **Gemini CLI** 的多 CLI 适配器。

在全屏互动像素办公室中实时观察你的 AI 团队（**Owner**、**Project Manager**、**Frontend**、**Backend**、**QA**，以及你随时招募的自定义角色）工作、走动、交接任务工单并流式输出排版精美的执行结果 —— 观察者模式（Observer Mode）**0 额外 LLM Token 消耗**。

> **应用内交互指南**：点击办公室右上角的 **`? Guide`** 按钮，或查阅详细文档 [docs/USER_GUIDE.md](docs/USER_GUIDE.md)。

---

## 核心特性 (v0.5)

- **像 CLI 一样简单的底部命令栏 + 顺序工作时间线（Work Timeline）**：
  - 在底部 **Spotlight Command Bar** 中输入指令并按 **`Enter`** 即可启动，无需在多个弹窗间来回切换。
  - 选择 **`★ Tim Urut (PM → BE → FE → QA)`** 自动按顺序依次执行多角色流水线（每个角色都会继承上一步的精简摘要，杜绝并发冲突），或单独指定某个角色。
  - 右侧统一 **Work Timeline 面板**展示阶段进度条（`PM → BACKEND → FRONTEND → QA`）、按顺序排列的任务卡片（`#1 -> #2 -> #3 -> #4`）、Markdown 富文本输出（支持 `Copy` / 全屏阅读 `Perbesar ↗`）、修改文件及 Token 统计。
- **全屏沉浸式像素办公室 (`100vw x 100vh`)**：
  - 铺满视口的 2D 俯视角 RPG 办公室，包含 5 大功能分区（*高管区*、*PM 规划区*、*茶水间*、*工程研发区*、*QA 测试实验室*）。
  - **3 套室内主题**：*Warm Oak（暖橡木）*、*Cyber（赛博霓虹）*、*Matcha（抹茶工作室）* + **日/夜模式切换**（白天飘云与阳光尘埃；夜晚星光、窗外细雨与显示器微光）。
  - **电影级镜头控制**：滚轮缩放、拖拽平移，以及 **`FOLLOW CAM`** 平滑跟随正在行走的智能体。
  - **零 Token 办公生态**：4 方向像素角色 + *A\* 寻路*、物理走动交接与飞行 `TASK` 工单、空闲茶水间咖啡休息、角色间闲聊互动、实时墙钟、动态看板白板、电视活跃度波形，以及可抚摸的办公室橘猫（**Mochi**）。
- **交互式像素服务器机柜与独立监控台**：
  - 直接点击办公室内的**服务器机柜**（或访问 `http://127.0.0.1:4174/`），实时查看运行中任务、耗时、PID、**Token 用量**、修改文件列表、Markdown 富文本输出（支持一键 `Copy` 与全屏阅读 `Perbesar ↗`）以及即时 **Cancel**。
- **会话回放 (`FR-011`, 0 Token)**：
  - 在服务器机柜的 **`SESSION REPLAY`** 标签页中，按日期加载 `.vo-data/events-*.ndjson` 日志，支持时间轴拖拽或在 2D 办公室中以 `1x / 2x / 4x` 速度重演历史协作过程。
- **省 Token 的混合编排架构**：
  - **观察者模式（0 Token）**：`.agents/hooks.json` -> `scripts/vo-hook.mjs`（`120ms` 硬超时、*fail-open*、零提示词注入）-> 本地 Bridge 服务（`127.0.0.1:4173`）-> WebSocket `/ws/office`。
  - **编排者模式**：通过 `agy -p --output-format stream-json --effort <low|medium|high>` 按角色派发任务，自动加载精简 SOP（`.agents/skills/vo-role-*/SKILL.md`）。
  - **角色训练与招募（Role Trainer & Hire UI）**：在悬浮卡片中直接编辑 `SKILL.md` 或招募新角色（如 `DevOps`、`Designer`、`Security`）。
  - **团队任务流水线（Human-in-the-Loop）**：输入 1 个目标 -> 0 Token 生成多角色分工草案 -> 人工审核编辑 -> 一键 **Approve & Dispatch**。
- **混合治愈系音效**：
  - 内置 **Web Audio Lo-Fi 合成器**（日/夜自适应和弦 + 夜间细雨白噪音）、可独立开关的 **Micro SFX** 提示音，并支持本地 **自定义 MP3 播放**（放入 `assets/audio/`）。
- **本地优先安全机制**：
  - 严格绑定 `127.0.0.1`、WebSocket Origin 校验（防 CSWSH）、路径穿越防护，以及自动 **敏感信息脱敏**（`API_KEY`、`Bearer`、`sk-*`、`ghp_*`、`.env` -> `[REDACTED]`）。

---

## 环境要求

- **Node.js** `v20+`（已在 `v24.16.0` 验证）
- **Antigravity CLI (`agy`)** `v1.5.18+`（已加入 `PATH`）

---

## 安装配置与快速开始

### 1. 克隆仓库并检查环境
```bash
git clone https://github.com/AlulCode45/VirtualOfficeAI.git
cd VirtualOfficeAI

node -v          # 需要 Node.js v20+
agy --version    # 需要已在 PATH 中安装 Antigravity CLI (agy)
```

### 2. 安装依赖并一键启动
```bash
npm install
npm run office
```

一次启动全部本地服务（按一次 `Ctrl+C` 即可优雅关闭所有进程）：

| 服务 | 本地地址 |
|---|---|
| **Virtual Office 2D HQ（主界面）** | `http://127.0.0.1:5173/` |
| **Live Task Monitor Server（任务监控台）** | `http://127.0.0.1:4174/` |
| **Bridge & Orchestrator API** | `http://127.0.0.1:4173` |

### 3. 可选配置（环境变量与本地 MP3 音乐）

| 环境变量 | 默认值 | 说明 |
|---|---|---|
| `VO_PORT` | `4173` | 本地 Bridge 与 WebSocket 服务端口 |
| `VO_MONITOR_PORT` | `4174` | 独立任务监控台端口 |
| `VO_WORKSPACE_ROOT` | 当前仓库 | 智能体执行任务的目标项目目录 |
| `VO_HOOK_TIMEOUT_MS` | `120` | `scripts/vo-hook.mjs` 的 *fail-open* 硬超时时间（毫秒） |

- **直接指定其他项目目录启动**：
  ```bash
  node scripts/start-office.mjs --workspace /path/to/your-project
  ```
- **添加本地自定义 MP3 背景音乐（可选）**：
  ```bash
  mkdir -p assets/audio
  # 将 .mp3 / .ogg / .wav 文件放入 assets/audio/（已自动加入 .gitignore）
  ```

---

## 使用教程：在其他新项目中使用（仅需 1 条命令）

你**无需**把 `VirtualOfficeAI` 克隆到每个新项目中。只需在本地保留一份 `VirtualOfficeAI`，启动时指向你的目标项目目录即可：

```bash
cd VirtualOfficeAI
node scripts/start-office.mjs --workspace /path/to/your-new-project
```

脚本会自动完成以下全部准备工作：
1. 如果目标目录 `/path/to/your-new-project` 尚不存在，自动创建。
2. 自动将 `.agents/hooks.json` 与 5 个 `vo-role-*` 角色技能安装到目标项目（保留已有 Hook）。
3. 一次性启动所有本地服务 —— 打开浏览器访问 **`http://127.0.0.1:5173/`**。
4. 在底部 **Spotlight Command Bar** 中选择 **`★ Tim Urut (PM → BE → FE → QA)`**（或单个角色），输入目标（例如 *"构建一个 Simple POS 后端 API 与前端界面"*），按 **`Enter`** 发送。
5. 在右侧 **Work Timeline 面板**中按顺序（`#1 PM → #2 Backend → #3 Frontend → #4 QA`）实时阅读每一步的完整输出。

*（如需在其他项目中额外安装 Claude Code / 多 CLI 监听，可执行 `npm run vo:install -- /path/to/your-project --cli all`。）*

通用 Multi-CLI Hook 接入端点（支持 `agy`、`claude`、`codex`、`gemini`、`generic`）：
```text
POST http://127.0.0.1:4173/api/v1/hooks/:cli
```

---

## 开发与测试

```bash
npm run typecheck   # 全仓库 TypeScript 类型检查
npm run build       # 生产构建（shared / server / web）
npm run test:m1     # 集成与安全测试（Hook 容错、脱敏、CSWSH、角色、回放、多 CLI）
```

---

## 隐私与素材许可

- 本地音频文件（`assets/audio/*.mp3|wav|ogg`）、本地运行日志（`.vo-data/`）及第三方商业素材包（`assets/ModernOffice2DProps_v1.0/`）均已在 `.gitignore` 中排除。
