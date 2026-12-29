<div align="center">
  <img src="assets/logo.svg" alt="强化命中 Logo" width="76" height="76" />
  <h1>强化命中 · Antigravity Model Roles Panel</h1>
  <p>
    <strong>100% 本地、单对话真实 Token 与子代理模型遥测 · 缓存命中护盾 · 七步工程规范（1–7）· 独立顾问模式（6 条）· 可随时启停的四子智能体自主迭代闭环</strong>
  </p>
  <p>
    <img src="https://img.shields.io/badge/version-2.11.0-10B981?style=flat-square" alt="Version 2.11.0" />
    <img src="https://img.shields.io/badge/Antigravity-MCP%20App%20%2B%20Hooks%20%2B%20Subagents-0EA5E9?style=flat-square" alt="Antigravity Plugin" />
    <img src="https://img.shields.io/badge/license-MIT-8B5CF6?style=flat-square" alt="MIT License" />
    <img src="https://img.shields.io/badge/privacy-100%25%20Local-34D399?style=flat-square" alt="100% Local" />
  </p>
</div>

---

## 简介

**强化命中（`model-roles-panel`）** 是专为 **Google Antigravity** 打造的原生侧边栏与生命周期 Hook 一体化插件。

它直接读取本地 Antigravity 对话账本与子代理日志，在不上传任何云端数据的前提下，把日常高强度 AI 编程中最核心的四件事整合进同一个侧边面板：

1. **看得清**：800ms 实时跳动展示当前单对话的纯整数 Token 消耗、缓存命中率、精简 1–2 主力模型账单，以及**本对话每一个派生子代理的真实所用模型**。
2. **省得住**：防冷缓存无效重填、拦截 `node_modules`/锁文件/超大文件误读、生成去套娃无损 `/compact` 压缩口令、防止后台多会话抢占侧边栏焦点。
3. **管得严**：内置按对话独立开关的 **「七步工程规范（1–7）」** 与 **「独立顾问模式（6 条）」**，前者用 Hook 硬约束先理解/给两方案/破测/明文密钥拦截/删前清单/交付终审，后者专治模型讨好迎合、遇反驳滑跪与不报最坏风险。
4. **跑得快（且随时可控）**：内置 **「四子智能体自主迭代闭环（`auto-iterate`）」**（`主 → 子1 → 子2 → 子3 → 子4 → 主`），可在侧边栏选轮次一键启动、实时查看 4 个子代理各自所用模型，并支持**右上角开关 / 红色「停止迭代」按钮 / 口令随时硬中止**。

---

## 核心功能

### 1. 纯数字单对话实时 Token 与子代理模型遥测
- **纯整数无缩写账单**：实时展示「本次对话已用 / 当前对话总耗费 / 有效使用 Token」，杜绝 `K / M` 四舍五入造成的估算偏差。
- **精简 1–2 主力模型视图**：只高亮展示最关键的 **1–2 个模型**（当前活跃模型 + 消耗最高的第 2 模型，其余自动折叠为 `+N`），保持侧边栏清爽易读。
- **每个子代理真实模型透视**：联合读取本地 `conversation_summaries.db` 与各子代理 `transcript.jsonl`，在 **「本对话模型轨迹 & 子代理」** 卡片中逐条列出当前对话派生的全部子代理（`browser`、`research`、`self`、`iter-*` 等）的真实调用模型、执行步数与运行状态。

### 2. 缓存命中护盾与无损 `/compact`
- **冷缓存轻量提醒（默认不打断）**：检测对话空闲超时导致的 Prompt Cache 冷却风险，默认以 0 Token 轻量提示放行，不报红、不截停消息；如需严控重填费用，可在侧边栏手动开启「超时强拦」（同时自动放行 `继续`、`1`、`选择方案A`、自主迭代启停等短指令）。
- **智能限读保护**：拦截误读 `node_modules`、锁文件与超大无范围文件；当对大文件/构建产物做安全截断时，严格保留原始 `StartLine` 偏移，不会错误重置回第 1 行。
- **去套娃无损压缩**：自动生成保留核心目标、硬约束、关键文件路径与未完成验证项的 `/compact` 指令，并自动剥离历史重复包装，杜绝多轮压缩出现套娃文本。
- **多会话焦点防抢占**：优先锚定当前视图对应的对话 ID，避免后台并发任务抢走侧边栏显示焦点。

