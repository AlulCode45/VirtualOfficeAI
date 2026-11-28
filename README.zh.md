<p align="center">
  <img src="assets/virtual-office-logo.svg" alt="Virtual Office AI Logo" width="520" />
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-10B981.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Node.js-20%2B-339933.svg?logo=node.js&logoColor=white" alt="Node.js 20+" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6.svg?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/SQLite-Local%20Zero--Dep-0F766E.svg" alt="SQLite Local" />
  <img src="https://img.shields.io/badge/Observer-0%20Extra%20Tokens-F59E0B.svg" alt="0 Extra Tokens" />
</p>

# Virtual Office AI

[English](README.md) | [Bahasa Indonesia](README.id.md) | **简体中文**

专为 **Antigravity CLI (`agy`)** 打造的**本地优先、实时 2D 像素风虚拟办公室与多智能体角色编排器**——同时内置 **Claude Code**、**Codex** 与 **Gemini CLI** 适配接口。

在全屏交互式像素办公室中，实时观看你的 AI 团队（**Owner**、**PM**、**Frontend**、**Backend**、**QA** 以及自定义招聘角色）走动、交接任务工单、流式输出执行日志并跨会话共享上下文；Observer 模式下**零额外 Token 消耗**。

> **应用内交互指南**：点击右上角 **`?`** 按钮，或查看 [docs/USER_GUIDE.md](docs/USER_GUIDE.md)。

---

## 界面截图 (Screenshots)

<p align="center">
  <img src="assets/screenshots/office-day.png" alt="Virtual Office AI — 2D 像素办公室" width="100%" />
</p>

| 任务分组时间线与实时日志 | 设置弹窗（实时 `agy` 模型列表与 AI 路由） |
|---|---|
| <img src="assets/screenshots/work-timeline.png" alt="工作时间线与 PM 分组" width="100%" /> | <img src="assets/screenshots/settings-modal.png" alt="设置弹窗" width="100%" /> |

---

## 核心功能 (v1.0)

- **四阶段智能工作流（`Prompt → AI 分配 → 实时日志 → 格式化输出`）**：
  - 按 `⌘K` / `Ctrl+K` 在底部命令栏输入指令（默认 **`🧠 AI Auto-Assign`**）。
  - **AI Router** 自动分析意图并生成简短 **PM 任务分组标题**，分配给最合适的角色（支持自动降级为 0-Token 规则路由）。
  - **PM 自动分组折叠文件夹**：每次请求自动将路由原因、有序步骤、实时日志（支持 `Copy Log`）与完整 Markdown 报告（表格/清单/代码块）收纳在同一分组下。
- **本地 SQLite 持久化与团队共享上下文记忆**：
  - 零外部依赖本地 **SQLite**（`.vo-data/office.db`）按工作区保存历史任务、日志、输出与 `conversationId`，重启不丢失。
  - **跨角色共享上下文**：新指令自动附带最近已完成任务的精简摘要（约 300 tokens），让 Backend/Frontend 直接理解 QA 的审计结果。
- **Human-in-the-Loop（`✋ 等待回复` + `--conversation` 续接）**：
  - 检测到 Agent 提问时自动暂停后续流水线，提供快捷回复按钮，并通过 `--conversation` 无损继续原会话。
- **完整设置与角色管理（`⚙ Settings`）**：
  - 实时读取 `agy models` 列表、全局/单角色模型与推理强度、任务超时（`0 = 无限制`）、`--sandbox`、`--dangerously-skip-permissions` 与 `--add-dir` 目录管理；支持 `+ Hire` 招聘及删除自定义角色。
- **全屏动态像素办公室**：
  - 3 套主题（*Oak* / *Cyber* / *Matcha*）+ 昼夜切换（夜间工位暖光台灯、窗外雨星）、防重叠对话气泡、A* 寻路、办公室猫咪 **Mochi** 与 Lo-Fi 合成器/本地 MP3 音乐。

---

## 快速开始

```bash
git clone https://github.com/AlulCode45/VirtualOfficeAI.git
cd VirtualOfficeAI
npm install
npm run office
```

| 服务 | 本地地址 |
|---|---|
| **Virtual Office 2D HQ** | `http://127.0.0.1:5173/` |
| **Live Task Monitor Server** | `http://127.0.0.1:4174/` |
| **Bridge & Orchestrator API** | `http://127.0.0.1:4173` |

在任意外部项目中使用（数据库按项目自动隔离）：

```bash
node scripts/start-office.mjs --workspace /path/to/your-project
```

---

## 开源许可 (License)

本项目采用 **[MIT License](LICENSE)** 开源。

- **第三方与本地数据排除声明**：本地音频文件（`assets/audio/*.mp3|wav|ogg`）、运行时 SQLite/日志（`.vo-data/`）以及可选第三方商业素材包（`assets/ModernOffice2DProps_v1.0/`）均已通过 `.gitignore` 排除，不包含在本仓库 MIT 许可范围内。
