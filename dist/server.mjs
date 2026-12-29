import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  analyzeConversationSkillInvocations,
  analyzeRealConversationTranscript,
  buildCompactCommand,
  copyTextToClipboard,
  deployWorkspaceIgnores,
  findNewestNativeTopLevelConversation,
  formatTokensExact,
  getConversationAnnotationTitle,
  getConversationViewMeta,
  getStateDir,
  grantOneTimeBypass,
  isTopLevelConversation,
  pollActiveViewedConversation,
  readAgyDartConfig,
  readAgyDartKeepaliveState,
  readAgyDartPluginMeta,
  readConversationDbTelemetry,
  readConversationNativeSummary,
  readGuardConfig,
  readGuardStats,
  readSubagentModelDetails,
  resolveCompactTranscriptPath,
  restoreArchivedSkills,
  saveGuardConfig,
  slimIdleSkills,
  sumConversationSubagentTokens,
  syncAgyDartSqliteMeta,
  updateAgyDartConfig,
} from '../scripts/cache-guard-lib.mjs';
import {
  getAdvisorSnapshot,
  getWorkflowSnapshot,
  isWorkspaceStopFlagActiveForConv,
  loadAutoIterateState,
  setAutoIterateState,
  setConversationAdvisorState,
  setConversationWorkflowState,
  setDefaultAdvisorEnabled,
  setDefaultWorkflowEnabled,
} from '../scripts/workflow-rules-lib.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(__dirname, '..');
const APP_URI = 'ui://model-roles-panel/app.html';
const APP_HTML_PATH = path.join(__dirname, 'app.html');

const MODEL_NAME_MAP = {
  'gemini-4-neon-xhigh': 'Gemini 4 Neon (XHigh)',
  'gemini-4-neon-high': 'Gemini 4 Neon (High)',
  'gemini-4-neon-medium': 'Gemini 4 Neon (Medium)',
  'gemini-4-neon-low': 'Gemini 4 Neon (Low)',
  'gemini-4-carbon-xhigh': 'Gemini 4 Carbon (XHigh)',
  'gemini-4-carbon-high': 'Gemini 4 Carbon (High)',
  'gemini-4-carbon-medium': 'Gemini 4 Carbon (Medium)',
  'gemini-4-carbon-low': 'Gemini 4 Carbon (Low)',
  'gemini-4-hydrogen-high': 'Gemini 4 Hydrogen (High)',
  'gemini-4-hydrogen-medium': 'Gemini 4 Hydrogen (Medium)',
  'gemini-4-hydrogen-low': 'Gemini 4 Hydrogen (Low)',
};

function formatModelName(raw) {
  if (!raw) return '无模型记录';
  const key = String(raw).trim();
  if (key === '__checkpoint__') return '上下文压缩摘要 (CHECKPOINT)';
  if (key === '__unknown__') return '未知模型';
  if (MODEL_NAME_MAP[key]) return MODEL_NAME_MAP[key];
  const parts = key.split(/[-_]+/).filter(Boolean);
  if (parts.length === 0) return key;
  return parts
    .map((p) => {
      if (p.toLowerCase() === 'xhigh') return '(XHigh)';
      if (['high', 'medium', 'low'].includes(p.toLowerCase())) {
        return `(${p.charAt(0).toUpperCase()}${p.slice(1).toLowerCase()})`;
      }
      return p.charAt(0).toUpperCase() + p.slice(1);
    })
    .join(' ');
}

function extractHostMetaConvId(extra) {
  const meta = extra?._meta || {};
  const candidates = [
    meta.rootConversationId,
    meta.conversationId,
    meta.parentConversationId,
    meta.sessionId,
    extra?.sessionId,
    process.env.ANTIGRAVITY_CONVERSATION_ID,
  ];
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const s = raw.trim();
    if (s && s !== 'default' && s !== 'all' && /^[A-Za-z0-9._-]{8,128}$/.test(s) && !s.includes('..')) {
      return s;
    }
  }
  return '';
}

function getBrainRoot() {
  return path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
}

function readLatestHookState() {
  const candidates = [
    path.join(getStateDir(), 'latest.json'),
    path.join(pluginRoot, '.state', 'latest.json'),
  ];
  for (const p of candidates) {
    try {
      if (!fs.existsSync(p)) continue;
      const stat = fs.statSync(p);
      const data = JSON.parse(fs.readFileSync(p, 'utf8'));
      return { ...data, mtimeMs: stat.mtimeMs };
    } catch {
      // ignore
    }
  }
  return null;
}

function findNewestTopLevelTranscript() {
  const brainRoot = getBrainRoot();
  if (!fs.existsSync(brainRoot)) return null;
  let best = null;
  try {
    for (const ent of fs.readdirSync(brainRoot, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue;
      const cid = ent.name;
      const tp = path.join(brainRoot, cid, '.system_generated', 'logs', 'transcript.jsonl');
      if (!fs.existsSync(tp)) continue;
      const st = fs.statSync(tp);
      if (st.size <= 0) continue;
      if (best && st.mtimeMs <= best.mtimeMs) continue;
      if (!isTopLevelConversation(cid)) continue;
      best = { conversationId: cid, transcriptPath: tp, mtimeMs: st.mtimeMs };
    }
  } catch {}
  return best;
}

function loadConversationEntry(convId) {
  if (!convId) return null;
  const tp = path.join(getBrainRoot(), convId, '.system_generated', 'logs', 'transcript.jsonl');
  if (fs.existsSync(tp)) {
    try {
      const st = fs.statSync(tp);
      let fallbackTitle = convId.slice(0, 8);
      if (st.size > 0) {
        const fd = fs.openSync(tp, 'r');
        try {
          const buf = Buffer.alloc(4096);
          const n = fs.readSync(fd, buf, 0, buf.length, 0);
          const firstLine = buf.toString('utf8', 0, n).split(/\r?\n/)[0];
          if (firstLine) {
            const o = JSON.parse(firstLine);
            const clean = String(o.content || '')
              .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, '')
              .replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/gi, '')
              .replace(/<[^>]+>/g, '')
              .replace(/\s+/g, ' ')
              .trim();
            if (clean) fallbackTitle = clean.slice(0, 32) + (clean.length > 32 ? '...' : '');
          }
        } finally {
          fs.closeSync(fd);
        }
      }
      return {
        conversationId: convId,
        transcriptPath: tp,
        mtimeMs: st.mtimeMs,
        fallbackTitle,
      };
    } catch {
      // fall through to native summary fallback
    }
  }
  // Support brand-new conversations immediately while turn 1 is still thinking (before transcript.jsonl exists)
  const native = readConversationNativeSummary(convId);
  const vm = getConversationViewMeta(convId);
  if (native.found || vm.viewMs > 0) {
    return {
      conversationId: convId,
      transcriptPath: tp,
      mtimeMs: native.lastModifiedMs || vm.viewMs || Date.now(),
      fallbackTitle: vm.title || native.title || convId.slice(0, 8),
    };
  }
  return null;
}

const ITER_AGENT_NAMES = new Set([
  'iter-fortifier',
  'iter-innovator',
  'iter-systems-analyst',
  'iter-refactorer',
]);

const ITER_SLOTS = [
  { key: 'sub1', badge: '子1', title: '暴力强化', agentName: 'iter-fortifier', roleRe: /子1|fortifier/i },
  { key: 'sub2', badge: '子2', title: '创新机制', agentName: 'iter-innovator', roleRe: /子2|innovator/i },
  { key: 'sub3', badge: '子3', title: '系统学分析', agentName: 'iter-systems-analyst', roleRe: /子3|systems-analyst/i },
  { key: 'sub4', badge: '子4', title: '拆解重构', agentName: 'iter-refactorer', roleRe: /子4|refactorer/i },
];