### 3. 统一「七步工程规范（1–7）」按对话护航
1–7 步完整收拢在同一面板内，支持**按对话独立开关**及**新对话默认开启**，由 `PreInvocation` / `PreToolUse` / `PostToolUse` / `Stop` 四个生命周期 Hook 联动执行：

| 步骤 | 规范名称 | 生效机制 |
| :---: | :--- | :--- |
| **1** | **先理解，再改动** | 规划阶段锁定写盘，要求先像新人上手一样讲清现有模块如何工作 |
| **2** | **先问清楚** | 需求或边界不明确时先向用户发问，禁止擅自写代码 |
| **3** | **遏制过度建设** | 必须给出 2 种最简方案，用户确认选定后自动解锁写盘（后续不再意外回锁） |
| **4** | **上线前先把它弄坏** | 列出生产环境可能出问题的场景，为最严重风险补齐并跑通真实测试 |
| **5** | **堵住安全漏洞** | 检测明文密钥（API Key / PAT / 私钥等）写盘直接硬拦截，要求先报告后修复 |
| **6** | **清理无用代码** | 删除不再使用的代码或文件前，必须先给用户展示清单并获批后再删 |
| **7** | **清楚你交付的是什么** | `Stop` 终审校验最终回复必须写清：**改了什么 / 没测试什么 / 你自己应该检查什么** |

### 4. 按对话开关「独立顾问模式（6 条）」
在侧边栏紧邻七步工程规范提供独立开关与「新对话默认开启」勾选（也支持对话口令 `进入独立顾问模式` / `退出独立顾问模式`），与七步规范互相独立，开启后每轮及 `/compact` 后自动注入以下 6 条准则：
1. 先挑我前提里的逻辑漏洞，别默认我对；
2. 没新证据，别因为我反驳就改口；
3. 我错了直接指出来，省掉客套；
4. 重大决定必须给反方视角和最坏风险；
5. 分开说「事实 / 推测 / 建议」，拿不准就直说；
6. 不为迎合而认同，也不为抬杠而反驳。

### 5. 内置四子智能体自主迭代闭环（`auto-iterate` · 可随时关闭与硬停止）

```mermaid
flowchart LR
    M0["主模型<br/>盘点现状与定调"] --> S1["子1 · iter-fortifier<br/>暴力强化现有能力并验证"]
    S1 --> S2["子2 · iter-innovator<br/>增加高杠杆创新机制并验证"]
    S2 --> S3["子3 · iter-systems-analyst<br/>严格只读 · 系统学全面诊断"]
    S3 --> S4["子4 · iter-refactorer<br/>全局拆解暴力删改重构并回归"]
    S4 --> M1["主模型<br/>总结现状与灵活决策"]
    M1 -- "继续下一轮" --> S1
    M1 -- "收敛交付" --> DONE["输出迭代账本<br/>.auto-iterate/history.md"]
```

- **双模式运行**：
  - **模式 A（全自动多轮闭环，默认推荐）**：通过 Antigravity `run_workflow` 执行内置 `scripts/auto_iterate_workflow.py`（自动使用内置 Python 3.13 运行时），按设定轮数（默认 `1/2/3` 轮，脚本最高支持 `10` 轮）自动接力并将每轮结果记录到项目 `.auto-iterate/history.md`。
  - **模式 B（交互式逐步推进）**：通过 `invoke_subagent` 依次调用插件注册的 4 个专职子代理 `iter-fortifier`、`iter-innovator`、`iter-systems-analyst`、`iter-refactorer`。
- **随时关闭与硬停止**：
  - 侧边栏「自主迭代」卡片右上角提供按对话 **「已开启 / 已关闭」主开关**，运行中显示红色 **「停止迭代」** 按钮，也支持在对话中直接输入 `关闭自主迭代` / `停止迭代`。
  - 关闭或停止后同时写入 `auto-iterate-sessions/<convId>.json` 与工作区 `.auto-iterate/STOP`：`auto_iterate_workflow.py` 在每步边界立即安全中止，`PreToolUse` Hook 硬拦截继续派生 `iter-*` 子代理或再次启动迭代脚本（即便七步规范关闭也同样生效）。
- **4 槽位真实模型一目了然**：原生贯通 `invoke_subagent` 与 `run_workflow` 派生子代理的父子追踪，卡片内固定列出 `子1`–`子4` 的当前状态、轮次/步数及从 `transcript.jsonl` 实测提取的真实所用模型（运行中持续保持红色「停止迭代」按钮在线，不会因主对话挂起等待后台工作流而提前消失）。

---

## 快速安装

### 1. 克隆到 Antigravity 插件目录

