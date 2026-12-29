"""Antigravity Auto-Iterate Workflow (bundled inside model-roles-panel / 强化命中):
主 → 子1(暴力强化并验证) → 子2(增加创新机制并验证) → 子3(系统学全面分析) → 子4(全局拆解暴力删改重构) → 主(总结与决策) → 子1 ...
"""

import datetime
import json
import os
from pathlib import Path

ALLOWED_MODELS = {"inherit", "pro", "flash", "flash_lite"}

MASTER_INIT_SCHEMA = {
    "type": "object",
    "properties": {
        "baseline_summary": {"type": "string"},
        "tech_stack": {"type": "string"},
        "verify_command": {"type": "string"},
        "round1_focus": {
            "type": "object",
            "properties": {
                "fortifier": {"type": "string"},
                "innovator": {"type": "string"},
                "systems_analyst": {"type": "string"},
                "refactorer": {"type": "string"},
            },
            "required": ["fortifier", "innovator", "systems_analyst", "refactorer"],
        },
        "constraints": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["baseline_summary", "tech_stack", "verify_command", "round1_focus", "constraints"],
}

ACTION_SCHEMA = {
    "type": "object",
    "properties": {
        "summary": {"type": "string"},
        "files_changed": {"type": "array", "items": {"type": "string"}},
        "verification_cmd": {"type": "string"},
        "verification_passed": {"type": "boolean"},
        "verification_summary": {"type": "string"},
        "remaining_risks": {"type": "array", "items": {"type": "string"}},
        "handoff_to_next": {"type": "string"},
    },
    "required": [
        "summary",
        "files_changed",
        "verification_cmd",
        "verification_passed",
        "verification_summary",
        "remaining_risks",
        "handoff_to_next",
    ],
}

ANALYSIS_SCHEMA = {
    "type": "object",
    "properties": {
        "system_overview": {"type": "string"},
        "issues": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "priority": {"type": "string", "enum": ["P0", "P1", "P2"]},
                    "category": {"type": "string"},
                    "location": {"type": "string"},
                    "root_cause": {"type": "string"},
                    "systemic_impact": {"type": "string"},
                    "refactor_action": {"type": "string"},
                },
                "required": [
                    "priority",
                    "category",
                    "location",
                    "root_cause",
                    "systemic_impact",
                    "refactor_action",
                ],
            },
        },
        "dead_code_candidates": {"type": "array", "items": {"type": "string"}},
        "security_findings": {"type": "array", "items": {"type": "string"}},
        "refactor_blueprint": {"type": "string"},
    },
    "required": [
        "system_overview",
        "issues",
        "dead_code_candidates",
        "security_findings",
        "refactor_blueprint",
    ],
}

MASTER_DECISION_SCHEMA = {
    "type": "object",
    "properties": {
        "system_status": {"type": "string"},
        "key_gains": {"type": "array", "items": {"type": "string"}},
        "unresolved_issues": {"type": "array", "items": {"type": "string"}},
        "decision": {"type": "string", "enum": ["continue", "stop"]},
        "decision_reason": {"type": "string"},
        "next_round_focus": {
            "type": "object",
            "properties": {
                "fortifier": {"type": "string"},
                "innovator": {"type": "string"},
                "systems_analyst": {"type": "string"},
                "refactorer": {"type": "string"},
            },
            "required": ["fortifier", "innovator", "systems_analyst", "refactorer"],
        },
    },
    "required": [
        "system_status",
        "key_gains",
        "unresolved_issues",
        "decision",
        "decision_reason",
        "next_round_focus",
    ],
}


def clamp_int(val, default, lo, hi):
    try:
        n = int(val)
    except (TypeError, ValueError):
        return default
    return max(lo, min(hi, n))


def sanitize_model(val, default="inherit"):
    s = str(val or default).strip()
    return s if s in ALLOWED_MODELS else default


def resolve_safe_ledger_path(base_dir: Path, rel_path: str) -> Path:
    raw = str(rel_path or ".auto-iterate/history.md").strip().replace("\\", "/")
    if not raw or raw.startswith("/") or ":" in raw:
        raw = ".auto-iterate/history.md"
    candidate = (base_dir / raw).resolve()
    base_resolved = base_dir.resolve()
    try:
        candidate.relative_to(base_resolved)
    except ValueError:
        candidate = (base_resolved / ".auto-iterate" / "history.md").resolve()
    return candidate


