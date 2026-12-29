import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  getStateDir,
  readConversationNativeSummary,
  readGuardConfig,
  saveGuardConfig,
  writeJsonAtomic,
} from './cache-guard-lib.mjs';

export const SEVEN_STEP_WORKFLOW_RULES = Object.freeze([
  {
    step: 1,
    id: 'understand_first',
    phase: 'plan_gate',
    title: '先理解，再改动',
    prompt: '像我刚接触这个仓库一样，解释一下这部分是怎么工作的。不要改动任何东西。',
  },
  {
    step: 2,
    id: 'clarify_first',
    phase: 'plan_gate',
    title: '先问清楚，再动工',
    prompt: '先问我问题，直到你完全清楚我想要什么。先别写代码。',
  },
  {
    step: 3,
    id: 'curb_overbuilding',
    phase: 'plan_gate',
    title: '遏制过度建设',
    prompt: '给我两种最简单的做法，等我选择一个。',
  },
  {
    step: 4,
    id: 'break_before_users',
    phase: 'execute',
    title: '上线前先把它弄坏',
    prompt: '列出所有可能让它在生产环境中出问题的情况，为最严重的那些编写测试。',
  },
  {
    step: 5,
    id: 'plug_security_holes',
    phase: 'execute',
    title: '堵住安全漏洞',
    prompt: '检测这里有没有暴露的密钥、未校验的输入和认证漏洞。先报告，后修复。',
  },
  {
    step: 6,
    id: 'clean_dead_code',
    phase: 'execute',
    title: '清理无用代码',
    prompt: '找出不再使用的代码，在删除任何内容之前，先把列表给我看一下。',
  },
  {
    step: 7,
    id: 'clear_delivery',
    phase: 'execute',
    title: '清楚你交付的是什么',
    prompt: '告诉我你改了什么、没测试什么，以及我自己应该检查什么。',
  },
]);

export const INDEPENDENT_ADVISOR_RULES = Object.freeze([
  {
    step: 1,
    id: 'challenge_premise',
    title: '挑前提漏洞',
    prompt: '先挑我前提里的逻辑漏洞，别默认我对；',
  },
  {
    step: 2,
    id: 'hold_ground',
    title: '无新证不改口',
    prompt: '没新证据，别因为我反驳就改口；',
  },
  {
    step: 3,
    id: 'direct_correction',
    title: '错则直指',
    prompt: '我错了直接指出来，省掉客套；',
  },
  {
    step: 4,
    id: 'worst_case_risk',
    title: '反方与最坏风险',
    prompt: '重大决定必须给反方视角和最坏风险；',
  },
  {
    step: 5,
    id: 'fact_guess_advice',
    title: '事实/推测/建议',
    prompt: '分开说「事实 / 推测 / 建议」，拿不准就直说；',
  },
  {
    step: 6,
    id: 'independent_stance',
    title: '不迎合不抬杠',
    prompt: '不为迎合而认同，也不为抬杠而反驳。',
  },
]);

function normalizePathKey(p) {
  if (!p) return '';
  return String(p)
    .trim()
    .replace(/^file:\/\/\/?/i, '')
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/')
    .replace(/\/$/, '')
    .toLowerCase();
}

function shortName(p) {
  return p ? path.basename(String(p)) : '';
}

function getWorkflowSessionPath(conversationId) {
  const safeId = String(conversationId || 'default')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 80);
  const dir = path.join(getStateDir(), 'workflow-sessions');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `${safeId}.json`);
}

function createEmptyWorkflowState(conversationId) {
  return {
    conversationId: String(conversationId || 'default'),
    enabled: null, // null = follow guard.defaultWorkflowEnabled; boolean = explicit per-conversation toggle
    advisorEnabled: null, // null = follow guard.defaultAdvisorEnabled; boolean = explicit per-conversation toggle
    stage: 'plan_gate', // 'plan_gate' (1-3) | 'execute' (4-7)
    planPresented: false,
    deliveryCompleted: false,
    updatedAt: '',
    turn: {
      promptHash: '',
      allowsDeadCodeDeletion: false,
      bypassTurn: false,
      codeEdits: [],
      stopBlockedCount: 0,
    },
  };
}

export function loadWorkflowState(conversationId) {
  const p = getWorkflowSessionPath(conversationId);
  const empty = createEmptyWorkflowState(conversationId);
  try {
    if (!fs.existsSync(p)) return empty;
    const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (!raw || typeof raw !== 'object') return empty;
    return {
      ...empty,
      ...raw,
      turn: {
        ...empty.turn,
        ...(raw.turn && typeof raw.turn === 'object' ? raw.turn : {}),
      },
    };
  } catch {
    return empty;
  }
}

