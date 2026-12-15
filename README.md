# 强化命中 (`model-roles-panel` v2.5.0)

Antigravity 100% 真实单对话实时遥测与 Token 节流增强插件（无侵入联动 `agy-dart`）。

## 核心能力
- **纯数字实时 Token 看板**：800ms 实时跳动展示「本次对话已用 / 当前对话总耗费 / 有效使用 Token（精确扣除缓存断裂、返工、历史保活与废话损耗）」，全程纯整数无 `K`/`M` 缩写。
- **按模型 1:1 精确账单**：汇总主对话 + 全部子代理 + `CHECKPOINT` 压缩摘要，逐模型精确核算总耗费、净新、缓存读、输出与命中率。
- **阻挡无效 Token 与全套合规省流防线**：精确去重统计 `agy-dart` 与本地钩子真实拦下的命令噪点、大文件读取与垃圾/锁文件读取，内置全局 `always_on` 零废话规则（`rules/token-zero-waste.md`）与 `PreToolUse` 智能限读钩子（`scripts/hook-tracker.mjs`）。
- **无损上下文压缩引擎**：自动提取当前对话关键文件、目标约束、已读 Skill 与报错锚点，生成专属无损 `/compact` 指令并实测历次压缩瘦身效果。
- **单对话 Skill 实时可视化** & **新开对话秒级跟随**（直连原生 `conversation_summaries.db` 与 `annotations/*.pbtxt`）。

## 本地构建与校验
```bash
npm ci
node scripts/build.mjs
agy plugin validate .
```