def append_ledger(ledger_path: Path, markdown_block: str) -> None:
    ledger_path.parent.mkdir(parents=True, exist_ok=True)
    with ledger_path.open("a", encoding="utf-8") as fh:
        fh.write(markdown_block)
        if not markdown_block.endswith("\n"):
            fh.write("\n")


def _get_session_state_path(conv_id: str) -> Path:
    safe_id = "".join(ch if (ch.isalnum() or ch in "._-") else "_" for ch in str(conv_id or "default"))[:80]
    env_dir = os.environ.get("PLUGIN_DATA", "").strip()
    if env_dir and "${PLUGIN_DATA}" not in env_dir:
        base_data = Path(env_dir)
    else:
        base_data = Path.home() / ".gemini" / "antigravity" / "plugin_data" / "model-roles-panel"
    return base_data / "auto-iterate-sessions" / f"{safe_id}.json"


def update_session_state(conv_id: str, patch: dict) -> None:
    try:
        state_file = _get_session_state_path(conv_id)
        state_file.parent.mkdir(parents=True, exist_ok=True)
        cur = {}
        if state_file.is_file():
            try:
                loaded = json.loads(state_file.read_text(encoding="utf-8"))
                if isinstance(loaded, dict):
                    cur = loaded
            except Exception:
                cur = {}
        cur.update(patch)
        cur["conversationId"] = str(conv_id or "default")
        cur["updatedAt"] = datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")
        tmp_path = state_file.with_suffix(".tmp")
        tmp_path.write_text(json.dumps(cur, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp_path.replace(state_file)
    except Exception:
        pass


def is_user_stop_requested(base_dir: Path, conv_id: str) -> bool:
    try:
        stop_file = base_dir / ".auto-iterate" / "STOP"
        if stop_file.exists():
            owner_cid = ""
            try:
                for line in stop_file.read_text(encoding="utf-8").splitlines():
                    if line.startswith("conversation_id="):
                        owner_cid = line.split("=", 1)[1].strip()
                        break
            except Exception:
                owner_cid = ""
            cid_s = str(conv_id or "").strip()
            if not owner_cid or owner_cid == "default" or not cid_s or owner_cid == cid_s:
                return True
    except OSError:
        pass
    try:
        state_file = _get_session_state_path(conv_id)
        if state_file.is_file():
            raw = json.loads(state_file.read_text(encoding="utf-8"))
            if raw.get("enabled") is False or raw.get("stopRequested") is True:
                return True
    except Exception:
        pass
    return False


def compact_json(obj, limit=3600) -> str:
    txt = json.dumps(obj, ensure_ascii=False, indent=2)
    if len(txt) <= limit:
        return txt
    return txt[:limit] + "\n...(truncated)"


def resolve_project_root(cfg_dict: dict) -> Path:
    explicit = str(cfg_dict.get("project_dir") or "").strip()
    if explicit:
        cand = Path(explicit).expanduser().resolve()
        if cand.exists() and cand.is_dir():
            return cand
    if WORKSPACES:
        return Path(WORKSPACES[0]).resolve()
    return Path(os.getcwd()).resolve()


cfg = args if isinstance(args, dict) else {}
goal = str(cfg.get("goal") or "全面提升当前项目的核心能力、创新机制、系统健康度与代码架构质量").strip()
rounds = clamp_int(cfg.get("rounds"), default=2, lo=1, hi=10)
worker_model = sanitize_model(cfg.get("worker_model"), "inherit")
master_model = sanitize_model(cfg.get("master_model"), "inherit")
max_seconds = clamp_int(cfg.get("max_seconds"), default=2400, lo=60, hi=14400)
raw_max_tokens = cfg.get("max_tokens")
max_tokens = clamp_int(raw_max_tokens, default=0, lo=50000, hi=50000000) if raw_max_tokens else None
dry_run = bool(cfg.get("dry_run", False))
max_agents = rounds * 5 + 3

ws_root = resolve_project_root(cfg)
ledger_path = resolve_safe_ledger_path(ws_root, cfg.get("ledger_rel_path") or ".auto-iterate/history.md")

log(f"Auto-Iterate 启动 | 目标: {goal[:100]} | 轮数: {rounds} | 工作目录: {ws_root}")
log(f"模型配置: master={master_model}, workers={worker_model} | 账本: {ledger_path}")


async def run_autonomous_loop(scope):
    if dry_run:
        phase("Auto-Iterate 运行环境自检 (dry_run)")
        log("dry_run 模式通过：运行环境、参数校验与账本路径均就绪。")
        return {
            "dry_run": True,
            "goal": goal,
            "rounds_planned": rounds,
            "rounds_completed": 0,
            "project_root": str(ws_root),
            "ledger_path": str(ledger_path),
            "worker_model": worker_model,
            "master_model": master_model,
            "tokens": tokens_used(scope),
        }

    round_records = []
    conv_id_str = str(CONVERSATION_ID or "default")

    if is_user_stop_requested(ws_root, conv_id_str):
        log("检测到用户已在「强化命中」面板关闭/停止本对话自主迭代，跳过执行。")
        update_session_state(conv_id_str, {"runningIntent": False, "lastWorkspacePath": str(ws_root)})
        return {
            "goal": goal,
            "rounds_planned": rounds,
            "rounds_completed": 0,
            "stopped_by_user": True,
            "ledger_path": str(ledger_path),
            "tokens": tokens_used(scope),
            "rounds": [],
        }

    update_session_state(
        conv_id_str,
        {
            "enabled": True,
            "runningIntent": True,
            "workflowActive": True,
            "workflowHeartbeatAt": datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z"),
            "activeRound": 0,
            "activeSlot": "master_init",
            "stopRequested": False,
            "rounds": rounds,
            "lastWorkspacePath": str(ws_root),
        },
    )

    def _worker_tag(slot_key: str, round_num: int, role_label: str) -> str:
        safe_role = role_label.replace("-->", "").strip()[:48]
        return f"<!-- auto-iterate-parent:{conv_id_str} slot:{slot_key} round:{round_num} role:{safe_role} -->\n"

    def _touch_stage(slot_key: str, round_num: int) -> None:
        update_session_state(
            conv_id_str,
            {
                "workflowActive": True,
                "activeRound": round_num,
                "activeSlot": slot_key,
                "workflowHeartbeatAt": datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z"),
            },
        )

    stopped_early = False
    stopped_by_user = False
    try:
        phase("主模型 · 现状盘点与首轮定调")
        _touch_stage("master_init", 0)
        master_init = await agent(
            prompt=(
                _worker_tag("master_init", 0, "主模型 · 首轮定调")
                + "你是「强化命中 · 自主迭代引擎」的主模型（统筹决策者）。现在处于第 0 步：只读盘点当前工作区项目，严禁修改任何文件。\n"
                f"目标项目根目录：{ws_root}\n"
                f"用户迭代总目标：{goal}\n"
                "请快速探测项目结构、技术栈、构建/测试验证命令（读大文件请传行号范围，勿读取 node_modules/锁文件），并制定第 1 轮四位子智能体的具体主攻方向：\n"
                "- fortifier (子1): 暴力强化哪些现有核心能力并验证\n"
                "- innovator (子2): 适合引入什么高杠杆创新机制并验证\n"
                "- systems_analyst (子3): 重点从哪些系统学维度全面诊断\n"
                "- refactorer (子4): 预判哪些结构性债务需要全局拆解删改重构\n"
                "同时列出必须遵守的安全与不破坏底线（constraints），然后调用 finish 返回结构化 JSON。"
            ),
            schema=MASTER_INIT_SCHEMA,
            role="主模型 · 首轮定调",
            type_name="self",
            workspace="inherit",
            model=master_model,
        )
        log("主模型基线盘点完成:", master_init["baseline_summary"][:160])

        current_focus = dict(master_init["round1_focus"])
        verify_hint = master_init["verify_command"]
        constraints_text = "\n".join(f"- {c}" for c in (master_init.get("constraints") or [])) or "- 不破坏现有核心功能，不引入明文密钥，不执行破坏性 git 命令"
        baseline_summary = master_init["baseline_summary"]
        tech_stack = master_init["tech_stack"]

        append_ledger(
            ledger_path,
            f"\n## 自主迭代会话 ({datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')})\n"
            f"- **总目标**: {goal}\n"
            f"- **技术栈**: {tech_stack}\n"
            f"- **基线现状**: {baseline_summary}\n"
            f"- **建议验证命令**: `{verify_hint}`\n",
        )

        for r in range(1, rounds + 1):
            if is_user_stop_requested(ws_root, conv_id_str):
                stopped_by_user = True
                log(f"用户已在面板关闭/停止自主迭代，在第 {r} 轮开始前安全中止。")
                append_ledger(ledger_path, f"\n> 已由用户在「强化命中」面板手动关闭/停止迭代（第 {r} 轮前中止）。\n")
                break

            log(f"========== 开始第 {r}/{rounds} 轮迭代 (子1→子2→子3→子4→主) ==========")

            phase(f"第 {r} 轮 · 子智能体 1：暴力强化现有能力并验证")
            _touch_stage("sub1", r)
            sub1 = await agent(
                prompt=(
                    _worker_tag("sub1", r, f"R{r} 子1·暴力强化")
                    + f"你是第 {r}/{rounds} 轮的【子智能体 1：暴力强化现有能力并验证】。\n"
                    f"项目总目标：{goal}\n"
                    f"技术栈：{tech_stack}\n"
                    f"系统基线：{baseline_summary}\n"
                    f"主模型给你的本轮主攻指令：{current_focus['fortifier']}\n"
                    f"推荐验证命令：{verify_hint}\n"
                    f"安全与质量红线：\n{constraints_text}\n\n"
                    "执行要求：\n"
                    "1. 先读取相关源码与测试，找出核心能力的薄弱点、性能瓶颈或边界缺陷。\n"
                    "2. 直接落地扎实、完整的强化实现（严禁 TODO/省略号/假数据占位）。\n"
                    "3. 必须运行真实构建或测试命令验证改动通过（verification_passed 必须如实填报）。\n"
                    "4. 调用 finish 返回结构化 JSON 交接给子智能体 2。"
                ),
                schema=ACTION_SCHEMA,
                role=f"R{r} 子1·暴力强化",
                type_name="self",
                workspace="inherit",
                model=worker_model,
            )
            log(f"R{r} 子1完成 | verify={sub1['verification_passed']} | {sub1['summary'][:140]}")
            if is_user_stop_requested(ws_root, conv_id_str):
                stopped_by_user = True
                log(f"用户已关闭/停止自主迭代，在 R{r} 子1 完成后安全中止。")
                append_ledger(ledger_path, f"\n> 第 {r} 轮在子1完成后由用户手动停止。\n")
                break

            phase(f"第 {r} 轮 · 子智能体 2：增加创新机制并验证")
            _touch_stage("sub2", r)
            sub2 = await agent(
                prompt=(
                    _worker_tag("sub2", r, f"R{r} 子2·创新机制")
                    + f"你是第 {r}/{rounds} 轮的【子智能体 2：增加创新机制并验证】。\n"
                    f"项目总目标：{goal}\n"
                    f"主模型给你的本轮创新指令：{current_focus['innovator']}\n"
                    f"上一步（子1 暴力强化）交接结果：\n{compact_json(sub1, 2200)}\n"
                    f"推荐验证命令：{verify_hint}\n"
                    f"安全与质量红线：\n{constraints_text}\n\n"
                    "执行要求：\n"
                    "1. 若子1遗留验证失败，优先保证基线绿灯，再落地 1–2 个高杠杆、真正有用的创新机制。\n"
                    "2. 写出完整可运行实现并自然融入当前架构（严禁花哨无用的空壳原型）。\n"
                    "3. 必须运行真实测试/验证命令确认新机制生效且无回归。\n"
                    "4. 调用 finish 返回结构化 JSON 交接给子智能体 3。"
                ),
                schema=ACTION_SCHEMA,
                role=f"R{r} 子2·创新机制",
                type_name="self",
                workspace="inherit",
                model=worker_model,
            )
            log(f"R{r} 子2完成 | verify={sub2['verification_passed']} | {sub2['summary'][:140]}")
            if is_user_stop_requested(ws_root, conv_id_str):
                stopped_by_user = True
                log(f"用户已关闭/停止自主迭代，在 R{r} 子2 完成后安全中止。")
                append_ledger(ledger_path, f"\n> 第 {r} 轮在子2完成后由用户手动停止。\n")
                break

            phase(f"第 {r} 轮 · 子智能体 3：系统学全面分析（只读）")
            _touch_stage("sub3", r)
            sub3 = await agent(
                prompt=(
                    _worker_tag("sub3", r, f"R{r} 子3·系统学分析")
                    + f"你是第 {r}/{rounds} 轮的【子智能体 3：重点从系统学全面分析当前项目的诸多系统问题】。\n"
                    "⚠️ 严格只读：严禁修改、写入或删除任何项目源码/配置文件！只做代码读取、静态分析与诊断测试。\n"
                    f"项目总目标：{goal}\n"
                    f"主模型给你的重点审计方向：{current_focus['systems_analyst']}\n"
                    f"本轮子1强化结果：\n{compact_json(sub1, 1600)}\n"
                    f"本轮子2创新结果：\n{compact_json(sub2, 1600)}\n\n"
                    "请从系统学全局视角全面审查：\n"
                    "1. 架构耦合、职责混杂、循环依赖、过度膨胀模块；\n"
                    "2. 状态一致性（多处真相源/竞态/缓存失配）、数据流瓶颈；\n"
                    "3. 故障退化模式、静默报错、性能/内存/资源泄漏；\n"
                    "4. 安全隐患（暴露密钥、未校验输入、注入/路径穿越/认证漏洞）；\n"
                    "5. 子1与子2叠加后产生的重复代码与无用死代码。\n"
                    "输出带精确文件路径与优先级的系统问题清单（P0/P1/P2）及清晰的重构蓝图，调用 finish 交接给子智能体 4。"
                ),
                schema=ANALYSIS_SCHEMA,
                role=f"R{r} 子3·系统学分析",
                type_name="self",
                workspace="inherit",
                model=worker_model,
            )
            log(f"R{r} 子3完成 | 发现系统问题 {len(sub3['issues'])} 项 | 安全发现 {len(sub3['security_findings'])} 项")
            if is_user_stop_requested(ws_root, conv_id_str):
                stopped_by_user = True
                log(f"用户已关闭/停止自主迭代，在 R{r} 子3 完成后安全中止。")
                append_ledger(ledger_path, f"\n> 第 {r} 轮在子3完成后由用户手动停止。\n")
                break

            phase(f"第 {r} 轮 · 子智能体 4：全局拆解暴力删改重构并验证")
            _touch_stage("sub4", r)
            sub4 = await agent(
                prompt=(
                    _worker_tag("sub4", r, f"R{r} 子4·拆解重构")
                    + f"你是第 {r}/{rounds} 轮的【子智能体 4：全局拆解进行暴力删改重构】。\n"
                    f"项目总目标：{goal}\n"
                    f"主模型给你的重构要求：{current_focus['refactorer']}\n"
                    f"子3（系统学全面分析）给出的诊断报告与重构蓝图：\n{compact_json(sub3, 3400)}\n"
                    f"推荐验证命令：{verify_hint}\n"
                    f"安全与质量红线：\n{constraints_text}\n\n"
                    "执行要求：\n"
                    "1. 依据子3的 P0/P1 系统问题与重构蓝图，大刀阔斧拆解耦合、删除确认无用的冗余/死代码、统一单一真相源并堵住安全漏洞。\n"
                    "2. 暴力重构绝不能破坏对外核心能力或留下占位空壳，严禁执行 git push --force / git reset --hard 或删用户数据。\n"
                    "3. 重构后必须运行完整构建与回归测试，确保全部通过后再交接。\n"
                    "4. 调用 finish 返回结构化 JSON 交接给主模型。"
                ),
                schema=ACTION_SCHEMA,
                role=f"R{r} 子4·拆解重构",
                type_name="self",
                workspace="inherit",
                model=worker_model,
            )
            log(f"R{r} 子4完成 | verify={sub4['verification_passed']} | {sub4['summary'][:140]}")
            if is_user_stop_requested(ws_root, conv_id_str):
                stopped_by_user = True
                log(f"用户已关闭/停止自主迭代，在 R{r} 子4 完成后安全中止。")
                append_ledger(ledger_path, f"\n> 第 {r} 轮在子4完成后由用户手动停止。\n")
                break

            phase(f"第 {r} 轮 · 主模型总结现状与灵活决策")
            _touch_stage("master_decision", r)
            is_last = r == rounds
            master_dec = await agent(
                prompt=(
                    _worker_tag("master_decision", r, f"R{r} 主模型·总结决策")
                    + f"你是【主模型（总结现状与灵活决策）】，刚刚完成第 {r}/{rounds} 轮（子1→子2→子3→子4）自主迭代。\n"
                    f"项目总目标：{goal}\n"
                    f"子1（暴力强化）结果：\n{compact_json(sub1, 1400)}\n"
                    f"子2（创新机制）结果：\n{compact_json(sub2, 1400)}\n"
                    f"子3（系统学分析）结果：\n{compact_json(sub3, 1600)}\n"
                    f"子4（拆解重构）结果：\n{compact_json(sub4, 1600)}\n\n"
                    "请负责：\n"
                    "1. 客观总结当前系统的真实健康现状（system_status）、本轮已落地的核心成果（key_gains）和仍未解决的问题（unresolved_issues）。\n"
                    "2. 做出灵活决策（decision）：\n"
                    + (
                        "   - 本轮是计划的最后一轮，请设 decision='stop' 并仍填写 next_round_focus 供用户后续继续。\n"
                        if is_last
                        else "   - 若核心目标已全面达成且无 P0/P1 遗留问题且全部验证通过，可设 decision='stop' 提前收敛；否则设 decision='continue'，并在 next_round_focus 中为下一轮的 子1/子2/子3/子4 精准安排主攻方向（若上轮有验证失败，必须把修复回归放在下一轮首位）。\n"
                    )
                    + "3. 调用 finish 返回结构化 JSON。"
                ),
                schema=MASTER_DECISION_SCHEMA,
                role=f"R{r} 主模型·总结决策",
                type_name="self",
                workspace="inherit",
                model=master_model,
            )
            log(f"R{r} 主模型决策: {master_dec['decision']} | 现状: {master_dec['system_status'][:140]}")

            record = {
                "round": r,
                "sub1_fortifier": sub1,
                "sub2_innovator": sub2,
                "sub3_systems_analyst": {
                    "system_overview": sub3["system_overview"],
                    "issue_count": len(sub3["issues"]),
                    "p0_p1_count": sum(1 for x in sub3["issues"] if x.get("priority") in ("P0", "P1")),
                    "security_count": len(sub3["security_findings"]),
                    "refactor_blueprint": sub3["refactor_blueprint"],
                },
                "sub4_refactorer": sub4,
                "master_decision": master_dec,
            }
            round_records.append(record)

            gains_md = "\n".join(f"  - {g}" for g in master_dec["key_gains"]) or "  - （无）"
            unres_md = "\n".join(f"  - {u}" for u in master_dec["unresolved_issues"]) or "  - （无）"
            append_ledger(
                ledger_path,
                f"\n### 第 {r} 轮迭代结果\n"
                f"- **子1 暴力强化** (`verify={sub1['verification_passed']}`): {sub1['summary']}\n"
                f"- **子2 创新机制** (`verify={sub2['verification_passed']}`): {sub2['summary']}\n"
                f"- **子3 系统学诊断**: 共 {len(sub3['issues'])} 项问题（安全 {len(sub3['security_findings'])} 项）— {sub3['system_overview']}\n"
                f"- **子4 暴力重构** (`verify={sub4['verification_passed']}`): {sub4['summary']}\n"
                f"- **主模型总结**: {master_dec['system_status']}\n"
                f"- **核心成果**:\n{gains_md}\n"
                f"- **遗留问题**:\n{unres_md}\n"
                f"- **主模型决策**: `{master_dec['decision']}` — {master_dec['decision_reason']}\n",
            )

            baseline_summary = master_dec["system_status"]
            current_focus = dict(master_dec["next_round_focus"])

            if master_dec["decision"] == "stop" and not is_last:
                stopped_early = True
                log(f"主模型在第 {r} 轮主动收敛停止: {master_dec['decision_reason']}")
                break
    finally:
        update_session_state(
            conv_id_str,
            {"runningIntent": False, "workflowActive": False, "activeSlot": "", "lastWorkspacePath": str(ws_root)},
        )

    return {
        "goal": goal,
        "rounds_planned": rounds,
        "rounds_completed": len(round_records),
        "stopped_early": stopped_early,
        "stopped_by_user": stopped_by_user,
        "ledger_path": str(ledger_path),
        "tokens": tokens_used(scope),
        "rounds": round_records,
    }


try:
    budget_kwargs = {"max_agents": max_agents, "max_seconds": max_seconds}
    if max_tokens is not None:
        budget_kwargs["max_tokens"] = max_tokens
    final_result = await with_budget(run_autonomous_loop, **budget_kwargs)
except BudgetExceeded as exc:
    log(f"触发预算上限安全停止: {exc}")
    final_result = {
        "goal": goal,
        "rounds_planned": rounds,
        "budget_exceeded": str(exc),
        "ledger_path": str(ledger_path),
        "tokens": tokens_used(),
    }

print(json.dumps(final_result, ensure_ascii=False, indent=2))
