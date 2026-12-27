---
name: auto-iterate
description: 启动「强化命中」内置的「主 → 子1(暴力强化并验证) → 子2(创新机制并验证) → 子3(系统学全面诊断) → 子4(全局拆解暴力重构) → 主(总结与灵活决策) → 子1...」四子智能体自主快速迭代闭环。当用户要求对当前项目做多轮自主迭代、点击侧边栏「启动迭代」按钮，或提到自主迭代 / auto-iterate 时激活。
---

# 强化命中 · 自主迭代引擎（Auto-Iterate）

已集成在 `model-roles-panel`（「强化命中」）内，将「主模型统筹 + 4 个专职子智能体接力循环」固化为原生能力，支持全自动多轮闭环与交互式单步推进两种模式。

## 迭代环路架构

```text
主模型（盘点现状与定调）
  │
  ▼
子智能体 1 [iter-fortifier]       ──▶ 暴力强化现有能力并实测验证
  │
  ▼
子智能体 2 [iter-innovator]       ──▶ 增加高杠杆创新机制并实测验证
  │
  ▼
子智能体 3 [iter-systems-analyst] ──▶ 严格只读，从系统学全面分析全局系统问题
  │
  ▼
子智能体 4 [iter-refactorer]      ──▶ 依据系统学报告做全局拆解与暴力删改重构并回归验证
  │
  ▼
主模型（总结现状 + 灵活决策）     ──▶ 若需继续则安排下一轮定向迭代，否则收敛交付
  └───────────────────────────────▶ 回到子智能体 1（循环 N 轮）
```

## 模式 A：全自动多轮闭环（默认推荐，使用 `run_workflow`）

先确认目标项目根目录（有活跃工作区则默认取工作区根路径，否则向用户确认路径），然后直接调用 `run_workflow` 执行内置脚本：

- `ScriptPath`: 本插件目录下的 `scripts/auto_iterate_workflow.py`（默认 `~/.gemini/config/plugins/model-roles-panel/scripts/auto_iterate_workflow.py`，Windows 为 `%USERPROFILE%\.gemini\config\plugins\model-roles-panel\scripts\auto_iterate_workflow.py`，调用时传展开后的绝对路径）
- `Cwd`: 目标项目根目录绝对路径
- `Description`: 一句话描述本轮自主迭代目标（例如：`对项目执行 2 轮自主迭代（强化→创新→系统分析→重构）`）
- `Args`（全部可选，有安全默认值）：
  - `goal` (`string`): 用户给出的总迭代目标或约束（留空则由主模型自动盘点项目并确定高价值目标）
  - `project_dir` (`string`): 可选，当对话未绑定工作区时显式指定目标项目绝对路径
  - `rounds` (`int`, 默认 `2`, 范围 `1..10`): 计划执行的完整 `子1→子2→子3→子4→主` 轮数
  - `worker_model` (`"inherit" | "pro" | "flash" | "flash_lite"`, 默认 `"inherit"`): 子智能体 1–4 使用的模型档位
  - `master_model` (`"inherit" | "pro" | "flash" | "flash_lite"`, 默认 `"inherit"`): 主模型定调与总结决策节点使用的模型档位
  - `max_seconds` (`int`, 默认 `2400`, 范围 `60..14400`): 整条工作流超时预算（秒）
  - `max_tokens` (`int | null`, 默认 `null`): 可选 Token 上限（注意 Antigravity 计费含 `cache_read_tokens`，切勿设过小）
  - `ledger_rel_path` (`string`, 默认 `.auto-iterate/history.md`): 工作区内持久化迭代账本相对路径

> Antigravity 内置 Python 3.13 运行时，模式 A 开箱即用；且侧边栏「启动迭代」按钮指令（含 `[强化命中 · 自主迭代]`）已自动豁免冷缓存阻断、自动解锁七步规范写盘锁并授权子 4 重构删冗，无需手动关开关。

## 模式 B：交互式逐步推进（使用 `invoke_subagent`）

主模型按顺序依次调用「强化命中」注册的 4 个原生子智能体：
1. `invoke_subagent(TypeName="iter-fortifier", Role="子1·暴力强化", Prompt="...")`
2. `invoke_subagent(TypeName="iter-innovator", Role="子2·创新机制", Prompt="...")`
3. `invoke_subagent(TypeName="iter-systems-analyst", Role="子3·系统学分析", Prompt="...")`
4. `invoke_subagent(TypeName="iter-refactorer", Role="子4·拆解重构", Prompt="...")`
每完成 1 轮（子1→子2→子3→子4），由主模型亲自总结现状、更新 `.auto-iterate/history.md` 并决策继续下一轮或交付。

## 安全与质量护栏
- 子智能体 3 严格只读，禁止改源码，避免与子智能体 4 重构冲突。
- 子智能体 1、2、4 必须运行真实构建/测试并将 `verification_passed` 与命令结果写入交接；若上一步测试失败，下一环优先修复回归。
- 禁止执行 `git push --force`、`git reset --hard` 或删除用户数据/密钥文件。