function readAutoIterateStatus(conversationId = '', workspacePath = '', childSubagents = null, currentModel = '') {
  const cid = String(conversationId || '').trim();
  const aiState = loadAutoIterateState(cid || 'default');
  const ws = String(workspacePath || aiState.lastWorkspacePath || '').trim();
  let hasHistory = false;
  let completedRounds = 0;
  let hasStopFile = false;
  if (ws) {
    try {
      const histPath = path.join(ws, '.auto-iterate', 'history.md');
      if (fs.existsSync(histPath)) {
        hasHistory = true;
        const raw = fs.readFileSync(histPath, 'utf8').slice(0, 65536);
        const matches = raw.match(/^###\s+第\s*\d+\s*轮迭代结果/gm);
        completedRounds = matches ? matches.length : 0;
      }
      hasStopFile = isWorkspaceStopFlagActiveForConv(ws, cid);
    } catch {
      // ignore
    }
  }

  const rawSubs = cid
    ? readSubagentModelDetails(cid, 32, { workspacePath: ws, trackedWorkers: aiState.workers || {} })
    : [];
  const fullSubagents = rawSubs.map((d) => ({
    id: d.id,
    agentName: d.agentName,
    roleTitle: d.roleTitle,
    stepCount: d.stepCount,
    isRunning: d.isRunning,
    model: d.model,
    modelDisplay: d.model ? formatModelName(d.model) : '未记录模型',
    totalTokens: d.totalTokens,
    timeLabel: d.timeLabel,
  }));

  const runningIterAgents = [];
  const byAgent = Array.isArray(childSubagents?.byAgent) ? childSubagents.byAgent : [];
  for (const a of byAgent) {
    const nm = String(a?.agentName || '').toLowerCase();
    if (ITER_AGENT_NAMES.has(nm) && Number(a?.running || 0) > 0) {
      runningIterAgents.push(nm);
    }
  }
  for (const sub of fullSubagents) {
    if (!sub.isRunning) continue;
    const hitSlot = ITER_SLOTS.find(
      (sl) => sub.agentName.toLowerCase() === sl.agentName || sl.roleRe.test(sub.roleTitle || ''),
    );
    if (hitSlot && !runningIterAgents.includes(hitSlot.badge)) {
      runningIterAgents.push(hitSlot.badge);
    }
  }

  const inheritLabel = currentModel ? `继承 · ${formatModelName(currentModel)}` : '继承主模型';
  const slots = ITER_SLOTS.map((sl) => {
    const matches = fullSubagents.filter(
      (s) => s.agentName.toLowerCase() === sl.agentName || sl.roleRe.test(s.roleTitle || ''),
    );
    if (matches.length > 0) {
      const primary = matches[0];
      const withModel = matches.find((m) => Boolean(m.model)) || primary;
      const anyRunning = matches.some((m) => m.isRunning);
      const totalSteps = matches.reduce((sum, m) => sum + (Number(m.stepCount) || 0), 0);
      return {
        key: sl.key,
        badge: sl.badge,
        title: sl.title,
        agentName: sl.agentName,
        status: anyRunning ? 'running' : 'done',
        runCount: matches.length,
        stepCount: totalSteps,
        shortId: primary.id,
        model: withModel.model,
        modelDisplay: withModel.model ? withModel.modelDisplay : inheritLabel,
        measured: Boolean(withModel.model),
      };
    }
    return {
      key: sl.key,
      badge: sl.badge,
      title: sl.title,
      agentName: sl.agentName,
      status: 'idle',
      runCount: 0,
      stepCount: 0,
      shortId: '',
      model: '',
      modelDisplay: inheritLabel,
      measured: false,
    };
  });

  const enabled = aiState.enabled !== false && !hasStopFile;
  const stopRequested = Boolean(aiState.stopRequested || hasStopFile || !enabled);
  const hbMs = aiState.workflowHeartbeatAt ? Date.parse(aiState.workflowHeartbeatAt) || 0 : 0;
  const workflowHeartbeatFresh = Boolean(aiState.workflowActive && hbMs > 0 && Date.now() - hbMs < 20 * 60 * 1000);
  const isActivelyRunning = Boolean(
    enabled && !stopRequested && (aiState.runningIntent || workflowHeartbeatFresh || runningIterAgents.length > 0),
  );

  return {
    conversationId: cid || 'default',
    enabled,
    runningIntent: isActivelyRunning,
    stopRequested,
    rounds: Number(aiState.rounds) || 2,
    workspacePath: ws,
    hasHistory,
    completedRounds,
    runningIterAgents,
    slots,
    allSubagents: fullSubagents.slice(0, 16),
  };
}

async function collectLiveConversationSnapshot(options = {}) {
  const {
    requestedConversationId = '',
    prevConversationId = '',
    hostMetaConvId = '',
  } = typeof options === 'string'
    ? { requestedConversationId: options }
    : options || {};

  const now = Date.now();
  const guard = readGuardConfig();
  const stats = readGuardStats();
  const dart = readAgyDartConfig();
  const dartMeta = readAgyDartPluginMeta();
  const effectiveTtlSec = dart.cacheTtlSec || guard.ttlSec;
  const hookState = readLatestHookState();

  let targetId = '';
  if (requestedConversationId) {
    targetId = requestedConversationId;
  } else {
    const viewed = pollActiveViewedConversation(prevConversationId);
    const viewedMs = viewed?.viewMs || 0;
    const newestNative = findNewestNativeTopLevelConversation();
    const nativeInputMs = newestNative?.lastUserInputMs || 0;
    const nativeEmptyNewMs =
      newestNative && nativeInputMs === 0 && newestNative.stepCount === 0
        ? newestNative.lastModifiedMs || 0
        : 0;
    const nativeSignalMs = nativeInputMs > 0 ? nativeInputMs : nativeEmptyNewMs;

    const promptCid = String(hookState?.lastUserPromptConvId || '');
    const promptTs = Number(hookState?.lastUserPromptTs) || 0;
    // Only let a brand-new user prompt override the currently viewed tab within a tight 12s window
    const hasFreshUserPrompt =
      Boolean(promptCid) &&
      promptTs > viewedMs + 500 &&
      now - promptTs < 12 * 1000 &&
      isTopLevelConversation(promptCid);

    const topNewest = findNewestTopLevelTranscript();
    let hasBrandNewUnviewedChat = false;
    if (topNewest && topNewest.mtimeMs > viewedMs + 1500 && now - topNewest.mtimeMs < 15000) {
      const meta = getConversationViewMeta(topNewest.conversationId);
      if (!meta.archived && meta.viewMs === 0) {
        hasBrandNewUnviewedChat = true;
      }
    }

    // Priority: host-bound owning conversation > fresh user submit (<12s) > currently viewed tab > brand-new unviewed chat > fallbacks
    // Background running conversations (newestNative / hookState.conversationId) must NEVER hijack the user's viewed tab!
    if (hostMetaConvId && isTopLevelConversation(hostMetaConvId)) {
      targetId = hostMetaConvId;
    } else if (hasFreshUserPrompt) {
      targetId = promptCid;
    } else if (viewed?.conversationId) {
      targetId = viewed.conversationId;
    } else if (hasBrandNewUnviewedChat && topNewest) {
      targetId = topNewest.conversationId;
    } else if (newestNative?.conversationId) {
      targetId = newestNative.conversationId;
    } else if (hookState?.conversationId && isTopLevelConversation(hookState.conversationId)) {
      targetId = hookState.conversationId;
    } else if (topNewest) {
      targetId = topNewest.conversationId;
    }
  }

  let chosen = loadConversationEntry(targetId);
  if (!chosen) {
    const fallbackNewest = findNewestTopLevelTranscript();
    if (fallbackNewest) chosen = loadConversationEntry(fallbackNewest.conversationId);
  }

  const dartPayload = {
    exists: dart.exists,
    installed: dartMeta.installed,
    version: dartMeta.version,
    dbConnected: dartMeta.dbConnected,
    configConnected: dartMeta.configConnected,
    linked: dartMeta.installed && (dartMeta.configConnected || dartMeta.dbConnected),
    stablePrefixOnly: dart.stablePrefixOnly,
    ttlKeepalive: dart.ttlKeepalive,
    ttlKeepaliveMaxCount: dart.ttlKeepaliveMaxCount,
    ttlKeepaliveIntervalSec: dart.ttlKeepaliveIntervalSec,
    ttlKeepaliveMinTokens: dart.ttlKeepaliveMinTokens,
    ttlDesktopNotify: dart.ttlDesktopNotify,
    readDedup: dart.readDedup,
    readDedupMinBytes: dart.readDedupMinBytes,
    diffRead: dart.diffRead,
    readGuardHeadOverwrite: dart.readGuardHeadOverwrite,
    readGuardMode: dart.readGuardMode,
    maxReadBytes: dart.maxReadBytes,
    maxLineRange: dart.maxLineRange,
    maxOutputBytes: dart.maxOutputBytes,
    shellDumpMaxBytes: dart.shellDumpMaxBytes,
    cliFilter: dart.cliFilter,
    cacheWatch: dart.cacheWatch,
    isExtreme99Active: dart.isExtreme99Active,
    effectiveTtlSec,
    keepaliveUsed: 0,
    coldMissTripped: false,
  };

  if (!chosen) {
    return {
      found: false,
      isRunning: false,
      nativeStatus: '',
      activeToolName: '',
      conversationId: '',
      conversationTitle: '未检测到打开的对话',
      stepCount: 0,
      currentTurnSteps: 0,
      lastUserInputLabel: '',
      lastModifiedLabel: '',
      workspacePath: '',
      currentModel: null,
      currentModelDisplay: '无',
      modelsUsed: [],
      modelsBreakdown: [],
      modelSwitchCount: 0,
      childSubagents: {
        totalCount: 0,
        runningCount: 0,
        officialCount: 0,
        customCount: 0,
        byAgent: [],
        recent: [],
      },
      skillTelemetry: {
        uniqueCount: 0,
        totalCalls: 0,
        mainCalls: 0,
        subagentCalls: 0,
        activeSkillName: '',
        skills: [],
        timeline: [],
      },
      currentTurn: {
        turnIndex: 0,
        startStepIndex: 0,
        startTimeLabel: '',
        promptPreview: '',
        steps: 0,
        subagentCount: 0,
        subagentSteps: 0,
        mainTotalAllTokens: 0,
        subagentTotalAllTokens: 0,
        cacheReadTokens: 0,
        uncachedInputTokens: 0,
        outputTokens: 0,
        totalAllTokens: 0,
        netNewTokens: 0,
        effectiveTotalTokens: 0,
        effectiveNetNewTokens: 0,
        wastedTotalTokens: 0,
        effectiveRatePct: 0,
        checkpointTokens: 0,
      },
      conversationTotals: {
        mainSteps: 0,
        mainCachedTokens: 0,
        mainUncachedInputTokens: 0,
        mainOutputTokens: 0,
        mainTotalAllTokens: 0,
        mainNetNewTokens: 0,
        keepaliveSpentTokens: 0,
        refillWasteTokens: 0,
        reworkWasteTokens: 0,
        fluffWasteTokens: 0,
        checkpointSpentTokens: 0,
        checkpointCount: 0,
        subagentCount: 0,
        subagentSteps: 0,
        subagentCachedTokens: 0,
        subagentUncachedInputTokens: 0,
        subagentOutputTokens: 0,
        subagentTotalAllTokens: 0,
        subagentNetNewTokens: 0,
        grandSteps: 0,
        grandCachedTokens: 0,
        grandUncachedInputTokens: 0,
        grandOutputTokens: 0,
        grandTotalAllTokens: 0,
        grandNetNewTokens: 0,
        grandEffectiveTotalTokens: 0,
        grandEffectiveNetNewTokens: 0,
        grandWastedTotalTokens: 0,
        grandWastedNetNewTokens: 0,
        grandEffectiveRatePct: 0,
        grandEffectiveNetRatePct: 0,
      },
      wasteBlocked: null,
      transcript: null,
      dbTelemetry: null,
      live: {
        hasData: false,
        warmthState: 'idle',
        warmthPct: 0,
        idleSec: 0,
        remainSec: 0,
        effectiveTtlSec,
        totalContextTokens: 0,
        totalContextLabel: '0',
        willBlockNextSend: false,
        recommendedCompactCmd: '/compact 继续',
      },
      guard,
      dart: dartPayload,
      workflow: getWorkflowSnapshot('', guard),
      advisor: getAdvisorSnapshot('', guard),
      autoIterate: readAutoIterateStatus('', '', null, ''),
      checkedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
    };
  }

  const native = readConversationNativeSummary(chosen.conversationId);
  const tx = analyzeRealConversationTranscript(chosen.transcriptPath);
  const subTok = sumConversationSubagentTokens(
    chosen.conversationId,
    tx?.currentTurn?.startTsMs || 0,
  );
  const dbTelemetry = readConversationDbTelemetry(chosen.conversationId);
  const keepaliveState = await readAgyDartKeepaliveState(chosen.conversationId);
  dartPayload.keepaliveUsed = Number(keepaliveState?.usedCount) || 0;
  dartPayload.coldMissTripped = Boolean(keepaliveState?.coldMissTripped);

  const pbTitle = getConversationAnnotationTitle(chosen.conversationId);
  const conversationTitle =
    pbTitle || native.title || chosen.fallbackTitle || chosen.conversationId.slice(0, 8);

  const runningMap = hookState?.running && typeof hookState.running === 'object' ? hookState.running : {};
  const stoppedMap = hookState?.stopped && typeof hookState.stopped === 'object' ? hookState.stopped : {};
  const hookRun = runningMap[chosen.conversationId];
  const stopTs = Number(stoppedMap[chosen.conversationId]) || 0;
  const hookActivelyRunning =
    Boolean(hookRun && Number.isFinite(Number(hookRun.ts)) && now - Number(hookRun.ts) < 60000) &&
    !(stopTs > Number(hookRun.ts));

  // Primary truth: Antigravity's own conversation_summaries.db CASCADE_RUN_STATUS_RUNNING
  const isRunning = native.found
    ? native.isNativeRunning || hookActivelyRunning
    : hookActivelyRunning || Boolean(tx?.turnOpen && now - chosen.mtimeMs < 30000);

  const activeToolName = isRunning
    ? String(
        hookRun?.toolName ||
          (hookState?.conversationId === chosen.conversationId ? hookState?.toolName : '') ||
          (tx?.latestStep?.tools?.length ? tx.latestStep.tools[tx.latestStep.tools.length - 1] : '') ||
          '',
      )
    : '';
  const activeHookSkill = isRunning ? String(hookRun?.skillName || '') : '';
  const rawSkillTelemetry = analyzeConversationSkillInvocations(
    chosen.conversationId,
    chosen.transcriptPath,
    activeHookSkill,
  );
  const skillTelemetry = {
    ...rawSkillTelemetry,
    skills: rawSkillTelemetry.skills.map((s) => ({
      ...s,
      lastModelDisplay: s.lastModel ? formatModelName(s.lastModel) : '',
    })),
    timeline: rawSkillTelemetry.timeline.map((ev) => ({
      ...ev,
      modelDisplay: ev.model ? formatModelName(ev.model) : '',
    })),
  };

  const latestStep = tx?.latestStep || null;
  const hasData = Boolean(latestStep && latestStep.totalPromptTokens > 0);
  const anchorTsMs = latestStep?.tsMs || native.lastModifiedMs || chosen.mtimeMs;
  const idleSec = hasData && anchorTsMs > 0 ? Math.max(0, Math.floor((now - anchorTsMs) / 1000)) : 0;
  const remainSec = hasData ? Math.max(0, effectiveTtlSec - idleSec) : 0;
  const warmthPct = hasData
    ? Math.max(0, Math.min(100, Math.round((remainSec / Math.max(1, effectiveTtlSec)) * 100)))
    : 0;
  const warmthState = !hasData ? 'idle' : remainSec <= 0 ? 'cold' : remainSec <= 60 ? 'expiring' : 'warm';
  const totalContextTokens = latestStep?.totalPromptTokens || 0;
  const willBlockNextSend =
    guard.enabled && hasData && totalContextTokens >= guard.minTokens && remainSec <= 0;

  const sweetSpotTokens = guard.compactWarnTokens || 180000;
  const dangerTokens = 350000;
  const autoCompactLine = 500000;
  const rawComp = tx?.compactionAdvisor || null;
  const compactionAdvisor = rawComp
    ? (() => {
        const cur = rawComp.currentContextTokens || 0;
        const urgency =
          cur >= dangerTokens
            ? 'urgent'
            : cur >= sweetSpotTokens
            ? 'recommended'
            : cur >= Math.round(sweetSpotTokens * 0.65)
            ? 'ready'
            : 'idle';
        const urgencyLabel =
          urgency === 'urgent'
            ? '立即无损压缩（逼近 500000 自动压缩红线）'
            : urgency === 'recommended'
            ? '黄金无损压缩窗口（此刻压缩最省且不降质）'
            : urgency === 'ready'
            ? '上下文适中（可按需无损瘦身）'
            : '轻量区间（暂无需压缩）';
        return {
          ...rawComp,
          sweetSpotTokens,
          dangerTokens,
          autoCompactLine,
          pressurePct: Math.max(0, Math.min(100, Math.round((cur / autoCompactLine) * 100))),
          sweetSpotMarkPct: Math.max(10, Math.min(85, Math.round((sweetSpotTokens / autoCompactLine) * 100))),
          urgency,
          urgencyLabel,
        };
      })()
    : null;

  const hasRecentBlockedCompact =
    Boolean(stats.lastCompactCmd) &&
    Number.isFinite(stats.lastCompactAtMs) &&
    now - stats.lastCompactAtMs < 10 * 60 * 1000;
  const recommendedCompactCmd = hasRecentBlockedCompact
    ? stats.lastCompactCmd
    : compactionAdvisor?.losslessCompactCmd || '/compact 继续';

  const currentModel = tx?.currentModel || null;
  const modelsUsed = (tx?.modelsUsed || []).map((m) => ({
    ...m,
    modelDisplay: formatModelName(m.model),
    cachedLabel: formatTokensExact(m.cachedTokens),
    uncachedLabel: formatTokensExact(m.uncachedInputTokens),
    outputLabel: formatTokensExact(m.outputTokens),
  }));

  const rawTurn = tx?.currentTurn || {
    turnIndex: 0,
    startStepIndex: 0,
    startTimeLabel: '',
    promptPreview: '',
    steps: 0,
    cacheReadTokens: 0,
    uncachedInputTokens: 0,
    outputTokens: 0,
    totalAllTokens: 0,
    netNewTokens: 0,
    checkpointTokens: 0,
  };
  const turnTotalAll = (rawTurn.totalAllTokens || 0) + subTok.turnTotalAllTokens;
  const turnWastedAll = (rawTurn.wastedTotalTokens || 0) + (subTok.turnWastedTotalTokens || 0);
  const turnEffectiveAll = Math.max(0, turnTotalAll - turnWastedAll);
  const turnEffectiveNet = Math.max(
    0,
    (rawTurn.netNewTokens || 0) + subTok.turnNetNewTokens - turnWastedAll,
  );
  const currentTurn = {
    turnIndex: rawTurn.turnIndex || 0,
    startStepIndex: rawTurn.startStepIndex || 0,
    startTimeLabel: rawTurn.startTimeLabel || '',
    promptPreview: rawTurn.promptPreview || '',
    steps: rawTurn.steps || 0,
    subagentCount: subTok.turnSubagentCount,
    subagentSteps: subTok.turnSubagentSteps,
    mainTotalAllTokens: rawTurn.totalAllTokens || 0,
    subagentTotalAllTokens: subTok.turnTotalAllTokens,
    cacheReadTokens: (rawTurn.cacheReadTokens || 0) + subTok.turnCacheReadTokens,
    uncachedInputTokens: (rawTurn.uncachedInputTokens || 0) + subTok.turnUncachedInputTokens,
    outputTokens: (rawTurn.outputTokens || 0) + subTok.turnOutputTokens,
    totalAllTokens: turnTotalAll,
    netNewTokens: (rawTurn.netNewTokens || 0) + subTok.turnNetNewTokens,
    effectiveTotalTokens: turnEffectiveAll,
    effectiveNetNewTokens: turnEffectiveNet,
    wastedTotalTokens: turnWastedAll,
    effectiveRatePct: turnTotalAll > 0 ? Math.round((turnEffectiveAll / turnTotalAll) * 1000) / 10 : 0,
    checkpointTokens: rawTurn.checkpointTokens || 0,
  };

  const mainCached = tx?.spentCachedTokens || 0;
  const mainUncached = tx?.spentUncachedInputTokens || 0;
  const mainOutput = tx?.spentOutputTokens || 0;
  const mainTotal = tx?.spentTotalAllTokens || 0;
  const mainNetNew = tx?.spentNetNewTokens || 0;
  const mainSteps = tx?.spentStepCount || 0;
  const mainWastedTotal = tx?.wastedTotalTokens || 0;
  const mainWastedNet = tx?.wastedNetNewTokens || 0;
  const subWastedTotal = subTok.wastedTotalTokens || 0;
  const grandTotalAllTokens = mainTotal + subTok.totalAllTokens;
  const grandNetNewTokens = mainNetNew + subTok.netNewTokens;
  const grandWastedTotalTokens = mainWastedTotal + subWastedTotal;
  const grandWastedNetNewTokens = mainWastedNet + subWastedTotal;
  const grandEffectiveTotalTokens = Math.max(0, grandTotalAllTokens - grandWastedTotalTokens);
  const grandEffectiveNetNewTokens = Math.max(0, grandNetNewTokens - grandWastedNetNewTokens);
  const conversationTotals = {
    mainSteps,
    mainCachedTokens: mainCached,
    mainUncachedInputTokens: mainUncached,
    mainOutputTokens: mainOutput,
    mainTotalAllTokens: mainTotal,
    mainNetNewTokens: mainNetNew,
    keepaliveSpentTokens: tx?.keepaliveSpentTokens || 0,
    refillWasteTokens: (tx?.refillWasteTokens || 0) + (subTok.refillWasteTokens || 0),
    reworkWasteTokens: tx?.reworkWasteTokens || 0,
    fluffWasteTokens: tx?.fluffWasteTokens || 0,
    checkpointSpentTokens: tx?.checkpointSpentTokens || 0,
    checkpointCount: tx?.checkpointCount || 0,
    subagentCount: subTok.subagentCount,
    subagentSteps: subTok.subagentSteps,
    subagentCachedTokens: subTok.cacheReadTokens,
    subagentUncachedInputTokens: subTok.uncachedInputTokens,
    subagentOutputTokens: subTok.outputTokens,
    subagentTotalAllTokens: subTok.totalAllTokens,
    subagentNetNewTokens: subTok.netNewTokens,
    grandSteps: mainSteps + subTok.subagentSteps,
    grandCachedTokens: mainCached + subTok.cacheReadTokens,
    grandUncachedInputTokens: mainUncached + subTok.uncachedInputTokens,
    grandOutputTokens: mainOutput + subTok.outputTokens,
    grandTotalAllTokens,
    grandNetNewTokens,
    grandEffectiveTotalTokens,
    grandEffectiveNetNewTokens,
    grandWastedTotalTokens,
    grandWastedNetNewTokens,
    grandEffectiveRatePct:
      grandTotalAllTokens > 0
        ? Math.round((grandEffectiveTotalTokens / grandTotalAllTokens) * 1000) / 10
        : 0,
    grandEffectiveNetRatePct:
      grandNetNewTokens > 0
        ? Math.round((grandEffectiveNetNewTokens / grandNetNewTokens) * 1000) / 10
        : 0,
  };

  // Merge exact per-model totals across main conversation + CHECKPOINT + all descendant subagents
  const mergedModelsMap = new Map();
  for (const m of tx?.spentModels || []) {
    mergedModelsMap.set(m.model, {
      model: m.model,
      modelDisplay: formatModelName(m.model),
      isCurrent: Boolean(currentModel && m.model === currentModel),
      mainSteps: m.mainSteps || 0,
      subagentSteps: 0,
      totalSteps: m.mainSteps || 0,
      cacheReadTokens: m.cacheReadTokens || 0,
      uncachedInputTokens: m.uncachedInputTokens || 0,
      outputTokens: m.outputTokens || 0,
      totalAllTokens: m.totalAllTokens || 0,
      netNewTokens: m.netNewTokens || 0,
      wastedTotalTokens: m.wastedTotalTokens || 0,
      turnSteps: m.turnSteps || 0,
      turnTotalAllTokens: m.turnTotalAllTokens || 0,
      turnNetNewTokens: m.turnNetNewTokens || 0,
    });
  }
  for (const sm of subTok.byModel || []) {
    let acc = mergedModelsMap.get(sm.model);
    if (!acc) {
      acc = {
        model: sm.model,
        modelDisplay: formatModelName(sm.model),
        isCurrent: Boolean(currentModel && sm.model === currentModel),
        mainSteps: 0,
        subagentSteps: 0,
        totalSteps: 0,
        cacheReadTokens: 0,
        uncachedInputTokens: 0,
        outputTokens: 0,
        totalAllTokens: 0,
        netNewTokens: 0,
        wastedTotalTokens: 0,
        turnSteps: 0,
        turnTotalAllTokens: 0,
        turnNetNewTokens: 0,
      };
      mergedModelsMap.set(sm.model, acc);
    }
    acc.subagentSteps += sm.subagentSteps || 0;
    acc.totalSteps += sm.subagentSteps || 0;
    acc.cacheReadTokens += sm.cacheReadTokens || 0;
    acc.uncachedInputTokens += sm.uncachedInputTokens || 0;
    acc.outputTokens += sm.outputTokens || 0;
    acc.totalAllTokens += sm.totalAllTokens || 0;
    acc.netNewTokens += sm.netNewTokens || 0;
    acc.wastedTotalTokens += sm.wastedTotalTokens || 0;
    acc.turnSteps += sm.turnSteps || 0;
    acc.turnTotalAllTokens += sm.turnTotalAllTokens || 0;
    acc.turnNetNewTokens += sm.turnNetNewTokens || 0;
  }
  const grandTotalForShare = Math.max(1, conversationTotals.grandTotalAllTokens);
  const modelsBreakdown = [...mergedModelsMap.values()]
    .sort((a, b) => b.totalAllTokens - a.totalAllTokens)
    .map((m) => {
      const promptTot = m.cacheReadTokens + m.uncachedInputTokens;
      const effTot = Math.max(0, m.totalAllTokens - (m.wastedTotalTokens || 0));
      return {
        ...m,
        effectiveTotalTokens: effTot,
        effectiveRatePct: m.totalAllTokens > 0 ? Math.round((effTot / m.totalAllTokens) * 1000) / 10 : 0,
        hitRatePct: promptTot > 0 ? Math.round((m.cacheReadTokens / promptTot) * 1000) / 10 : 0,
        sharePct: Math.round((m.totalAllTokens / grandTotalForShare) * 1000) / 10,
      };
    });

  // Real blocked invalid tokens / fluff ledger + live active defenses status
  const activeDefenses = [
    {
      key: 'zeroFluffRule',
      label: '零废话输出规则',
      active: Boolean(dbTelemetry.zeroFluffRuleActive),
      detail: dbTelemetry.zeroFluffRuleActive ? 'rules/token-zero-waste.md 已生效' : '未部署规则文件',
    },
    {
      key: 'junkBlock',
      label: '垃圾/锁文件直拦',
      active: guard.blockJunkFileReads !== false && guard.smartReadCapEnabled !== false,
      detail: 'node_modules/锁文件/构建产物/大日志自动收窄或阻挡',
    },
    {
      key: 'readCap',
      label: '大文件限读+读头改写',
      active: guard.smartReadCapEnabled !== false && Boolean(dart.readGuardHeadOverwrite),
      detail: `限读 ${guard.smartReadCapLines || 260} 行 · 单次 ${Math.round((dart.maxReadBytes || 24576) / 1024)}KB (${dart.readGuardMode})`,
    },
    {
      key: 'dedupDiff',
      label: '重复读去重+增量Diff',
      active: Boolean(dart.readDedup) && Boolean(dart.diffRead),
      detail: `≥${Math.round((dart.readDedupMinBytes || 1024) / 1024)}KB 去重 + 仅发修改差异`,
    },
    {
      key: 'cliFilter',
      label: '命令废话日志截断',
      active: Boolean(dart.cliFilter),
      detail: `输出上限 ${dart.maxOutputBytes || 3200} 字节`,
    },
    {
      key: 'zeroKeepalive',
      label: '后台OK保活0空烧',
      active: !dart.ttlKeepalive && dart.ttlKeepaliveMaxCount === 0,
      detail: !dart.ttlKeepalive ? '已彻底关闭（0 后台浪费）' : `仍在运行 (${dart.ttlKeepaliveMaxCount}次)`,
    },
    {
      key: 'workspaceIgnore',
      label: '工作区防噪 ignore',
      active: dbTelemetry.ignores.totalProjects === 0 || dbTelemetry.ignores.missingCount === 0,
      detail: `${dbTelemetry.ignores.protectedCount}/${dbTelemetry.ignores.totalProjects} 工程已部署 .antigravityignore`,
    },
    {
      key: 'skillsSlim',
      label: '闲置技能归档省流',
      active: dbTelemetry.skills.archivableCount === 0,
      detail: `已归档 ${dbTelemetry.skills.archivedCount} 个闲置视觉技能`,
    },
  ];
  const recentBlocks = [
    ...(dbTelemetry.recentHookBlocks || []).map((b) => ({
      time: b.time || '',
      kind: b.kind === 'junkBlock' ? '垃圾/锁文件阻挡' : '无范围大读限流',
      target: b.target || '',
      savedTokens: Number(b.savedTokens) || 0,
    })),
    ...(dbTelemetry.recentGhosts || []).map((g) => ({
      time: g.timeLabel || '',
      kind: '大文件全文阻挡',
      target: g.fileName || '',
      savedTokens: Number(g.savedTokens) || 0,
      savedBytesLabel: g.savedBytesLabel || '',
    })),
  ].slice(0, 6);
  const wasteBlocked = {
    totalBlockedInvalidTokens: dbTelemetry.totalConvBlockedTokens || 0,
    totalBlockedEvents: dbTelemetry.totalConvInterceptions || 0,
    eventBlockedCount: dbTelemetry.eventCount || 0,
    eventBlockedTokens: dbTelemetry.eventSavedTokens || 0,
    eventBlockedLabel: dbTelemetry.eventSavedLabel || '0 B',
    ghostBlockedCount: dbTelemetry.ghostCount || 0,
    ghostBlockedTokens: dbTelemetry.ghostSavedTokens || 0,
    ghostBlockedLabel: dbTelemetry.ghostSavedLabel || '0 B',
    hookBlockedCount: dbTelemetry.hookCappedCount || 0,
    hookJunkBlockedCount: dbTelemetry.hookJunkBlockedCount || 0,
    hookBlockedTokens: dbTelemetry.hookSavedTokens || 0,
    hookBlockedLabel: dbTelemetry.hookSavedLabel || '0 B',
    refillBlockedCount: dbTelemetry.refillBlockedCount || 0,
    refillBlockedTokens: dbTelemetry.refillBlockedTokens || 0,
    cacheSavedRefillTokens: conversationTotals.grandCachedTokens || 0,
    totalAllSavedTokens:
      (dbTelemetry.totalConvBlockedTokens || 0) + (conversationTotals.grandCachedTokens || 0),
    fluffTelemetry: {
      totalMatches: tx?.fluffTelemetry?.totalMatches || 0,
      turnMatches: tx?.fluffTelemetry?.turnMatches || 0,
      estFluffTokens: tx?.fluffTelemetry?.estFluffTokens || 0,
      zeroFluffRuleActive: Boolean(dbTelemetry.zeroFluffRuleActive),
    },
    recentBlocks,
    activeDefenses,
    activeDefensesCount: activeDefenses.filter((d) => d.active).length,
    totalDefensesCount: activeDefenses.length,
  };

  const formattedTranscript = tx
    ? {
        userTurns: tx.userTurns,
        llmCalls: tx.llmCalls,
        keepalivePings: tx.keepalivePings,
        keepaliveFailedPings: tx.keepaliveFailedPings,
        lastRealTool: tx.lastRealTool,
        rawCachedTokens: tx.rawCachedTokens,
        rawCachedLabel: formatTokensExact(tx.rawCachedTokens),
        rawUncachedInputTokens: tx.rawUncachedInputTokens,
        rawUncachedLabel: formatTokensExact(tx.rawUncachedInputTokens),
        rawOutputTokens: tx.rawOutputTokens,
        rawOutputLabel: formatTokensExact(tx.rawOutputTokens),
        rawTotalPromptTokens: tx.rawTotalPromptTokens,
        rawTotalPromptLabel: formatTokensExact(tx.rawTotalPromptTokens),
        overallHitRatePct: tx.overallHitRatePct,
        warmSteadyHitRatePct: tx.warmSteadyHitRatePct,
        warmSteadyCalls: tx.warmSteadyCalls,
        recent10AvgHitRatePct: tx.recent10AvgHitRatePct,
        ge95RatioPct: tx.ge95RatioPct,
        ge98RatioPct: tx.ge98RatioPct,
        ge99RatioPct: tx.ge99RatioPct,
        coldDrops: tx.coldDrops,
        replicaDrops: tx.replicaDrops,
        medianSteadyDeltaTokens: tx.medianSteadyDeltaTokens,
        totalLossPp: tx.totalLossPp,
        lossBreakdown: tx.lossBreakdown,
        latestStep: latestStep
          ? {
              ...latestStep,
              modelDisplay: formatModelName(latestStep.model),
              cachedLabel: formatTokensExact(latestStep.cacheReadTokens),
              inputLabel: formatTokensExact(latestStep.inputTokens),
              outputLabel: formatTokensExact(latestStep.outputTokens),
              totalLabel: formatTokensExact(latestStep.totalPromptTokens),
            }
          : null,
        recentBars: tx.recentBars.map((b) => ({
          ...b,
          modelDisplay: formatModelName(b.model),
        })),
        recentSteps: tx.recentSteps.map((s) => ({
          ...s,
          modelDisplay: formatModelName(s.model),
          cachedLabel: formatTokensExact(s.cacheReadTokens),
          inputLabel: formatTokensExact(s.inputTokens),
          outputLabel: formatTokensExact(s.outputTokens),
        })),
        recentTurns: tx.recentTurns || [],
        qualityCheck: tx.qualityCheck
          ? (() => {
              const qc = { ...tx.qualityCheck, checks: tx.qualityCheck.checks.map((c) => ({ ...c })) };
              const ctxCheck = qc.checks.find((c) => c.key === 'contextSize');
              const cur = qc.curContextTokens || 0;
              if (ctxCheck) {
                const newLvl = cur >= dangerTokens ? 'alert' : cur >= sweetSpotTokens ? 'warn' : 'ok';
                ctxCheck.level = newLvl;
                ctxCheck.hint =
                  newLvl === 'ok'
                    ? `处于 ${formatTokensExact(sweetSpotTokens)} 黄金甜点区内`
                    : newLvl === 'warn'
                    ? `超过 ${formatTokensExact(sweetSpotTokens)}，建议适时无损 /compact`
                    : `超过 ${formatTokensExact(dangerTokens)}，逼近自动压缩线`;
                const lvls = qc.checks.map((c) => c.level);
                qc.overallStatus = lvls.includes('alert') ? 'alert' : lvls.includes('warn') ? 'warn' : 'ok';
                qc.overallLabel =
                  qc.overallStatus === 'ok'
                    ? '高质量 · 省流健康'
                    : qc.overallStatus === 'warn'
                    ? '质量稳定 · 有省流优化空间'
                    : '检测到高耗或返工风险';
              }
              return qc;
            })()
          : null,
        compactionAdvisor,
        realFindings: tx.realFindings,
      }
    : null;

  const stepCount =
    native.stepCount > 0
      ? native.stepCount
      : latestStep
      ? latestStep.stepIndex + 1
      : 0;

  const lastModifiedLabel =
    native.lastModifiedLabel ||
    latestStep?.timeLabel ||
    new Date(chosen.mtimeMs).toLocaleTimeString('zh-CN', { hour12: false });

  return {
    found: true,
    isRunning,
    nativeStatus: native.status || (isRunning ? 'RUNNING' : 'IDLE'),
    activeToolName,
    conversationId: chosen.conversationId,
    conversationTitle,
    stepCount,
    currentTurnSteps: native.currentTurnSteps,
    lastUserInputLabel: native.lastUserInputLabel || '',
    lastModifiedLabel,
    workspacePath: native.workspacePath || '',
    currentModel,
    currentModelDisplay: formatModelName(currentModel),
    modelsUsed,
    modelsBreakdown,
    modelSwitchCount: tx?.modelSwitchCount || 0,
    childSubagents: native.childSubagents,
    skillTelemetry,
    currentTurn,
    conversationTotals,
    wasteBlocked,
    transcript: formattedTranscript,
    dbTelemetry,
    live: {
      hasData,
      warmthState,
      warmthPct,
      idleSec,
      remainSec,
      effectiveTtlSec,
      totalContextTokens,
      totalContextLabel: formatTokensExact(totalContextTokens),
      willBlockNextSend,
      compactWarnTokens: guard.compactWarnTokens || 180000,
      recommendedCompactCmd,
    },
    guard,
    dart: dartPayload,
    workflow: getWorkflowSnapshot(chosen.conversationId, guard),
    advisor: getAdvisorSnapshot(chosen.conversationId, guard),
    autoIterate: readAutoIterateStatus(
      chosen.conversationId,
      native.workspacePath || '',
      native.childSubagents,
      currentModel || '',
    ),
    checkedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
  };
}

const server = new McpServer({
  name: 'model-roles-panel',
  version: '2.11.0',
});

server.registerResource(
  'model-roles-panel-app',
  APP_URI,
  {
    description: 'Antigravity 强化命中 · 100% 真实单对话实时遥测与缓存控制面板',
    mimeType: 'text/html;profile=mcp-app',
    _meta: {
      ui: { prefersBorder: false },
    },
  },
  async () => ({
    contents: [
      {
        uri: APP_URI,
        mimeType: 'text/html;profile=mcp-app',
        text: fs.readFileSync(APP_HTML_PATH, 'utf8'),
      },
    ],
  }),
);

server.registerTool(
  'open_model_roles_panel',
  {
    title: '强化命中',
    description: '打开「强化命中」侧边面板：100% 真实单对话实时动态跟随（真实 Token 账单、真实步级流水、真实 SQLite 拦截字节与缓存控制）。',
    inputSchema: {
      conversationId: z.string().optional().describe('可选，指定会话 ID；默认留空自动实时跟随当前打开的对话'),
      prevConversationId: z.string().optional(),
    },
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: '强化命中' },
          { type: 'global', title: '强化命中' },
        ],
      },
    },
  },
  async (args = {}, extra = {}) => {
    const hostMetaId = extractHostMetaConvId(extra);
    const data = await collectLiveConversationSnapshot({
      requestedConversationId: args?.conversationId || '',
      prevConversationId: args?.prevConversationId || '',
      hostMetaConvId: hostMetaId,
    });
    const ls = data.transcript?.latestStep;
    const hitText = ls ? `${ls.hitRatePct}% (缓存读 ${ls.cachedLabel} / 新增 ${ls.inputLabel})` : '暂无调用';
    const ct = data.currentTurn;
    const tot = data.conversationTotals;
    const tokText = `本次对话已用 ${formatTokensExact(ct?.totalAllTokens || 0)} (有效 ${formatTokensExact(ct?.effectiveTotalTokens || 0)}) | 当前对话总耗费 ${formatTokensExact(tot?.grandTotalAllTokens || 0)} (有效使用 ${formatTokensExact(tot?.grandEffectiveTotalTokens || 0)} · 有效率 ${tot?.grandEffectiveRatePct || 0}%)`;
    const dbText = data.dbTelemetry
      ? `本对话截流 ${data.dbTelemetry.totalConvInterceptions} 次 (${data.dbTelemetry.totalConvSavedLabel})`
      : '';
    const summary = data.found
      ? `[强化命中 · 纯真实实时遥测] 当前对话: ${data.conversationTitle} (#${data.conversationId.slice(0, 8)}) | 状态: ${data.isRunning ? '运行中' : '空闲'} (第 ${data.stepCount} 步) | ${tokText} | 当前模型: ${data.currentModelDisplay} (调用 ${data.transcript?.llmCalls || 0} 次) | 最新步命中: ${hitText} | ${dbText}`
      : '暂未检测到活跃对话';
    return {
      content: [{ type: 'text', text: summary }],
      structuredContent: data,
    };
  },
);