**Windows (PowerShell)：**
```powershell
git clone https://github.com/nihaoawoaini9-stack/antigravity-model-roles-panel.git "$env:USERPROFILE\.gemini\config\plugins\model-roles-panel"
cd "$env:USERPROFILE\.gemini\config\plugins\model-roles-panel"
npm ci
node scripts/build.mjs
```

**macOS / Linux：**
```bash
git clone https://github.com/nihaoawoaini9-stack/antigravity-model-roles-panel.git "$HOME/.gemini/config/plugins/model-roles-panel"
cd "$HOME/.gemini/config/plugins/model-roles-panel"
npm ci
node scripts/build.mjs
```

> 仓库已内置编译好的 `dist/app.html` 与 `dist/server.mjs`，克隆后执行 `npm ci` 安装 MCP SDK 依赖即可直接使用；如需修改前端界面再执行 `node scripts/build.mjs`。

### 2. 在 Antigravity 中启用
1. 打开 Antigravity 的 **Plugins Manager（插件管理）**，找到 **强化命中 (`model-roles-panel`)** 并启用。
2. 若面板未立即出现，重载插件或 MCP 服务后，点击侧边栏插件入口或在对话中输入：
   - `打开强化命中面板`
   - `开启本对话七步工程规范，先理解当前项目结构再给方案`
   - `用强化命中内置的自主迭代引擎，对当前项目执行 2 轮闭环迭代`

---

## 目录结构

```text
model-roles-panel/
├── plugin.json                     # Antigravity 插件清单与推荐提示词
├── mcp_config.json                 # 本地 MCP Server 入口配置（tracker）
├── hooks.json                      # PreInvocation / PreToolUse / PostToolUse / Stop 生命周期钩子
├── package.json                    # 依赖与版本号（Node.js ESM + MCP SDK + esbuild）
├── assets/
│   └── logo.svg                    # 插件图标
├── src/
│   └── ui.ts                       # 侧边栏 MCP App 前端源码（Token 看板 / 七步规范 / 自主迭代 / 子代理模型）
├── dist/
│   ├── server.mjs                  # MCP App 服务端（实时遥测、七步规范开关、自主迭代启停、子代理模型聚合）
│   └── app.html                    # 编译打包后的单文件侧边栏界面
├── scripts/
│   ├── build.mjs                   # esbuild 打包脚本（src/ui.ts + 内嵌样式 -> dist/app.html）
│   ├── hook-tracker.mjs            # 生命周期 Hook 总入口（冷缓存防护 / 限读 / 七步规范 / 自主迭代硬拦截）
│   ├── cache-guard-lib.mjs         # 单对话账本解析、子代理真实模型读取、Token 统计与缓存分析
│   ├── workflow-rules-lib.mjs      # 七步工程规范状态机、安全密钥检测与自主迭代启停门控
│   └── auto_iterate_workflow.py    # 四子智能体全自动多轮闭环工作流脚本（支持 STOP 边界安全停机）
├── agents/
│   ├── iter-fortifier.md           # 子智能体 1：暴力强化现有能力并验证
│   ├── iter-innovator.md           # 子智能体 2：增加高杠杆创新机制并验证
│   ├── iter-systems-analyst.md     # 子智能体 3：严格只读 · 系统学全面诊断
│   └── iter-refactorer.md          # 子智能体 4：全局拆解暴力删改重构并回归验证
├── skills/
│   └── auto-iterate/SKILL.md       # 自主迭代引擎触发与调用说明 Skill
└── rules/
    └── token-zero-waste.md         # 零废话省 Token、极简 UI、七步规范与自主迭代协作规则
```

---

## 本地开发与构建

修改 `src/ui.ts` 或 `scripts/build.mjs` 后，在插件根目录执行：

```bash
npm ci
node scripts/build.mjs
```

构建完成后，在 Antigravity 中刷新 MCP Server（`model-roles-panel_tracker`）或重新打开侧边面板即可看到最新效果。

---

## 隐私与安全说明

- **100% 本地运行**：所有 Token 账本、子代理模型明细、七步规范状态与自主迭代开关数据均仅保存在本地 Antigravity `plugin_data` 目录中，无任何第三方遥测上报。
- **无破坏性越权**：插件本身不上传源代码，并在七步规范与自主迭代护栏中内置明文密钥写盘硬拦截与高危删除/强推约束。

---

## License

本项目基于 [MIT License](LICENSE) 开源，欢迎 Fork、提 Issue 或 PR。