function pruneSessionDir(dir, keepName = '', maxFiles = 60) {
  try {
    const names = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
    if (names.length <= maxFiles + 15) return;
    const ranked = names
      .map((name) => {
        const full = path.join(dir, name);
        try {
          return { name, full, mtimeMs: fs.statSync(full).mtimeMs };
        } catch {
          return { name, full, mtimeMs: 0 };
        }
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
    for (const item of ranked.slice(maxFiles)) {
      if (item.name === keepName) continue;
      try {
        fs.unlinkSync(item.full);
      } catch {}
    }
  } catch {
    // ignore
  }
}

export function saveWorkflowState(conversationId, state) {
  state.updatedAt = new Date().toISOString();
  const outPath = getWorkflowSessionPath(conversationId);
  writeJsonAtomic(outPath, state);
  pruneSessionDir(path.dirname(outPath), path.basename(outPath), 60);
  return state;
}

export function isWorkflowEnabledForState(state, guardConfig) {
  if (typeof state?.enabled === 'boolean') return state.enabled;
  return Boolean(guardConfig?.defaultWorkflowEnabled);
}

export function setConversationWorkflowState(conversationId, patch = {}) {
  const st = loadWorkflowState(conversationId);
  if (patch.enabled !== undefined) st.enabled = patch.enabled;
  if (patch.stage === 'plan_gate' || patch.stage === 'execute') st.stage = patch.stage;
  if (patch.planPresented !== undefined) st.planPresented = Boolean(patch.planPresented);
  if (patch.deliveryCompleted !== undefined) st.deliveryCompleted = Boolean(patch.deliveryCompleted);
  return saveWorkflowState(conversationId, st);
}

export function setDefaultWorkflowEnabled(enabled) {
  return saveGuardConfig({ defaultWorkflowEnabled: Boolean(enabled) });
}

export function isAdvisorEnabledForState(state, guardConfig) {
  if (typeof state?.advisorEnabled === 'boolean') return state.advisorEnabled;
  return Boolean(guardConfig?.defaultAdvisorEnabled);
}

export function setConversationAdvisorState(conversationId, enabled) {
  const st = loadWorkflowState(conversationId);
  st.advisorEnabled = Boolean(enabled);
  return saveWorkflowState(conversationId, st);
}

export function setDefaultAdvisorEnabled(enabled) {
  return saveGuardConfig({ defaultAdvisorEnabled: Boolean(enabled) });
}

export function getAdvisorSnapshot(conversationId, guardConfig = null) {
  const guard = guardConfig || readGuardConfig();
  const cid = String(conversationId || '').trim() || 'default';
  const st = loadWorkflowState(cid);
  const enabled = isAdvisorEnabledForState(st, guard);
  return {
    conversationId: cid,
    enabled,
    explicitToggle: st.advisorEnabled,
    defaultEnabled: Boolean(guard.defaultAdvisorEnabled),
    rules: INDEPENDENT_ADVISOR_RULES,
  };
}

export function detectAdvisorChatCommand(rawInput) {
  const s = String(rawInput || '').trim();
  if (!s || s.length > 160) return null;
  if (
    /(?:进入|开启|启用|打开|使用|切到|切换到)(?:本对话)?(?:的)?[「『"']?独立顾问(?:模式)?[」』"']?/i.test(s) ||
    /^[「『"']?独立顾问模式[」』"']?$/i.test(s)
  ) {
    return { action: 'enable' };
  }
  if (/(?:关闭|退出|停用|取消|禁用)(?:本对话)?(?:的)?[「『"']?独立顾问(?:模式)?[」』"']?/i.test(s)) {
    return { action: 'disable' };
  }
  return null;
}

export function evaluateAdvisorHook(payload, topLevel = true) {
  if (!topLevel || !payload || typeof payload !== 'object') return null;
  if (String(payload.hookEventName || '') !== 'PreInvocation') return null;
  const invNum = Number(payload.invocationNum ?? 0);
  if (invNum !== 0) return null;

  const rawInput = String(payload.lastUserInput || payload.prompt || '').trim();
  if (rawInput.includes('[agy-dart TTL保活')) return null;

  const convId = String(payload.conversationId || 'default');
  const guard = readGuardConfig();
  const state = loadWorkflowState(convId);
  const cmd = detectAdvisorChatCommand(rawInput);
  let notice = '';
  if (cmd) {
    state.advisorEnabled = cmd.action === 'enable';
    saveWorkflowState(convId, state);
    notice =
      cmd.action === 'enable'
        ? '• [独立顾问模式已开启] 本对话已激活独立顾问准则，不迎合、不讨好，直指问题与风险。'
        : '• [独立顾问模式已关闭] 本对话已退出独立顾问模式。';
  }

  const active = isAdvisorEnabledForState(state, guard);
  if (!active) {
    return notice
      ? { injectSteps: [{ systemMessage: { systemMessage: `[强化命中 · 独立顾问模式]\n${notice}` } }] }
      : null;
  }

  const lines = ['[强化命中 · 独立顾问模式（已生效）]'];
  if (notice) lines.push(notice);
  lines.push('进入「独立顾问模式」，别安抚讨好我：');
  for (const r of INDEPENDENT_ADVISOR_RULES) {
    lines.push(`${r.step}. ${r.prompt}`);
  }
  return {
    injectSteps: [{ systemMessage: { systemMessage: lines.join('\n') } }],
  };
}

export function getWorkflowSnapshot(conversationId, guardConfig = null) {
  const guard = guardConfig || readGuardConfig();
  const cid = String(conversationId || '').trim() || 'default';
  const st = loadWorkflowState(cid);
  const enabled = isWorkflowEnabledForState(st, guard);
  const stage = st.stage === 'execute' ? 'execute' : 'plan_gate';
  return {
    conversationId: cid,
    enabled,
    explicitToggle: st.enabled,
    stage,
    planPresented: Boolean(st.planPresented),
    deliveryCompleted: Boolean(st.deliveryCompleted),
    defaultEnabled: Boolean(guard.defaultWorkflowEnabled),
    rules: SEVEN_STEP_WORKFLOW_RULES,
  };
}

function isScratchOrArtifactPath(rawPath, artifactDirectoryPath, workspacePaths = []) {
  const norm = normalizePathKey(rawPath);
  if (!norm) return false;
  if (artifactDirectoryPath) {
    const artNorm = normalizePathKey(artifactDirectoryPath);
    if (artNorm && norm.startsWith(artNorm)) return true;
  }
  if (norm.includes('/.gemini/antigravity/brain/') || norm.includes('/scratch/')) {
    return true;
  }
  if (Array.isArray(workspacePaths)) {
    for (const wp of workspacePaths) {
      const wNorm = normalizePathKey(wp);
      if (wNorm && (norm === wNorm || norm.startsWith(`${wNorm}/`))) {
        return false;
      }
    }
  }
  const tmpNorm = normalizePathKey(os.tmpdir());
  if (tmpNorm && norm.startsWith(tmpNorm)) return true;
  return false;
}

function isCodeOrConfigFile(rawPath) {
  const norm = normalizePathKey(rawPath);
  if (!norm) return false;
  return /\.(?:js|mjs|cjs|ts|tsx|jsx|py|json|jsonc|ps1|psm1|sh|bash|zsh|html|htm|css|scss|less|vue|svelte|go|rs|java|kt|c|cc|cpp|h|hpp|cs|rb|php|sql|yaml|yml|toml|xml|bat|cmd)$/i.test(
    norm,
  );
}

function isTestOrMockPath(rawPath) {
  const norm = normalizePathKey(rawPath);
  return /(?:^|\/)(?:tests?|__tests__|mocks?|__mocks__|fixtures?|spec)\/|(?:\.(?:test|spec|mock)\.[a-z0-9]+$)|(?:^|\/)(?:test_|verify_|mock_)/i.test(
    norm,
  );
}

function isControlOrTrivialPrompt(rawInput) {
  const s = String(rawInput || '').trim();
  if (!s) return true;
  if (s.includes('[agy-dart TTL保活')) return true;
  if (/^\/compact\b/i.test(s)) return true;
  if (/^(?:ok|yes|no|好的|好|行|嗯|收到|谢谢|继续|继续执行|继续做好|继续完成|接着做|接着弄|继续吧|continue|go)$/i.test(s)) {
    return true;
  }
  return false;
}

function hasBypassFlag(rawInput) {
  return /^(?:!放行|!bypass|!force|!跳过规范)\b/i.test(String(rawInput || '').trim());
}

export function detectWorkflowChatCommand(rawInput) {
  const s = String(rawInput || '').trim();
  if (!s || s.length > 160) return null;
  if (/(?:开启|启用|打开|使用)(?:本对话)?(?:七步|7步)?(?:工程)?规范/i.test(s)) {
    return { action: 'enable' };
  }
  if (/(?:关闭|停用|取消|禁用)(?:本对话)?(?:七步|7步)?(?:工程)?规范/i.test(s)) {
    return { action: 'disable' };
  }
  if (/(?:重置|切回)(?:到)?(?:规划锁|1-3步|前置阶段)/i.test(s)) {
    return { action: 'stage_plan' };
  }
  if (/(?:解锁写盘|跳过规划|直接进入执行阶段|切到执行阶段)/i.test(s)) {
    return { action: 'stage_execute' };
  }
  return null;
}

export function isWorkflowApprovalPrompt(rawInput, planPresented = false) {
  const s = String(rawInput || '').trim();
  if (!s) return false;
  if (
    /(?:选(?:择)?\s*(?:方案|做法|方式|方法)?\s*[12一二ABab]|(?:用|按|采纳|执行)\s*(?:方案|做法|方式)?\s*[12一二ABab]|第[12一二](?:种|个)(?:方案|做法)?|方案\s*[12一二ABab](?![0-9A-Za-z])|确认方案|同意方案|开始写代码|可以写代码|可以开始改|开始实现|可以动工|照这个改|就这么改|按这个改|解锁写盘|解除限制|不要限制|不用锁|直接执行|可以直接执行|直接开始|开始执行|直接改|直接做|直接动手|直接修改|直接实现|放行执行|go\s+with\s+(?:option|approach)\s*[12ab]|option\s*[12ab]\b|approach\s*[12ab]\b)/i.test(
      s,
    )
  ) {
    return true;
  }
  if (
    planPresented &&
    /^(?:1|2|A|B|一|二|选1|选2|第一个|第二个|第一种|第二种|好的?，?(?:开始|改吧|写吧|就这个|执行)|同意|确认|就这个|可以，?(?:改吧|执行)|动手吧|开始吧|执行吧|继续执行|proceed|approved?|go\s+ahead)$/i.test(
      s,
    )
  ) {
    return true;
  }
  return false;
}

function extractCompactGoalText(rawInput) {
  const s = String(rawInput || '').trim();
  if (!/^\/compact\b/i.test(s)) return '';
  const m = s.match(/核心目标与约束[：:]\s*([^\n]{2,400})/);
  return m ? m[1].split(/[；;]\s*2\)/)[0].trim() : s.replace(/^\/compact\b\s*/i, '').trim();
}

function recentTranscriptHasApproval(transcriptPath, planPresented = false) {
  if (!transcriptPath || !fs.existsSync(transcriptPath)) return false;
  try {
    const st = fs.statSync(transcriptPath);
    const readSize = Math.min(st.size, 32768);
    const start = Math.max(0, st.size - readSize);
    const fd = fs.openSync(transcriptPath, 'r');
    const buf = Buffer.alloc(readSize);
    fs.readSync(fd, buf, 0, readSize, start);
    fs.closeSync(fd);
    const lines = buf.toString('utf8').split(/\r?\n/).filter(Boolean);
    let checked = 0;
    for (let i = lines.length - 1; i >= 0 && checked < 3; i--) {
      try {
        const obj = JSON.parse(lines[i]);
        if (obj?.type !== 'USER_INPUT' || typeof obj?.content !== 'string') continue;
        const clean = obj.content
          .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, '')
          .replace(/<USER_REQUEST>|<\/USER_REQUEST>/gi, '')
          .trim();
        if (!clean || /^\/compact\b/i.test(clean) || clean.includes('[agy-dart TTL保活')) continue;
        checked++;
        if (isWorkflowApprovalPrompt(clean, planPresented)) return true;
      } catch {}
    }
  } catch {}
  return false;
}

export function isAutoIterateLaunchPrompt(rawInput) {
  const s = String(rawInput || '').trim();
  if (!s) return false;
  return (
    /\[强化命中\s*[·.]\s*自主迭代\]/.test(s) ||
    /(?:激活|启动|运行|执行)[^\n]{0,30}(?:auto-iterate|自主迭代)/i.test(s) ||
    /主\s*[→>-]+\s*子1[^\n]{0,60}子4/.test(s)
  );
}

export function isAutoIterateStopPrompt(rawInput) {
  const s = String(rawInput || '').trim();
  if (!s || s.length > 160) return false;
  return /(?:关闭|停止|停用|中止|取消|终止)(?:本对话)?(?:的)?(?:自主迭代|迭代|auto-iterate)/i.test(s);
}

const ITER_SUBAGENT_NAMES = new Set([
  'iter-fortifier',
  'iter-innovator',
  'iter-systems-analyst',
  'iter-refactorer',
]);

function getAutoIterateStatePath(conversationId) {
  const safeId = String(conversationId || 'default')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 80);
  const dir = path.join(getStateDir(), 'auto-iterate-sessions');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `${safeId}.json`);
}

export function isWorkspaceStopFlagActiveForConv(workspacePath, conversationId = '') {
  const ws = String(workspacePath || '').trim();
  if (!ws) return false;
  try {
    const flagPath = path.join(ws, '.auto-iterate', 'STOP');
    if (!fs.existsSync(flagPath)) return false;
    const raw = fs.readFileSync(flagPath, 'utf8');
    const m = raw.match(/^conversation_id=(.+)$/m);
    const ownerCid = m ? m[1].trim() : '';
    const cid = String(conversationId || '').trim();
    if (!ownerCid || !cid || ownerCid === 'default') return true;
    return ownerCid === cid;
  } catch {
    return false;
  }
}

export function loadAutoIterateState(conversationId) {
  const cid = String(conversationId || 'default').trim() || 'default';
  const fallback = {
    conversationId: cid,
    enabled: true,
    runningIntent: false,
    workflowActive: false,
    workflowHeartbeatAt: '',
    stopRequested: false,
    rounds: 2,
    lastWorkspacePath: '',
    workers: {},
    updatedAt: '',
  };
  try {
    const p = getAutoIterateStatePath(cid);
    if (!fs.existsSync(p)) return fallback;
    const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (!raw || typeof raw !== 'object') return fallback;
    return {
      ...fallback,
      ...raw,
      workers: raw.workers && typeof raw.workers === 'object' ? raw.workers : {},
      conversationId: cid,
    };
  } catch {
    return fallback;
  }
}

export function recordAutoIterateWorkerActivity(parentConvId, workerInfo = {}) {
  const pid = String(parentConvId || '').trim();
  const wid = String(workerInfo?.id || '').trim();
  if (!pid || !wid) return null;
  const cur = loadAutoIterateState(pid);
  const nowIso = new Date().toISOString();
  const prev = cur.workers?.[wid] && typeof cur.workers[wid] === 'object' ? cur.workers[wid] : {};
  const nextWorkers = {
    ...(cur.workers || {}),
    [wid]: {
      id: wid,
      slotKey: String(workerInfo.slotKey || prev.slotKey || ''),
      round: Number.isFinite(Number(workerInfo.round)) ? Number(workerInfo.round) : Number(prev.round || 0),
      role: String(workerInfo.role || prev.role || ''),
      model: String(workerInfo.model || prev.model || ''),
      stepCount: Math.max(Number(prev.stepCount || 0), Number(workerInfo.stepCount || 0)),
      isRunning: Boolean(workerInfo.isRunning),
      updatedAt: nowIso,
    },
  };
  const entries = Object.entries(nextWorkers).sort(
    (a, b) => (Date.parse(b[1]?.updatedAt || '') || 0) - (Date.parse(a[1]?.updatedAt || '') || 0),
  );
  const boundedWorkers = Object.fromEntries(entries.slice(0, 24));
  const next = {
    ...cur,
    workers: boundedWorkers,
    ...(workerInfo.isRunning ? { workflowActive: true, workflowHeartbeatAt: nowIso } : {}),
    updatedAt: nowIso,
  };
  const outPath = getAutoIterateStatePath(pid);
  writeJsonAtomic(outPath, next);
  return next;
}

export function hasPendingBackgroundTaskAtTail(transcriptPath, maxBytes = 49152) {
  if (!transcriptPath || !fs.existsSync(transcriptPath)) return false;
  try {
    const st = fs.statSync(transcriptPath);
    const readSize = Math.min(st.size, maxBytes);
    const start = Math.max(0, st.size - readSize);
    const fd = fs.openSync(transcriptPath, 'r');
    const buf = Buffer.alloc(readSize);
    fs.readSync(fd, buf, 0, readSize, start);
    fs.closeSync(fd);
    const lines = buf.toString('utf8').split(/\r?\n/).filter(Boolean);
    const finishedIds = new Set();
    let inspected = 0;
    for (let i = lines.length - 1; i >= 0 && inspected < 18; i--) {
      let obj;
      try {
        obj = JSON.parse(lines[i]);
      } catch {
        continue;
      }
      inspected++;
      if (obj?.type === 'USER_INPUT') break;
      const content = String(obj?.content || '');
      if (!content) continue;
      // Collect tasks that have already finished or been cancelled
      const doneRe = /Task id ["']?([^"'\s]+)["']?\s+(?:finished|was canceled)/gi;
      let dm;
      while ((dm = doneRe.exec(content)) !== null) {
        finishedIds.add(dm[1]);
      }
      // Check if an unfinished background task was launched in this turn
      const startM = content.match(/Tool is running as a background task with task id:\s*([^\s\r\n]+)/i);
      if (startM && startM[1] && !finishedIds.has(startM[1])) {
        return true;
      }
      if (/Workflow\s+.*running in the background/i.test(content) && finishedIds.size === 0) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

export function setAutoIterateState(conversationId, patch = {}, workspacePath = '') {
  const cid = String(conversationId || 'default').trim() || 'default';
  const cur = loadAutoIterateState(cid);
  const ws = String(workspacePath || patch.lastWorkspacePath || cur.lastWorkspacePath || '').trim();
  const next = {
    ...cur,
    ...patch,
    conversationId: cid,
    lastWorkspacePath: ws,
    updatedAt: new Date().toISOString(),
  };
  if (patch.enabled === false) {
    next.runningIntent = false;
    next.workflowActive = false;
    next.stopRequested = true;
  } else if (patch.enabled === true && patch.stopRequested === undefined) {
    next.stopRequested = false;
  }
  const outPath = getAutoIterateStatePath(cid);
  writeJsonAtomic(outPath, next);
  pruneSessionDir(path.dirname(outPath), path.basename(outPath), 60);

  // Sync workspace .auto-iterate/STOP flag so any running auto_iterate_workflow.py halts cleanly at next boundary
  if (ws && fs.existsSync(ws)) {
    try {
      const flagDir = path.join(ws, '.auto-iterate');
      const flagPath = path.join(flagDir, 'STOP');
      if (next.enabled === false || next.stopRequested === true) {
        fs.mkdirSync(flagDir, { recursive: true });
        fs.writeFileSync(flagPath, `stopped_at=${next.updatedAt}\nconversation_id=${cid}\n`, 'utf8');
      } else if (fs.existsSync(flagPath)) {
        fs.unlinkSync(flagPath);
      }
    } catch {
      // ignore
    }
  }
  return next;
}

export function evaluateAutoIterateGate(payload, topLevel = true) {
  if (!payload || typeof payload !== 'object') return null;
  const convId = String(payload.conversationId || 'default');
  const ev = String(payload.hookEventName || '');
  const rawInput = String(payload.lastUserInput || payload.prompt || '').trim();
  const wsPaths = Array.isArray(payload.workspacePaths) ? payload.workspacePaths : [];
  const primaryWs = wsPaths[0] || '';

  if (ev === 'PreInvocation') {
    if (!topLevel) return null;
    const invNum = Number(payload.invocationNum ?? 0);
    if (invNum !== 0) return null;
    if (isAutoIterateStopPrompt(rawInput)) {
      setAutoIterateState(convId, { enabled: false, runningIntent: false, stopRequested: true }, primaryWs);
      return {
        injectSteps: [
          {
            systemMessage: {
              systemMessage:
                '[强化命中 · 自主迭代已关闭] 用户已要求关闭/停止本对话的自主迭代，严禁继续派生 iter-* 子代理或启动 auto_iterate_workflow.py，请立即总结当前已完成的工作并停止迭代。',
            },
          },
        ],
      };
    }
    if (isAutoIterateLaunchPrompt(rawInput)) {
      setAutoIterateState(convId, { enabled: true, runningIntent: true, stopRequested: false }, primaryWs);
    }
    return null;
  }

  if (ev === 'PreToolUse') {
    const toolName = String(payload.toolCall?.name || '').toLowerCase();
    const args = payload.toolCall?.args || {};
    const isIterSubagent =
      toolName === 'invoke_subagent' &&
      ITER_SUBAGENT_NAMES.has(String(args.TypeName || args.typeName || '').trim().toLowerCase());
    const isIterWorkflow =
      toolName === 'run_workflow' &&
      /auto_iterate_workflow\.py/i.test(String(args.ScriptPath || args.scriptPath || args.Script || ''));
    if (!isIterSubagent && !isIterWorkflow) return null;

    const aiState = loadAutoIterateState(convId);
    const wsCheck = primaryWs || aiState.lastWorkspacePath || String(args.Cwd || args.cwd || '').trim();
    const stopFlagActive = isWorkspaceStopFlagActiveForConv(wsCheck, topLevel ? convId : '');
    if (aiState.enabled === false || aiState.stopRequested === true || stopFlagActive) {
      return {
        decision: 'deny',
        reason:
          '[强化命中 · 自主迭代已关闭] 用户已在「强化命中」侧边栏关闭/停止本对话的自主迭代！严禁继续派生子1–子4或启动 auto_iterate_workflow.py，请直接汇总当前进度停止迭代。',
      };
    }
    if (isIterWorkflow && topLevel) {
      setAutoIterateState(
        convId,
        {
          enabled: true,
          runningIntent: true,
          workflowActive: true,
          workflowHeartbeatAt: new Date().toISOString(),
          stopRequested: false,
        },
        wsCheck,
      );
    }
    return null;
  }

  if (ev === 'Stop') {
    if (!topLevel || String(payload.terminationReason || '') !== 'NO_TOOL_CALL') return null;
    const aiState = loadAutoIterateState(convId);
    if (!aiState.runningIntent && !aiState.workflowActive) return null;
    // Never prematurely clear runningIntent when background run_workflow / background task is actively running!
    if (hasPendingBackgroundTaskAtTail(payload.transcriptPath)) {
      return null;
    }
    const hbMs = aiState.workflowHeartbeatAt ? Date.parse(aiState.workflowHeartbeatAt) || 0 : 0;
    const hasFreshWorkflowHeartbeat = Boolean(aiState.workflowActive && hbMs > 0 && Date.now() - hbMs < 20 * 60 * 1000);
    if (hasFreshWorkflowHeartbeat) {
      return null;
    }
    const hasActiveTrackedWorker = Object.values(aiState.workers || {}).some((w) => {
      const wMs = w?.updatedAt ? Date.parse(w.updatedAt) || 0 : 0;
      return Boolean(w?.isRunning && wMs > 0 && Date.now() - wMs < 10 * 60 * 1000);
    });
    if (hasActiveTrackedWorker) {
      return null;
    }
    const native = readConversationNativeSummary(convId);
    const hasRunningIter = Array.isArray(native?.childSubagents?.byAgent)
      ? native.childSubagents.byAgent.some(
          (a) => ITER_SUBAGENT_NAMES.has(String(a?.agentName || '').toLowerCase()) && Number(a?.running || 0) > 0,
        )
      : false;
    if (!hasRunningIter && Number(native?.childSubagents?.runningCount || 0) === 0) {
      setAutoIterateState(convId, { runningIntent: false, workflowActive: false }, primaryWs || aiState.lastWorkspacePath);
    }
    return null;
  }

  return null;
}

export function isWorkflowDeleteApprovalPrompt(rawInput) {
  const s = String(rawInput || '').trim();
  if (!s) return false;
  if (isAutoIterateLaunchPrompt(s)) return true;
  return /(?:确认删除|同意删除|可以删(?:除|掉)?|删掉这些|清理这些(?:无用|多余)?代码|把(?:列表|清单)里?的删|approve\s+delet|delete\s+(?:them|these|all\s+listed))/i.test(
    s,
  );
}

function expectsWriteAction(rawInput) {
  const s = String(rawInput || '').trim();
  return /(?:帮我|请)?(?:修改|修复|改一下|改好|加上|添加|新增|实现|做一个|做成|写一个|创建|开发|升级|重构|补齐|接入|安装|加上功能)/i.test(
    s,
  );
}

function isReworkComplaint(rawInput) {
  const s = String(rawInput || '').trim();
  if (!s || s.length > 260) return false;
  return /(?:还是不行|怎么还是|没生效|没有生效|没有变|没变|跳不过去|没反应|还是错|还是报错|依旧|仍然失败|没改好|still\s+broken|not\s+working)/i.test(
    s,
  );
}

export function detectPlanPresentedReply(replyText) {
  const text = String(replyText || '');
  if (!text.trim()) return false;
  const hasOption1 = /(?:方案\s*[1一A]|做法\s*[1一A]|Option\s*1|Approach\s*1)/i.test(text);
  const hasOption2 = /(?:方案\s*[2二B]|做法\s*[2二B]|Option\s*2|Approach\s*2)/i.test(text);
  return hasOption1 && hasOption2;
}

const SECRET_EXPOSURE_PATTERNS = [
  { re: /\bAKIA[0-9A-Z]{16}\b/, label: 'AWS Access Key 明文密钥' },
  { re: /\bsk-[A-Za-z0-9_-]{20,}\b/, label: 'API Secret Key（sk-...）' },
  { re: /\bsk_live_[A-Za-z0-9]{16,}\b/, label: 'Stripe Live Secret Key' },
  { re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b/, label: 'GitHub Token 明文凭据' },
  { re: /\bgithub_pat_[A-Za-z0-9_]{30,}\b/, label: 'GitHub PAT 明文凭据' },
  { re: /\bAIzaSy[0-9A-Za-z_-]{33}\b/, label: 'Google API Key 明文密钥' },
  { re: /\bxox[baprs]-[0-9A-Za-z-]{16,}\b/, label: 'Slack Token 明文凭据' },
  { re: /\bhf_[A-Za-z0-9]{24,}\b/, label: 'HuggingFace Token 明文凭据' },
  { re: /\bnpm_[A-Za-z0-9]{24,}\b/, label: 'npm Access Token 明文凭据' },
  { re: /\beyJ[A-Za-z0-9_-]{16,}\.eyJ[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/, label: '硬编码 JWT 凭据' },
  {
    re: /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss|amqp):\/\/[^:\s'"`/@]*:([^@\s'"`]{8,})@[^\s'"`]+/i,
    label: '数据库连接串明文密码',
    checkValue: true,
  },
  { re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/, label: '私钥 PEM 内容' },
  {
    re: /\b(?:api[_-]?key|api[_-]?secret|access[_-]?token|secret[_-]?key|client[_-]?secret|private[_-]?key|db[_-]?password|jwt[_-]?secret)\b\s*[:=]\s*['"`](?!\$\{)([A-Za-z0-9_/+=-]{16,})['"`]/i,
    label: '疑似硬编码敏感密钥/口令',
    checkValue: true,
  },
];

export function detectExposedSecretInText(newText, oldText = '', targetPath = '') {
  if (targetPath && isTestOrMockPath(targetPath)) return null;
  const fresh = String(newText || '');
  if (!fresh.trim()) return null;
  const old = String(oldText || '');

  for (const pat of SECRET_EXPOSURE_PATTERNS) {
    const m = fresh.match(pat.re);
    if (!m) continue;
    if (old && old.includes(m[0])) continue;
    if (pat.checkValue && m[1]) {
      const val = m[1].toLowerCase();
      if (
        val.includes('example') ||
        val.includes('placeholder') ||
        val.includes('your_') ||
        val.includes('changeme') ||
        val.includes('replace') ||
        val.includes('dummy') ||
        val.includes('sample') ||
        /^x{8,}$/.test(val) ||
        /^0{8,}$/.test(val)
      ) {
        continue;
      }
    }
    const masked =
      m[0].length > 18 ? `${m[0].slice(0, 8)}***${m[0].slice(-4)}` : `${m[0].slice(0, 6)}***`;
    return { label: pat.label, snippet: masked };
  }
  return null;
}

export function isShellWorkspaceWriteCommand(cmdLine, artifactDirectoryPath, workspacePaths = []) {
  const cmd = String(cmdLine || '');
  const hasExplicitWrite =
    /(?:set-content|add-content|out-file|\[(?:system\.)?io\.file\]::writeall(?:text|lines|bytes)\s*\(|\.(?:writefilesync|appendfilesync|writefile)\s*\(|write_text\(|open\([^)]+['"][wa]['"]|sed\s+-i|\|\s*tee\s+)/i.test(
      cmd,
    );
  // Strip inline code payloads (-e "..." / -c "...") before testing shell > / >> redirections
  // so JS arrow functions (=>) and numeric comparisons (a > b) never false-trigger!
  const strippedInline = cmd
    .replace(/\b(?:node|pythonw?(?:\.exe)?)\s+(?:-e|--eval|-c)\s+"(?:\\.|[^"\\])*"/gi, ' ')
    .replace(/\b(?:node|pythonw?(?:\.exe)?)\s+(?:-e|--eval|-c)\s+'[^']*'/gi, ' ');
  const hasShellRedirect =
    /(?<![=\->])>>?\s*["']?(?:[A-Za-z]:[\\/]|[./\\]|[A-Za-z0-9_.-]+\.[A-Za-z0-9]{1,8})(?!\s*&)/.test(
      strippedInline,
    );
  if (!hasExplicitWrite && !hasShellRedirect) return false;

  const low = cmd.toLowerCase().replace(/\\/g, '/');
  if (!hasExplicitWrite && /^\s*[^>]*(?:2>&1|>\s*(?:\$null|\/dev\/null|nul\b))\s*$/i.test(strippedInline.toLowerCase())) {
    return false;
  }
  const artNorm = normalizePathKey(artifactDirectoryPath);
  if (artNorm && low.includes(artNorm)) return false;
  if (low.includes('/scratch/')) return false;
  if (Array.isArray(workspacePaths)) {
    for (const wp of workspacePaths) {
      const wNorm = normalizePathKey(wp);
      if (wNorm && low.includes(wNorm)) return true;
    }
  }
  if (low.includes('os.tmpdir') || low.includes('/temp/')) return false;
  return true;
}

function isShellFileDeleteCommand(cmdLine, artifactDirectoryPath, workspacePaths = []) {
  const cmd = String(cmdLine || '');
  const isDel = /(?:^|[;&|]\s*)(?:rm\s+|remove-item\b|del\s+|erase\s+|unlink\s+|git\s+rm\b)/i.test(cmd);
  if (!isDel) return false;
  const low = cmd.toLowerCase().replace(/\\/g, '/');
  const artNorm = normalizePathKey(artifactDirectoryPath);
  if (artNorm && low.includes(artNorm)) return false;
  if (low.includes('/scratch/')) return false;
  if (Array.isArray(workspacePaths)) {
    for (const wp of workspacePaths) {
      const wNorm = normalizePathKey(wp);
      if (wNorm && low.includes(wNorm)) return true;
    }
  }
  if (low.includes('os.tmpdir') || low.includes('/temp/')) return false;
  return true;
}

export function checkDeliveryReceipt(replyText) {
  const text = String(replyText || '');
  if (!text.trim()) {
    return { ok: false, missing: ['改了什么', '没测试什么', '你自己应该检查什么'] };
  }
  const missing = [];
  const hasWhatChanged =
    /(?:改了什么|修改了什么|改动内容|变更清单|改动清单|已修改|修改内容|做了哪些改动|改动文件|变更文件|what\s+(?:was\s+)?changed)/i.test(
      text,
    );
  const hasNotTested =
    /(?:没(?:有)?测(?:试)?什么|未测试|尚未测试|未覆盖|未验证|测试盲区|测试范围|未跑测试|not\s+tested|untested)/i.test(
      text,
    );
  const hasUserCheck =
    /(?:应该检查什么|你自己(?:应该|需要)?检查|建议你检查|请你检查|人工检查|人工复核|验收清单|自行检查|需要你检查|what\s+you\s+should\s+check)/i.test(
      text,
    );
  if (!hasWhatChanged) missing.push('改了什么');
  if (!hasNotTested) missing.push('没测试什么');
  if (!hasUserCheck) missing.push('你自己应该检查什么');
  return { ok: missing.length === 0, missing };
}

function extractLastAssistantText(transcriptPath, maxBytes = 65536) {
  if (!transcriptPath || !fs.existsSync(transcriptPath)) return '';
  try {
    const st = fs.statSync(transcriptPath);
    const readSize = Math.min(st.size, maxBytes);
    const start = Math.max(0, st.size - readSize);
    const fd = fs.openSync(transcriptPath, 'r');
    const buf = Buffer.alloc(readSize);
    fs.readSync(fd, buf, 0, readSize, start);
    fs.closeSync(fd);
    const lines = buf.toString('utf8').split(/\r?\n/).filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i--) {
      try {
        const obj = JSON.parse(lines[i]);
        if (obj?.type === 'PLANNER_RESPONSE' && typeof obj?.content === 'string' && obj.content.trim()) {
          return obj.content.trim();
        }
        const resp =
          obj?.plannerResponse?.modifiedResponse ||
          obj?.plannerResponse?.response ||
          obj?.assistantMessage?.text ||
          (obj?.role === 'assistant' ? obj?.content || obj?.text : '') ||
          '';
        if (typeof resp === 'string' && resp.trim()) return resp.trim();
      } catch {}
    }
  } catch {}
  return '';
}

function extractTargetPaths(toolName, args) {
  const out = [];
  if (!args || typeof args !== 'object') return out;
  const single = args.Path || args.AbsolutePath || args.path || args.filePath;
  if (typeof single === 'string' && single.trim()) out.push(single.trim());
  if (Array.isArray(args.edits)) {
    for (const e of args.edits) {
      if (e && typeof e.path === 'string') out.push(e.path);
      else if (e && typeof e.Path === 'string') out.push(e.Path);
    }
  }
  return out;
}

function extractEditPairs(toolName, args) {
  const pairs = [];
  if (!args || typeof args !== 'object') return pairs;
  const mainPath = String(args.Path || args.AbsolutePath || args.path || args.filePath || '').trim();
  if (toolName === 'write_file' && mainPath) {
    pairs.push({ path: mainPath, oldText: '', newText: String(args.Content || '') });
  } else if (toolName === 'edit_file' && mainPath) {
    if (Array.isArray(args.Edits) && args.Edits.length > 0) {
      for (const e of args.Edits) {
        pairs.push({ path: mainPath, oldText: String(e?.Target || ''), newText: String(e?.Replacement || '') });
      }
    } else {
      pairs.push({ path: mainPath, oldText: String(args.Target || ''), newText: String(args.Replacement || '') });
    }
  } else if (toolName === 'apply_edits' && Array.isArray(args.edits)) {
    for (const e of args.edits) {
      const p = String(e?.path || e?.Path || mainPath || '').trim();
      if (!p) continue;
      pairs.push({
        path: p,
        oldText: String(e?.target || e?.Target || e?.oldText || ''),
        newText: String(e?.replacement || e?.Replacement || e?.newText || ''),
      });
    }
  }
  return pairs;
}

export function evaluateWorkflowHook(payload, topLevel = true) {
  if (!topLevel || !payload || typeof payload !== 'object') return null;
  const convId = String(payload.conversationId || 'default');
  const ev = String(payload.hookEventName || '');
  const guard = readGuardConfig();
  const state = loadWorkflowState(convId);
  const rawInput = String(payload.lastUserInput || payload.prompt || '').trim();
  const artDir = payload.artifactDirectoryPath || '';
  const wsPaths = Array.isArray(payload.workspacePaths) ? payload.workspacePaths : [];

  if (ev === 'PreInvocation') {
    const invNum = Number(payload.invocationNum ?? 0);
    const incomingHash = rawInput ? `${rawInput.length}:${rawInput.slice(0, 48)}` : '';
    const isNewPromptMidLoop =
      invNum > 0 &&
      incomingHash &&
      incomingHash !== state.turn.promptHash &&
      !isControlOrTrivialPrompt(rawInput);

    if (invNum !== 0 && !isNewPromptMidLoop) return null;

    // Handle direct chat commands synced with panel toggle button
    const wfCmd = detectWorkflowChatCommand(rawInput);
    let notice = '';
    if (wfCmd) {
      if (wfCmd.action === 'enable') {
        state.enabled = true;
        state.stage = 'plan_gate';
        state.planPresented = false;
        state.deliveryCompleted = false;
        notice = '• [七步规范已开启] 当前处于阶段 1-3 规划锁（先理解解释不改任何东西 → 先问清楚 → 给 2 种最简方案等用户选择）。';
      } else if (wfCmd.action === 'disable') {
        state.enabled = false;
        notice = '• [七步规范已关闭] 本对话已停用七步工程规范。';
      } else if (wfCmd.action === 'stage_plan') {
        state.enabled = true;
        state.stage = 'plan_gate';
        state.planPresented = false;
        notice = '• [七步规范已重置] 已切回阶段 1-3 规划锁（禁写盘）。';
      } else if (wfCmd.action === 'stage_execute') {
        state.enabled = true;
        state.stage = 'execute';
        notice = '• [七步规范已解锁] 已进入阶段 4-7 执行、破测、安全审查与交付清单。';
      }
      saveWorkflowState(convId, state);
    }

    const active = isWorkflowEnabledForState(state, guard);
    if (!active && !notice) return null;

    if (rawInput.includes('[agy-dart TTL保活')) {
      state.turn.stopBlockedCount = 0;
      saveWorkflowState(convId, state);
      return null;
    }

    const isCompact = /^\/compact\b/i.test(rawInput);
    const isAutoIterLaunch = !isCompact && isAutoIterateLaunchPrompt(rawInput);
    let unlockedNow = false;
    if (active && !wfCmd && state.stage === 'plan_gate') {
      if (isCompact) {
        // Recover approval even if /compact immediately followed user's "选方案A" / "可以直接执行"
        const compactGoal = extractCompactGoalText(rawInput);
        if (
          isWorkflowApprovalPrompt(compactGoal, true) ||
          isAutoIterateLaunchPrompt(compactGoal) ||
          recentTranscriptHasApproval(payload.transcriptPath, Boolean(state.planPresented))
        ) {
          state.stage = 'execute';
          state.deliveryCompleted = false;
          unlockedNow = true;
        }
      } else if (isAutoIterLaunch || isWorkflowApprovalPrompt(rawInput, Boolean(state.planPresented))) {
        state.stage = 'execute';
        state.deliveryCompleted = false;
        unlockedNow = true;
      }
    }

    if (isCompact) {
      state.turn.stopBlockedCount = 0;
      state.turn.codeEdits = [];
      saveWorkflowState(convId, state);
      if (!active) return null;
      // Always re-inject concise 1-7 workflow rules after /compact because context compaction clears prior reminders
    }

    const isTrivial = isControlOrTrivialPrompt(rawInput);
    if (!isTrivial && !isCompact) {
      const deleteApproved = isWorkflowDeleteApprovalPrompt(rawInput);
      // Once unlocked to execute in this conversation, stay unlocked for follow-up turns
      // (user can re-lock manually via the panel button or "重置规划锁" whenever desired)
      state.turn = {
        promptHash: incomingHash,
        allowsDeadCodeDeletion: deleteApproved,
        bypassTurn: hasBypassFlag(rawInput),
        codeEdits: [],
        stopBlockedCount: 0,
      };
    } else {
      state.turn.stopBlockedCount = 0;
    }
    saveWorkflowState(convId, state);

    if (!active) {
      return {
        injectSteps: [{ systemMessage: { systemMessage: `[强化命中 · 七步工程规范]\n${notice}` } }],
      };
    }

    // Always inject all 7 steps (1–7) together as one unified workflow without splitting 1–3 and 4–7 apart
    const statusLabel =
      state.stage === 'plan_gate'
        ? '规划确认中（第1-3步完成并选定方案后自动解锁写盘）'
        : '方案已确认，可写盘执行并按全套规范交付';
    const lines = [`[强化命中 · 七步工程规范（1–7 统一生效）| 状态：${statusLabel}]`];
    if (notice) lines.push(notice);
    if (unlockedNow) {
      lines.push('• [已解锁写盘] 已收到你的方案/执行确认，现在可直接落盘实现并完成后续测试、安全与交付清单。');
    }
    lines.push(
      '1. 先理解，再改动：像用户刚接触这个仓库一样，解释这部分是怎么工作的，不要改动任何东西。',
      '2. 先问清楚：先问用户问题，直到完全清楚用户想要什么，先别写代码。',
      '3. 遏制过度建设：给出 2 种最简单的做法，等用户选择一个后再写盘（确认后自动解锁）。',
      '4. 上线前先把它弄坏：列出所有可能让它在生产环境中出问题的情况，为最严重的那些编写并跑通测试。',
      '5. 堵住安全漏洞：检测暴露密钥、未校验输入和认证漏洞——先报告，后修复（明文密钥写盘直接拦截）。',
      '6. 清理无用代码：找出不再使用的代码，在删除任何内容之前，先把列表给用户看，获批后再删。',
      '7. 清楚你交付的是什么：最终回复必须写清「改了什么」「没测试什么」「你自己应该检查什么」（缺项将被 Stop 终审拦回）。',
    );
    return {
      injectSteps: [{ systemMessage: { systemMessage: lines.join('\n') } }],
    };
  }

  const active = isWorkflowEnabledForState(state, guard);
  if (!active || state.turn.bypassTurn) return null;

  if (ev === 'PreToolUse') {
    const toolName = String(payload.toolCall?.name || '').toLowerCase();
    const args = payload.toolCall?.args || {};
    const isWriteTool = toolName === 'edit_file' || toolName === 'write_file' || toolName === 'apply_edits';

    if (isWriteTool) {
      const targets = extractTargetPaths(toolName, args);
      for (const target of targets) {
        if (isScratchOrArtifactPath(target, artDir, wsPaths)) continue;

        if (state.stage === 'plan_gate') {
          return {
            decision: 'deny',
            reason: `[强化命中 · 七步规范前置锁 (1-3步)] 本对话已开启七步工程规范，正处于「先理解解释不改任何东西 → 先问清楚 → 给 2 种最简方案等用户选择」阶段，已拦截对 ${shortName(target)} 的 ${toolName}！请先完成解释、提问并给出 2 种最简方案，等用户选方案（或在「强化命中」面板切到执行阶段）后再改代码。`,
          };
        }
      }

      const pairs = extractEditPairs(toolName, args);
      for (const pair of pairs) {
        if (!pair.path || isScratchOrArtifactPath(pair.path, artDir, wsPaths)) continue;
        if (!isCodeOrConfigFile(pair.path)) continue;

        const secHit = detectExposedSecretInText(pair.newText, pair.oldText, pair.path);
        if (secHit) {
          return {
            decision: 'deny',
            reason: `[强化命中 · 第5步安全漏洞拦截] 在 ${shortName(pair.path)} 中检测到疑似暴露密钥/凭据（${secHit.label}：${secHit.snippet}）！请遵循「先报告，后修复」规范，改用环境变量，严禁明文密钥落盘。`,
          };
        }

        if (
          state.stage === 'execute' &&
          (toolName === 'edit_file' || toolName === 'apply_edits') &&
          !state.turn.allowsDeadCodeDeletion
        ) {
          const oldNonEmpty = String(pair.oldText || '').split(/\r?\n/).filter((l) => l.trim().length > 0).length;
          const newNonEmpty = String(pair.newText || '').split(/\r?\n/).filter((l) => l.trim().length > 0).length;
          if (oldNonEmpty >= 10 && newNonEmpty / oldNonEmpty <= 0.5) {
            const droppedPct = Math.round((1 - newNonEmpty / oldNonEmpty) * 100);
            return {
              decision: 'deny',
              reason: `[强化命中 · 第6步清理无用代码拦截] 你正试图一次性删减 ${shortName(pair.path)} 中 ${droppedPct}% 代码（${oldNonEmpty} 行 → ${newNonEmpty} 行），但尚未向用户展示无用代码清单！请先列出不再使用的代码清单，待用户明确「确认删除」后再删。`,
            };
          }
        }
      }
      return null;
    }

    if (toolName === 'run_command') {
      const cmdLine = String(args.CommandLine || '');
      if (isShellWorkspaceWriteCommand(cmdLine, artDir, wsPaths)) {
        if (state.stage === 'plan_gate') {
          return {
            decision: 'deny',
            reason: '[强化命中 · 七步规范前置锁 (Shell)] 当前处于阶段 1-3（先理解 → 先问清楚 → 给 2 种最简方案等用户选择），禁止通过 Shell 向工作区写盘！',
          };
        }
        const shSec = detectExposedSecretInText(cmdLine, '');
        if (shSec) {
          return {
            decision: 'deny',
            reason: `[强化命中 · 第5步安全漏洞拦截 (Shell)] 检测到通过 Shell 写入疑似明文密钥（${shSec.label}：${shSec.snippet}）！严禁明文密钥落盘。`,
          };
        }
      }
      if (!state.turn.allowsDeadCodeDeletion && isShellFileDeleteCommand(cmdLine, artDir, wsPaths)) {
        return {
          decision: 'deny',
          reason: '[强化命中 · 第6步清理无用代码拦截 (Shell)] 删除任何工作区代码/文件前必须先把不再使用的代码清单给用户看！请先列出清单，待用户「确认删除」后再删。',
        };
      }
    }
    return null;
  }

  if (ev === 'PostToolUse') {
    if (String(payload.error || '').trim()) return null;
    const toolName = String(payload.toolCall?.name || '').toLowerCase();
    const args = payload.toolCall?.args || {};
    if (toolName === 'edit_file' || toolName === 'write_file' || toolName === 'apply_edits') {
      const targets = extractTargetPaths(toolName, args);
      let changed = false;
      for (const p of targets) {
        if (isScratchOrArtifactPath(p, artDir, wsPaths)) continue;
        if (!isCodeOrConfigFile(p)) continue;
        const norm = normalizePathKey(p);
        if (norm && !state.turn.codeEdits.includes(norm)) {
          state.turn.codeEdits.push(norm);
          changed = true;
        }
      }
      if (changed) saveWorkflowState(convId, state);
    }
    return null;
  }

  if (ev === 'Stop') {
    if (String(payload.terminationReason || '') !== 'NO_TOOL_CALL') return null;
    if ((state.turn.stopBlockedCount || 0) >= 2) return null;
    if (!payload.transcriptPath) return null;

    const lastReply = extractLastAssistantText(payload.transcriptPath);
    if (!lastReply) return null;

    if (state.stage === 'plan_gate') {
      if (detectPlanPresentedReply(lastReply)) {
        state.planPresented = true;
        saveWorkflowState(convId, state);
      }
      return null;
    }

    if (Array.isArray(state.turn.codeEdits) && state.turn.codeEdits.length > 0) {
      // Never falsely interrupt an intermediate pause waiting for an active background task to finish!
      if (hasPendingBackgroundTaskAtTail(payload.transcriptPath)) {
        return null;
      }
      const receipt = checkDeliveryReceipt(lastReply);
      if (!receipt.ok) {
        state.turn.stopBlockedCount = (state.turn.stopBlockedCount || 0) + 1;
        saveWorkflowState(convId, state);
        return {
          decision: 'continue',
          reason: `[强化命中 · 第7步交付清单拦截] 本对话已开启七步工程规范，你本轮修改了代码但回复缺少交付三要素：${receipt.missing.map((m) => `「${m}」`).join('、')}！请明确补全：① 改了什么；② 没测试什么；③ 你自己应该检查什么，再结束本轮。`,
        };
      }
      state.deliveryCompleted = true;
      saveWorkflowState(convId, state);
    }
    return null;
  }

  return null;
}