server.registerTool(
  'get_model_roles',
  {
    title: 'Get live conversation telemetry',
    description: 'Fetch 100% real live telemetry for the currently active conversation (app-only).',
    inputSchema: {
      conversationId: z.string().optional(),
      prevConversationId: z.string().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async (args = {}, extra = {}) => {
    const hostMetaId = extractHostMetaConvId(extra);
    const data = await collectLiveConversationSnapshot({
      requestedConversationId: args?.conversationId || '',
      prevConversationId: args?.prevConversationId || '',
      hostMetaConvId: hostMetaId,
    });
    return {
      content: [{ type: 'text', text: JSON.stringify({ ok: true }) }],
      structuredContent: data,
    };
  },
);

server.registerTool(
  'update_cache_guard_config',
  {
    title: 'Update cache guard and agy-dart linkage settings',
    description: 'Update live cache and read-throttling config in config.json and context.db (app-only).',
    inputSchema: {
      conversationId: z.string().optional(),
      prevConversationId: z.string().optional(),
      enabled: z.boolean().optional(),
      minTokens: z.number().optional(),
      ttlSec: z.number().optional(),
      blockModelSwitch: z.boolean().optional(),
      autoCopyCompactOnBlock: z.boolean().optional(),
      compactWarnTokens: z.number().optional(),
      autoLosslessCompactEnabled: z.boolean().optional(),
      inlineCompactRemindEnabled: z.boolean().optional(),
      smartReadCapEnabled: z.boolean().optional(),
      blockJunkFileReads: z.boolean().optional(),
      stablePrefixOnly: z.boolean().optional(),
      ttlKeepalive: z.boolean().optional(),
      ttlKeepaliveMaxCount: z.number().optional(),
      ttlKeepaliveIntervalSec: z.number().optional(),
      ttlKeepaliveMinTokens: z.number().optional(),
      ttlDesktopNotify: z.boolean().optional(),
      readDedup: z.boolean().optional(),
      readDedupMinBytes: z.number().optional(),
      diffRead: z.boolean().optional(),
      readGuardHeadOverwrite: z.boolean().optional(),
      readGuardMode: z.enum(['soft', 'strict', 'off']).optional(),
      maxOutputBytes: z.number().optional(),
      shellDumpMaxBytes: z.number().optional(),
      cliFilter: z.boolean().optional(),
      applyOptimalPreset: z.boolean().optional(),
      applyExtreme99Preset: z.boolean().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async (args = {}, extra = {}) => {
    const hostMetaId = extractHostMetaConvId(extra);
    let nextDart;
    if (args.applyExtreme99Preset) {
      saveGuardConfig({
        smartReadCapEnabled: true,
        smartReadCapLines: 260,
        blockJunkFileReads: true,
        compactWarnTokens: 180000,
        autoLosslessCompactEnabled: true,
        inlineCompactRemindEnabled: true,
        ttlSec: 300,
      });
      nextDart = updateAgyDartConfig({ applyExtreme99Preset: true });
    } else if (args.applyOptimalPreset) {
      saveGuardConfig({
        smartReadCapEnabled: true,
        smartReadCapLines: 300,
        blockJunkFileReads: true,
        compactWarnTokens: 250000,
        ttlSec: 300,
      });
      nextDart = updateAgyDartConfig({ applyOptimalPreset: true });
    } else {
      saveGuardConfig({
        enabled: args.enabled,
        minTokens: args.minTokens,
        ttlSec: args.ttlSec,
        blockModelSwitch: args.blockModelSwitch,
        autoCopyCompactOnBlock: args.autoCopyCompactOnBlock,
        compactWarnTokens: args.compactWarnTokens,
        autoLosslessCompactEnabled: args.autoLosslessCompactEnabled,
        inlineCompactRemindEnabled: args.inlineCompactRemindEnabled,
        smartReadCapEnabled: args.smartReadCapEnabled,
        blockJunkFileReads: args.blockJunkFileReads,
      });
      nextDart = updateAgyDartConfig({
        stablePrefixOnly: args.stablePrefixOnly,
        ttlKeepalive: args.ttlKeepalive,
        ttlKeepaliveMaxCount: args.ttlKeepaliveMaxCount,
        ttlKeepaliveIntervalSec: args.ttlKeepaliveIntervalSec,
        ttlKeepaliveMinTokens: args.ttlKeepaliveMinTokens,
        ttlDesktopNotify: args.ttlDesktopNotify,
        readDedup: args.readDedup,
        readDedupMinBytes: args.readDedupMinBytes,
        diffRead: args.diffRead,
        readGuardHeadOverwrite: args.readGuardHeadOverwrite,
        readGuardMode: args.readGuardMode,
        maxOutputBytes: args.maxOutputBytes,
        shellDumpMaxBytes: args.shellDumpMaxBytes,
        cliFilter: args.cliFilter,
      });
    }
    await syncAgyDartSqliteMeta(nextDart);
    const data = await collectLiveConversationSnapshot({
      requestedConversationId: args?.conversationId || '',
      prevConversationId: args?.prevConversationId || '',
      hostMetaConvId: hostMetaId,
    });
    return {
      content: [{ type: 'text', text: JSON.stringify({ ok: true }) }],
      structuredContent: data,
    };
  },
);

server.registerTool(
  'grant_one_time_bypass',
  {
    title: 'Grant one-time cold-cache send bypass',
    description: 'Allow the next send on a cold conversation without blocking (app-only).',
    inputSchema: {
      conversationId: z.string().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async (args = {}) => {
    const info = grantOneTimeBypass(args?.conversationId || '');
    return {
      content: [{ type: 'text', text: JSON.stringify({ ok: true, ...info }) }],
      structuredContent: { ok: true, expiresAt: info.expiresAt },
    };
  },
);

server.registerTool(
  'copy_compact_command',
  {
    title: 'Copy lossless /compact command to system clipboard',
    description: 'Copy a live lossless anchor-preserving /compact command to the host clipboard (app-only).',
    inputSchema: {
      text: z.string().optional(),
      rawText: z.boolean().optional(),
      conversationId: z.string().optional(),
      prevConversationId: z.string().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async (args = {}, extra = {}) => {
    const raw = typeof args?.text === 'string' && args.text.trim() ? args.text.trim() : '';
    let cmd = '';
    if (raw) {
      cmd = args?.rawText || raw.startsWith('/compact') ? raw : buildCompactCommand(raw);
    } else {
      const hostMetaId = extractHostMetaConvId(extra);
      const snap = await collectLiveConversationSnapshot({
        requestedConversationId: args?.conversationId || '',
        prevConversationId: args?.prevConversationId || '',
        hostMetaConvId: hostMetaId,
      });
      cmd = snap?.transcript?.compactionAdvisor?.losslessCompactCmd || snap?.live?.recommendedCompactCmd || '/compact 继续';
    }
    const copied = copyTextToClipboard(cmd);
    return {
      content: [{ type: 'text', text: JSON.stringify({ ok: copied, copied, text: cmd }) }],
      structuredContent: { ok: copied, copied, text: cmd },
    };
  },
);

server.registerTool(
  'manage_token_slimmer',
  {
    title: 'Manage real disk skills archive and workspace ignore files',
    description: 'Archive/restore migrated skills directories or write .antigravityignore on disk (app-only).',
    inputSchema: {
      action: z.enum(['slim_skills', 'restore_skills', 'deploy_ignores', 'full_boost']),
      conversationId: z.string().optional(),
      prevConversationId: z.string().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async (args = {}, extra = {}) => {
    const hostMetaId = extractHostMetaConvId(extra);
    let actionMessage = '';
    if (args.action === 'full_boost') {
      saveGuardConfig({
        smartReadCapEnabled: true,
        smartReadCapLines: 260,
        blockJunkFileReads: true,
        compactWarnTokens: 180000,
        autoLosslessCompactEnabled: true,
        inlineCompactRemindEnabled: true,
        ttlSec: 300,
      });
      const nextDart = updateAgyDartConfig({ applyExtreme99Preset: true });
      await syncAgyDartSqliteMeta(nextDart);
      const rSkills = slimIdleSkills();
      const rIgnores = deployWorkspaceIgnores();
      actionMessage = `已写入磁盘配置：活跃技能 ${rSkills.activeCount} 个 / 归档目录 ${rSkills.archivedCount} 个 · 已部署 .antigravityignore ${rIgnores.protectedCount} 个目录。`;
    } else if (args.action === 'slim_skills') {
      const r = slimIdleSkills();
      actionMessage = `已移动 ${r.moved} 个目录至归档夹（当前活跃 ${r.activeCount} 个 / 归档 ${r.archivedCount} 个）。`;
    } else if (args.action === 'restore_skills') {
      const r = restoreArchivedSkills();
      actionMessage = `已恢复 ${r.restored} 个目录（当前活跃 ${r.activeCount} 个 / 归档 ${r.archivedCount} 个）。`;
    } else if (args.action === 'deploy_ignores') {
      const r = deployWorkspaceIgnores();
      actionMessage = `已新建 ${r.created} 个 .antigravityignore 文件（共 ${r.protectedCount} 个工程目录）。`;
    }
    const data = await collectLiveConversationSnapshot({
      requestedConversationId: args?.conversationId || '',
      prevConversationId: args?.prevConversationId || '',
      hostMetaConvId: hostMetaId,
    });
    return {
      content: [{ type: 'text', text: JSON.stringify({ ok: true, actionMessage }) }],
      structuredContent: { ...data, actionMessage },
    };
  },
);

async function resolveQuickTargetConvId(args = {}, hostMetaId = '') {
  const direct = String(args?.conversationId || '').trim();
  if (direct) return direct;
  if (hostMetaId) return hostMetaId;
  try {
    const viewed = await pollActiveViewedConversation(args?.prevConversationId || '');
    if (viewed?.conversationId) return viewed.conversationId;
  } catch {}
  const hook = readLatestHookState();
  if (hook?.conversationId) return hook.conversationId;
  return 'default';
}

server.registerTool(
  'toggle_conversation_workflow',
  {
    title: '切换当前对话七步工程规范开关',
    description: 'Enable or disable the 7-step engineering discipline for the current conversation (app-only).',
    inputSchema: {
      conversationId: z.string().optional(),
      prevConversationId: z.string().optional(),
      enabled: z.boolean(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async (args = {}, extra = {}) => {
    const hostMetaId = extractHostMetaConvId(extra);
    const targetCid = await resolveQuickTargetConvId(args, hostMetaId);
    const enabled = Boolean(args?.enabled);
    setConversationWorkflowState(targetCid, {
      enabled,
      ...(enabled ? { stage: 'plan_gate', planPresented: false, deliveryCompleted: false } : {}),
    });
    const data = await collectLiveConversationSnapshot({
      requestedConversationId: targetCid,
      prevConversationId: args?.prevConversationId || targetCid,
      hostMetaConvId: hostMetaId,
    });
    const workflow = getWorkflowSnapshot(targetCid, data.guard);
    const actionMessage = enabled
      ? '本对话已开启七步工程规范（进入阶段 1–3 规划锁，先理解提问给方案再写码）'
      : '本对话已关闭七步工程规范';
    return {
      content: [{ type: 'text', text: JSON.stringify({ ok: true, conversationId: targetCid, enabled }) }],
      structuredContent: { ...data, workflow, actionMessage },
    };
  },
);

server.registerTool(
  'set_conversation_workflow_stage',
  {
    title: '切换七步规范阶段（1-3 规划锁 / 4-7 执行交付）',
    description: 'Switch the 7-step engineering workflow stage for a conversation (app-only).',
    inputSchema: {
      conversationId: z.string().optional(),
      prevConversationId: z.string().optional(),
      stage: z.enum(['plan_gate', 'execute']),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async (args = {}, extra = {}) => {
    const hostMetaId = extractHostMetaConvId(extra);
    const targetCid = await resolveQuickTargetConvId(args, hostMetaId);
    const stage = args?.stage === 'execute' ? 'execute' : 'plan_gate';
    setConversationWorkflowState(targetCid, {
      enabled: true,
      stage,
      ...(stage === 'plan_gate' ? { planPresented: false, deliveryCompleted: false } : {}),
    });
    const data = await collectLiveConversationSnapshot({
      requestedConversationId: targetCid,
      prevConversationId: args?.prevConversationId || targetCid,
      hostMetaConvId: hostMetaId,
    });
    const workflow = getWorkflowSnapshot(targetCid, data.guard);
    const actionMessage =
      stage === 'plan_gate'
        ? '已切换至阶段 1–3 规划锁（禁写盘）'
        : '已解锁至阶段 4–7 执行、安全与交付';
    return {
      content: [{ type: 'text', text: JSON.stringify({ ok: true, conversationId: targetCid, stage }) }],
      structuredContent: { ...data, workflow, actionMessage },
    };
  },
);

server.registerTool(
  'toggle_default_workflow',
  {
    title: '切换新对话默认七步规范',
    description: 'Toggle whether new conversations enable the 7-step workflow by default (app-only).',
    inputSchema: {
      conversationId: z.string().optional(),
      prevConversationId: z.string().optional(),
      enabled: z.boolean(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async (args = {}, extra = {}) => {
    const hostMetaId = extractHostMetaConvId(extra);
    const enabled = Boolean(args?.enabled);
    setDefaultWorkflowEnabled(enabled);
    const data = await collectLiveConversationSnapshot({
      requestedConversationId: args?.conversationId || '',
      prevConversationId: args?.prevConversationId || '',
      hostMetaConvId: hostMetaId,
    });
    const actionMessage = enabled ? '新建对话将默认开启七步工程规范' : '新建对话默认关闭（按按钮按需开启）';
    return {
      content: [{ type: 'text', text: JSON.stringify({ ok: true, defaultWorkflowEnabled: enabled }) }],
      structuredContent: { ...data, actionMessage },
    };
  },
);

server.registerTool(
  'toggle_advisor_mode',
  {
    title: '切换当前对话独立顾问模式',
    description: 'Enable or disable the 6-rule Independent Advisor mode for a conversation (app-only).',
    inputSchema: {
      conversationId: z.string().optional(),
      prevConversationId: z.string().optional(),
      enabled: z.boolean(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async (args = {}, extra = {}) => {
    const hostMetaId = extractHostMetaConvId(extra);
    const targetCid = await resolveQuickTargetConvId(args, hostMetaId);
    const enabled = Boolean(args?.enabled);
    setConversationAdvisorState(targetCid, enabled);
    const data = await collectLiveConversationSnapshot({
      requestedConversationId: targetCid,
      prevConversationId: args?.prevConversationId || targetCid,
      hostMetaConvId: hostMetaId,
    });
    const advisor = getAdvisorSnapshot(targetCid, data.guard);
    const actionMessage = enabled
      ? '本对话已开启「独立顾问模式」（直指漏洞与风险，不迎合讨好）'
      : '本对话已关闭「独立顾问模式」';
    return {
      content: [{ type: 'text', text: JSON.stringify({ ok: true, conversationId: targetCid, enabled }) }],
      structuredContent: { ...data, advisor, actionMessage },
    };
  },
);

server.registerTool(
  'toggle_default_advisor',
  {
    title: '切换新对话默认独立顾问模式',
    description: 'Toggle whether new conversations enable Independent Advisor mode by default (app-only).',
    inputSchema: {
      conversationId: z.string().optional(),
      prevConversationId: z.string().optional(),
      enabled: z.boolean(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async (args = {}, extra = {}) => {
    const hostMetaId = extractHostMetaConvId(extra);
    const enabled = Boolean(args?.enabled);
    setDefaultAdvisorEnabled(enabled);
    const data = await collectLiveConversationSnapshot({
      requestedConversationId: args?.conversationId || '',
      prevConversationId: args?.prevConversationId || '',
      hostMetaConvId: hostMetaId,
    });
    const actionMessage = enabled ? '新建对话将默认开启「独立顾问模式」' : '新建对话默认关闭（按需开启）';
    return {
      content: [{ type: 'text', text: JSON.stringify({ ok: true, defaultAdvisorEnabled: enabled }) }],
      structuredContent: { ...data, actionMessage },
    };
  },
);

server.registerTool(
  'toggle_auto_iterate',
  {
    title: '开启或关闭当前对话的自主迭代',
    description: 'Enable, start, or stop/close autonomous iteration for a conversation (app-only).',
    inputSchema: {
      conversationId: z.string().optional(),
      prevConversationId: z.string().optional(),
      enabled: z.boolean(),
      runningIntent: z.boolean().optional(),
      rounds: z.number().int().min(1).max(10).optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async (args = {}, extra = {}) => {
    const hostMetaId = extractHostMetaConvId(extra);
    const targetCid = await resolveQuickTargetConvId(args, hostMetaId);
    const wsPath = targetCid && targetCid !== 'default' ? readConversationNativeSummary(targetCid).workspacePath || '' : '';
    const enabled = Boolean(args?.enabled);
    const patch = {
      enabled,
      stopRequested: !enabled,
      ...(args?.runningIntent !== undefined ? { runningIntent: Boolean(args.runningIntent) } : {}),
      ...(args?.rounds !== undefined ? { rounds: Number(args.rounds) } : {}),
    };
    setAutoIterateState(targetCid, patch, wsPath);

    const data = await collectLiveConversationSnapshot({
      requestedConversationId: targetCid,
      prevConversationId: args?.prevConversationId || targetCid,
      hostMetaConvId: hostMetaId,
    });
    const autoIterate = readAutoIterateStatus(
      targetCid,
      data.workspacePath || wsPath,
      data.childSubagents,
      data.currentModel || '',
    );
    const actionMessage = enabled
      ? patch.runningIntent
        ? `已开启并启动本对话自主迭代（${autoIterate.rounds} 轮）`
        : '本对话自主迭代已开启'
      : '已关闭并停止本对话自主迭代（已阻断后续派生子代理）';
    return {
      content: [{ type: 'text', text: JSON.stringify({ ok: true, conversationId: targetCid, enabled }) }],
      structuredContent: { ...data, autoIterate, actionMessage },
    };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
