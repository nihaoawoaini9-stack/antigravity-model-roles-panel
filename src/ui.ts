import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

interface LossBucket {
  key: 'coldTtl' | 'replicaJitter' | 'steadyDelta' | 'modelSwitch' | 'startupCompact';
  label: string;
  controllable: boolean;
  turns: number;
  uncachedTokens: number;
  ppLost: number;
  sharePct: number;
}

interface ModelUsageItem {
  model: string;
  modelDisplay: string;
  calls: number;
  cachedTokens: number;
  cachedLabel: string;
  uncachedInputTokens: number;
  uncachedLabel: string;
  outputTokens: number;
  outputLabel: string;
  lastStepIndex: number;
}

interface ModelExactBreakdownItem {
  model: string;
  modelDisplay: string;
  isCurrent: boolean;
  mainSteps: number;
  subagentSteps: number;
  totalSteps: number;
  cacheReadTokens: number;
  uncachedInputTokens: number;
  outputTokens: number;
  totalAllTokens: number;
  netNewTokens: number;
  wastedTotalTokens?: number;
  effectiveTotalTokens?: number;
  effectiveRatePct?: number;
  turnSteps: number;
  turnTotalAllTokens: number;
  turnNetNewTokens: number;
  hitRatePct: number;
  sharePct: number;
}

interface WasteBlockedTelemetry {
  totalBlockedInvalidTokens: number;
  totalBlockedEvents: number;
  eventBlockedCount: number;
  eventBlockedTokens: number;
  eventBlockedLabel: string;
  ghostBlockedCount: number;
  ghostBlockedTokens: number;
  ghostBlockedLabel: string;
  hookBlockedCount: number;
  hookJunkBlockedCount: number;
  hookBlockedTokens: number;
  hookBlockedLabel: string;
  refillBlockedCount: number;
  refillBlockedTokens: number;
  cacheSavedRefillTokens: number;
  totalAllSavedTokens: number;
  fluffTelemetry: {
    totalMatches: number;
    turnMatches: number;
    estFluffTokens: number;
    zeroFluffRuleActive: boolean;
  };
  recentBlocks: Array<{
    time: string;
    kind: string;
    target: string;
    savedTokens: number;
    savedBytesLabel?: string;
  }>;
  activeDefenses: Array<{
    key: string;
    label: string;
    active: boolean;
    detail: string;
  }>;
  activeDefensesCount: number;
  totalDefensesCount: number;
}

interface ChildSubagentSummary {
  totalCount: number;
  runningCount: number;
  officialCount: number;
  customCount: number;
  byAgent: Array<{
    agentName: string;
    count: number;
    steps: number;
    running: number;
  }>;
  recent: Array<{
    id: string;
    agentName: string;
    stepCount: number;
    isRunning: boolean;
    timeLabel: string;
  }>;
}

interface LatestStepInfo {
  stepIndex: number;
  tsMs: number;
  timeLabel: string;
  model: string;
  modelDisplay: string;
  tools: string[];
  inputTokens: number;
  inputLabel: string;
  cacheReadTokens: number;
  cachedLabel: string;
  outputTokens: number;
  outputLabel: string;
  totalPromptTokens: number;
  totalLabel: string;
  hitRatePct: number;
  prevHitRatePct: number | null;
  deltaVsPrevPct: number | null;
  isColdWakeup: boolean;
}

interface StepStreamRow {
  stepIndex: number;
  timeLabel: string;
  model: string;
  modelDisplay: string;
  tools: string[];
  skillsTouched?: string[];
  cacheReadTokens: number;
  cachedLabel: string;
  inputTokens: number;
  inputLabel: string;
  outputTokens: number;
  outputLabel: string;
  totalPromptTokens: number;
  hitRatePct: number;
  cat: string;
}

interface InvokedSkillItem {
  skillName: string;
  sourceType: string;
  sourceLabel: string;
  description: string;
  callCount: number;
  mainCount: number;
  subagentCount: number;
  barWidthPct: number;
  shareOfTotalPct: number;
  filesRead: string[];
  actors: string[];
  actionKinds: string[];
  firstStep: number;
  lastStep: number;
  lastTimeLabel: string;
  lastModel: string;
  lastModelDisplay: string;
  isCurrentlyActive: boolean;
}

interface SkillTimelineEvent {
  stepIndex: number;
  timeLabel: string;
  model: string;
  modelDisplay: string;
  actor: string;
  isSubagent: boolean;
  toolName: string;
  skillName: string;
  relFile: string;
  actionKind: 'main' | 'ref' | 'script' | 'slash' | string;
  rangeLabel: string;
  sourceType: string;
  sourceLabel: string;
}

interface SkillTelemetry {
  uniqueCount: number;
  totalCalls: number;
  mainCalls: number;
  subagentCalls: number;
  activeSkillName: string;
  skills: InvokedSkillItem[];
  timeline: SkillTimelineEvent[];
}

interface CurrentTurnTelemetry {
  turnIndex: number;
  startStepIndex: number;
  startTimeLabel: string;
  promptPreview: string;
  steps: number;
  subagentCount: number;
  subagentSteps: number;
  mainTotalAllTokens: number;
  subagentTotalAllTokens: number;
  cacheReadTokens: number;
  uncachedInputTokens: number;
  outputTokens: number;
  totalAllTokens: number;
  netNewTokens: number;
  effectiveTotalTokens?: number;
  effectiveNetNewTokens?: number;
  wastedTotalTokens?: number;
  effectiveRatePct?: number;
  checkpointTokens: number;
}

interface ConversationTotalsTelemetry {
  mainSteps: number;
  mainCachedTokens: number;
  mainUncachedInputTokens: number;
  mainOutputTokens: number;
  mainTotalAllTokens: number;
  mainNetNewTokens: number;
  keepaliveSpentTokens: number;
  refillWasteTokens?: number;
  reworkWasteTokens?: number;
  fluffWasteTokens?: number;
  checkpointSpentTokens: number;
  checkpointCount: number;
  subagentCount: number;
  subagentSteps: number;
  subagentCachedTokens: number;
  subagentUncachedInputTokens: number;
  subagentOutputTokens: number;
  subagentTotalAllTokens: number;
  subagentNetNewTokens: number;
  grandSteps: number;
  grandCachedTokens: number;
  grandUncachedInputTokens: number;
  grandOutputTokens: number;
  grandTotalAllTokens: number;
  grandNetNewTokens: number;
  grandEffectiveTotalTokens?: number;
  grandEffectiveNetNewTokens?: number;
  grandWastedTotalTokens?: number;
  grandWastedNetNewTokens?: number;
  grandEffectiveRatePct?: number;
  grandEffectiveNetRatePct?: number;
}

interface TranscriptTelemetry {
  userTurns: number;
  llmCalls: number;
  keepalivePings: number;
  keepaliveFailedPings: number;
  lastRealTool: string;
  rawCachedTokens: number;
  rawCachedLabel: string;
  rawUncachedInputTokens: number;
  rawUncachedLabel: string;
  rawOutputTokens: number;
  rawOutputLabel: string;
  rawTotalPromptTokens: number;
  rawTotalPromptLabel: string;
  overallHitRatePct: number;
  warmSteadyHitRatePct: number;
  warmSteadyCalls: number;
  recent10AvgHitRatePct: number;
  ge95RatioPct: number;
  ge98RatioPct: number;
  ge99RatioPct: number;
  coldDrops: number;
  replicaDrops: number;
  medianSteadyDeltaTokens: number;
  totalLossPp: number;
  lossBreakdown: LossBucket[];
  latestStep: LatestStepInfo | null;
  recentBars: Array<{
    stepIndex: number;
    timeLabel: string;
    ratePct: number;
    cacheReadTokens: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    model: string;
    modelDisplay: string;
    tools: string[];
    coldDrop: boolean;
    replicaDrop: boolean;
    modelSwitch: boolean;
  }>;
  recentSteps: StepStreamRow[];
  recentTurns?: Array<{
    turnIndex: number;
    startTimeLabel: string;
    promptPreview: string;
    steps: number;
    totalAllTokens: number;
    netNewTokens: number;
    effectiveTotalTokens: number;
    wastedTotalTokens: number;
    effectiveRatePct: number;
    isCurrent?: boolean;
  }>;
  qualityCheck?: {
    overallStatus: 'ok' | 'warn' | 'alert';
    overallLabel: string;
    toolErrorCount: number;
    turnToolErrorCount: number;
    duplicateReadCount: number;
    turnDuplicateReadCount: number;
    turnAvgNetNewTokens: number;
    medianSteadyDeltaTokens: number;
    curContextTokens: number;
    checks: Array<{
      key: string;
      label: string;
      level: 'ok' | 'warn' | 'alert';
      value: string;
      hint: string;
    }>;
    topToolsByTokens: Array<{
      tool: string;
      calls: number;
      uncachedTokens: number;
      avgPerCall: number;
      sharePct: number;
    }>;
    recommendation: string;
  } | null;
  compactionAdvisor?: {
    checkpointCount: number;
    measuredCount: number;
    totalCheckpointBurnTokens: number;
    stepsSinceLastCheckpoint: number;
    currentContextTokens: number;
    avgShrinkRatioPct: number;
    hasMeasuredHistory: boolean;
    lastCheckpoint: {
      stepIndex: number;
      timeLabel: string;
      beforeTokens: number;
      checkpointBurnTokens: number;
      afterTokens: number;
      savedContextTokens: number;
      shrinkRatioPct: number;
    } | null;
    projectedAfterTokens: number;
    projectedSavePerStepTokens: number;
    projectedSave10StepsTokens: number;
    sweetSpotTokens: number;
    dangerTokens: number;
    autoCompactLine: number;
    pressurePct: number;
    sweetSpotMarkPct: number;
    urgency: 'idle' | 'ready' | 'recommended' | 'urgent';
    urgencyLabel: string;
    anchors: {
      recentGoals: string[];
      keyFiles: string[];
      touchedSkills: string[];
      lastVerifyCmd: string;
      lastTurnErrorHint: string;
    };
    losslessCompactCmd: string;
  } | null;
  realFindings: Array<{
    severity: 'ok' | 'warn' | 'info';
    title: string;
    detail: string;
  }>;
}

interface DbTelemetry {
  eventCount: number;
  eventRawBytes: number;
  eventReturnedBytes: number;
  eventSavedBytes: number;
  eventSavedLabel: string;
  ghostCount: number;
  ghostTotalBytes: number;
  ghostSavedBytes: number;
  ghostSavedLabel: string;
  recentGhosts: Array<{
    fileName: string;
    fileSizeLabel: string;
    savedBytesLabel: string;
    timeLabel: string;
  }>;
  trackedFileReads: number;
  trackedReadBytes: number;
  trackedReadLabel: string;
  hookCappedCount: number;
  hookSavedBytes: number;
  hookSavedLabel: string;
  totalConvInterceptions: number;
  totalConvSavedBytes: number;
  totalConvSavedLabel: string;
  skills: {
    activeCount: number;
    archivedCount: number;
    archivableCount: number;
  };
}

interface WorkflowRuleItem {
  step: number;
  id: string;
  phase: 'plan_gate' | 'execute';
  title: string;
  prompt: string;
}

interface WorkflowSnapshot {
  conversationId: string;
  enabled: boolean;
  explicitToggle: boolean | null;
  stage: 'plan_gate' | 'execute';
  planPresented: boolean;
  deliveryCompleted: boolean;
  defaultEnabled: boolean;
  rules: WorkflowRuleItem[];
}

interface AdvisorRuleItem {
  step: number;
  id: string;
  title: string;
  prompt: string;
}

interface AdvisorSnapshot {
  conversationId: string;
  enabled: boolean;
  explicitToggle: boolean | null;
  defaultEnabled: boolean;
  rules: AdvisorRuleItem[];
}

interface AutoIterateSlot {
  key: string;
  badge: string;
  title: string;
  agentName: string;
  status: 'running' | 'done' | 'idle';
  runCount?: number;
  stepCount: number;
  shortId: string;
  model: string;
  modelDisplay: string;
  measured: boolean;
}

interface SubagentModelRow {
  id: string;
  agentName: string;
  roleTitle: string;
  stepCount: number;
  isRunning: boolean;
  model: string;
  modelDisplay: string;
  totalTokens: number;
  timeLabel: string;
}

interface AutoIterateStatus {
  conversationId: string;
  enabled: boolean;
  runningIntent: boolean;
  stopRequested: boolean;
  rounds: number;
  workspacePath: string;
  hasHistory: boolean;
  completedRounds: number;
  runningIterAgents: string[];
  slots: AutoIterateSlot[];
  allSubagents: SubagentModelRow[];
}

interface LiveSnapshot {
  found: boolean;
  isRunning: boolean;
  nativeStatus: string;
  activeToolName: string;
  conversationId: string;
  conversationTitle: string;
  stepCount: number;
  currentTurnSteps: number;
  lastUserInputLabel: string;
  lastModifiedLabel: string;
  workspacePath: string;
  currentModel: string | null;
  currentModelDisplay: string;
  modelsUsed: ModelUsageItem[];
  modelsBreakdown?: ModelExactBreakdownItem[];
  modelSwitchCount: number;
  childSubagents: ChildSubagentSummary;
  skillTelemetry?: SkillTelemetry;
  currentTurn?: CurrentTurnTelemetry;
  conversationTotals?: ConversationTotalsTelemetry;
  wasteBlocked?: WasteBlockedTelemetry | null;
  transcript: TranscriptTelemetry | null;
  dbTelemetry: DbTelemetry | null;
  workflow?: WorkflowSnapshot;
  advisor?: AdvisorSnapshot;
  autoIterate?: AutoIterateStatus;
  live: {
    hasData: boolean;
    warmthState: 'warm' | 'expiring' | 'cold' | 'idle';
    warmthPct: number;
    idleSec: number;
    remainSec: number;
    effectiveTtlSec: number;
    totalContextTokens: number;
    totalContextLabel: string;
    willBlockNextSend: boolean;
    compactWarnTokens?: number;
    recommendedCompactCmd?: string;
  };
  guard: {
    enabled: boolean;
    minTokens: number;
    ttlSec: number;
    blockModelSwitch: boolean;
    doubleSendWindowSec: number;
    autoCopyCompactOnBlock?: boolean;
    compactWarnTokens?: number;
    autoLosslessCompactEnabled?: boolean;
    defaultWorkflowEnabled?: boolean;
    defaultAdvisorEnabled?: boolean;
    inlineCompactRemindEnabled?: boolean;
    smartReadCapEnabled?: boolean;
    smartReadCapLines?: number;
    blockJunkFileReads?: boolean;
  };
  dart: {
    exists: boolean;
    installed: boolean;
    version: string;
    dbConnected: boolean;
    configConnected: boolean;
    linked: boolean;
    stablePrefixOnly: boolean;
    ttlKeepalive: boolean;
    ttlKeepaliveMaxCount: number;
    ttlKeepaliveIntervalSec?: number;
    ttlKeepaliveMinTokens?: number;
    ttlDesktopNotify?: boolean;
    readDedup: boolean;
    readDedupMinBytes?: number;
    diffRead?: boolean;
    readGuardHeadOverwrite?: boolean;
    readGuardMode?: 'soft' | 'strict' | 'off';
    maxReadBytes?: number;
    maxLineRange?: number;
    maxOutputBytes?: number;
    shellDumpMaxBytes?: number;
    cliFilter: boolean;
    cacheWatch: boolean;
    isExtreme99Active?: boolean;
    effectiveTtlSec: number;
    keepaliveUsed: number;
    coldMissTripped: boolean;
  };
  checkedAt: string;
  actionMessage?: string;
}

const app = new App({ name: '强化命中', version: '2.8.0' }, {});
const rootEl = document.getElementById('root')!;

function getUrlConversationId(): string | null {
  try {
    const id = new URLSearchParams(window.location.search).get('conversationId');
    return id && id.trim() ? id.trim() : null;
  } catch {
    return null;
  }
}

let lastData: LiveSnapshot | null = null;
let lastRenderSig = '';
let snapshotReceivedAtMs = 0;
let baseRemainSec = 0;
let baseIdleSec = 0;
let baseEffectiveTtlSec = 300;
let savingGuard = false;
let keepaliveCooldownUntil = 0;
let autoIterateRounds = 2;
let autoIterateCooldownUntil = 0;
let canSendHostMessage = false;
let autoCompactInFlight = false;
let autoCompactStatusNote = '';

interface AutoCompactLockRecord {
  lastFiredCheckpointCount: number;
  lastFiredStepCount: number;
  firedAtMs: number;
}
const autoCompactMemLocks = new Map<string, AutoCompactLockRecord>();

function readAutoCompactLock(convId: string): AutoCompactLockRecord | null {
  if (!convId) return null;
  const hit = autoCompactMemLocks.get(convId);
  if (hit) return hit;
  try {
    const raw = window.localStorage.getItem(`agy_auto_compact_lock_${convId}`);
    if (!raw) return null;
    const obj = JSON.parse(raw) as AutoCompactLockRecord;
    if (obj && Number.isFinite(obj.firedAtMs)) {
      autoCompactMemLocks.set(convId, obj);
      return obj;
    }
  } catch {
    // sandboxed webview may block localStorage
  }
  return null;
}

function writeAutoCompactLock(convId: string, rec: AutoCompactLockRecord): void {
  if (!convId) return;
  autoCompactMemLocks.set(convId, rec);
  try {
    window.localStorage.setItem(`agy_auto_compact_lock_${convId}`, JSON.stringify(rec));
  } catch {
    // ignore storage errors
  }
}

function cancelAutoCompactCountdown(note = ''): void {
  autoCompactStatusNote = note;
}

async function triggerAutoLosslessCompact(data: LiveSnapshot): Promise<void> {
  const ca = data.transcript?.compactionAdvisor;
  if (!ca || autoCompactInFlight) return;
  autoCompactInFlight = true;
  writeAutoCompactLock(data.conversationId, {
    lastFiredCheckpointCount: ca.checkpointCount,
    lastFiredStepCount: data.stepCount,
    firedAtMs: Date.now(),
  });
  try {
    const res = await app.callServerTool({
      name: 'copy_compact_command',
      arguments: {
        ...(pinnedUrlConvId ? { conversationId: pinnedUrlConvId } : {}),
        prevConversationId: data.conversationId || '',
      },
    });
    const sc = (res?.structuredContent || {}) as { copied?: boolean };
    autoCompactStatusNote = sc.copied
      ? '已自动将本对话无损 /compact 写入剪贴板（0 Token 消耗）→ 在聊天输入框按 Ctrl+V 回车即可触发原生真压缩'
      : '请点击右侧「复制无损 /compact」并在聊天输入框粘贴回车';
    if (sc.copied) {
      setToast('📋 达线已自动备好无损 /compact 到剪贴板（0 Token）→ 输入框按 Ctrl+V 回车执行', 7000);
    }
  } catch (err) {
    console.error('auto copy lossless compact failed:', err);
    autoCompactStatusNote = '自动写入剪贴板失败，请点「复制无损 /compact」';
  } finally {
    autoCompactInFlight = false;
    if (lastData) render(lastData, true);
  }
}

function evaluateAutoLosslessCompact(data: LiveSnapshot | null): void {
  if (!data || !data.found || !data.transcript?.compactionAdvisor) {
    cancelAutoCompactCountdown('');
    return;
  }
  const autoOn = data.guard?.autoLosslessCompactEnabled !== false;
  if (!autoOn) {
    cancelAutoCompactCountdown('');
    return;
  }
  if (savingGuard || autoCompactInFlight) return;

  const ca = data.transcript.compactionAdvisor;
  if (ca.currentContextTokens < ca.sweetSpotTokens) {
    cancelAutoCompactCountdown('');
    return;
  }
  if (data.isRunning || data.nativeStatus === 'CASCADE_RUN_STATUS_RUNNING') {
    cancelAutoCompactCountdown('上下文已达线 · 结束后自动备好无损 /compact 到剪贴板（0 Token）');
    return;
  }
  if (ca.stepsSinceLastCheckpoint < 8) {
    cancelAutoCompactCountdown('刚压缩不久 · 暂无需压缩');
    return;
  }

  const idle = getLiveIdleSec();
  if (idle > 240) {
    cancelAutoCompactCountdown('旧对话已静置超 4 分钟 · 不自动覆盖剪贴板');
    return;
  }
  if (idle < 4) {
    return;
  }

  const now = Date.now();
  const lock = readAutoCompactLock(data.conversationId);
  const clipBlocked =
    lock &&
    (now - lock.firedAtMs < 180000 ||
      (ca.checkpointCount <= lock.lastFiredCheckpointCount &&
        data.stepCount < lock.lastFiredStepCount + 12));
  if (!clipBlocked) {
    // Zero-token auto clipboard preload! Never sends a plain message via sendMessage.
    void triggerAutoLosslessCompact(data);
  }
}
let toastMsg = '';
let toastTimer: number | null = null;
const pinnedUrlConvId: string | null = getUrlConversationId();
let polling = false;
let stateMutationSeq = 0;
let pollTimer: number | null = null;
let tickTimer: number | null = null;

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtInt(n: number): string {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return '0';
  return String(Math.round(v));
}

function fmtBytes(b: number): string {
  const n = Math.max(0, Math.floor(Number(b) || 0));
  if (n >= 1048576) return `${(n / 1048576).toFixed(2)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}

function nowClockStr(): string {
  return new Date().toLocaleTimeString('zh-CN', { hour12: false });
}

function getElapsedSinceSnapshotSec(): number {
  return snapshotReceivedAtMs > 0 ? Math.max(0, Math.floor((Date.now() - snapshotReceivedAtMs) / 1000)) : 0;
}

function getLiveRemainSec(): number {
  if (!lastData?.live?.hasData) return 0;
  return Math.max(0, baseRemainSec - getElapsedSinceSnapshotSec());
}

function getLiveIdleSec(): number {
  if (!lastData?.live?.hasData) return 0;
  return Math.max(0, baseIdleSec + getElapsedSinceSnapshotSec());
}

function formatMmSs(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function formatIdleDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  if (s >= 3600) {
    return `${Math.floor(s / 3600)}h${Math.floor((s % 3600) / 60)}m`;
  }
  if (s >= 60) {
    return `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s`;
  }
  return `${s}s`;
}

function setToast(msg: string, durationMs = 4000): void {
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }
  toastMsg = msg;
  if (msg) {
    toastTimer = window.setTimeout(() => {
      toastMsg = '';
      toastTimer = null;
      if (lastData) render(lastData, true);
    }, durationMs);
  }
}

function renderLoading(msg = '正在连接当前对话实时遥测...'): void {
  lastRenderSig = '';
  rootEl.innerHTML = `
    <div class="shell">
      <div class="empty-card">${esc(msg)}</div>
    </div>
  `;
}

function renderSwitchRow(
  label: string,
  sub: string,
  checked: boolean,
  attrName: string,
  attrKey: string,
): string {
  return `
    <button class="sw-row ${checked ? 'sw-on' : ''}" ${attrName}="${esc(attrKey)}" data-next="${!checked}" type="button" ${savingGuard ? 'disabled' : ''}>
      <div class="sw-text">
        <div class="sw-title">${esc(label)}</div>
        <div class="sw-sub">${esc(sub)}</div>
      </div>
      <span class="sw-track" aria-hidden="true"><span class="sw-thumb"></span></span>
    </button>
  `;
}

function renderActiveConversationBanner(data: LiveSnapshot): string {
  if (!data.found) {
    return `<section class="panel"><div class="empty-card">未检测到活跃对话</div></section>`;
  }
  const tx = data.transcript;
  const ls = tx?.latestStep || null;
  const rem = getLiveRemainSec();
  const idle = getLiveIdleSec();
  const shortId = `#${data.conversationId.slice(0, 8)}`;

  const liveBadge = data.isRunning
    ? `<span id="sess-warmth-chip" class="run-pill"><i class="run-dot"></i>${esc(
        data.activeToolName ? `运行中 · ${data.activeToolName}` : '运行中',
      )}</span>`
    : data.live.hasData && rem > 60
    ? `<span id="sess-warmth-chip" class="state-chip is-warm">🔥 热缓存 ${formatMmSs(rem)}</span>`
    : data.live.hasData && rem > 0
    ? `<span id="sess-warmth-chip" class="state-chip is-warn">⚠ 剩余 ${rem}s</span>`
    : `<span id="sess-warmth-chip" class="state-chip is-idle">🧊 静置 ${formatIdleDuration(idle)}</span>`;

  let rateHtml = '<div class="sess-rate imp-base">--</div><span class="delta-mini delta-flat">无记录</span>';
  if (ls) {
    const rateCls = ls.hitRatePct >= 95 ? 'c-green' : ls.hitRatePct >= 80 ? 'c-blue' : 'c-red';
    let deltaHtml = `<span class="delta-mini delta-flat">第 1 步 (#${ls.stepIndex})</span>`;
    if (ls.deltaVsPrevPct !== null) {
      const sign = ls.deltaVsPrevPct > 0 ? '+' : '';
      const dCls = ls.deltaVsPrevPct > 0 ? 'delta-up' : ls.deltaVsPrevPct < 0 ? 'delta-down' : 'delta-flat';
      deltaHtml = `<span class="delta-mini ${dCls}" title="上一步命中率 ${ls.prevHitRatePct}% → 当前步 #${ls.stepIndex} 命中率 ${ls.hitRatePct}%">较上步 ${sign}${ls.deltaVsPrevPct}%</span>`;
    }
    rateHtml = `
      <div class="sess-rate ${rateCls}">${esc(ls.hitRatePct)}%</div>
      ${deltaHtml}
    `;
  }

  return `
    <section class="panel panel-tight">
      <div class="sess-row sess-active" style="cursor:default">
        <div class="sess-left">
          <div class="sess-top">
            ${liveBadge}
            <span class="sess-title" title="${esc(data.conversationTitle)}">${esc(data.conversationTitle)}</span>
            <span class="cid-badge">${esc(shortId)}</span>
          </div>
          <div class="sess-meta">
            <span>轨迹总步数 <b>${esc(data.stepCount)}</b>${data.currentTurnSteps > 0 ? ` (本轮 +${esc(data.currentTurnSteps)} 步)` : ''}</span>
            · <span>用户提问 <b>${esc(tx?.userTurns || 0)}</b> 轮</span>
            · <span>模型计费步 <b>${esc(tx?.llmCalls || 0)}</b> 次</span>
            ${data.lastUserInputLabel ? ` · <span>最后提问 ${esc(data.lastUserInputLabel)}</span>` : ''}
            ${data.lastModifiedLabel ? ` · <span>最新步 ${esc(data.lastModifiedLabel)}</span>` : ''}
          </div>
        </div>
        <div class="sess-right">
          ${rateHtml}
        </div>
      </div>
    </section>
  `;
}

function renderLivePureTokenCounters(data: LiveSnapshot): string {
  if (!data.found) return '';
  const ct = data.currentTurn || {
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
    checkpointTokens: 0,
  };
  const tot = data.conversationTotals || {
    mainSteps: 0,
    mainCachedTokens: 0,
    mainUncachedInputTokens: 0,
    mainOutputTokens: 0,
    mainTotalAllTokens: 0,
    mainNetNewTokens: 0,
    keepaliveSpentTokens: 0,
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
  };

  const turnBadge = data.isRunning
    ? `<span class="run-pill"><i class="run-dot"></i>实时更新中 · 第 ${esc(ct.steps)} 步</span>`
    : `<span class="step-tag">第 ${esc(ct.turnIndex || 0)} 轮 · ${esc(ct.steps)} 步${
        ct.subagentSteps > 0 ? ` + 子代理 ${esc(ct.subagentSteps)} 步` : ''
      }</span>`;

  const turnMetaParts: string[] = [];
  if (ct.startTimeLabel) turnMetaParts.push(`始于 ${ct.startTimeLabel}`);
  if (ct.steps === 0 && data.isRunning) turnMetaParts.push('等待本轮第 1 步落盘');
  if (ct.checkpointTokens > 0) turnMetaParts.push(`含压缩摘要 ${fmtInt(ct.checkpointTokens)}`);
  if (ct.subagentTotalAllTokens > 0) {
    turnMetaParts.push(`含 ${ct.subagentCount} 个子代理 ${fmtInt(ct.subagentTotalAllTokens)}`);
  }

  const grandMetaParts: string[] = [];
  if (tot.subagentTotalAllTokens > 0) {
    grandMetaParts.push(
      `主对话 ${fmtInt(tot.mainTotalAllTokens)} + ${tot.subagentCount} 个子代理 ${fmtInt(tot.subagentTotalAllTokens)}`,
    );
  } else {
    grandMetaParts.push(`主对话共 ${tot.mainSteps} 计费步 · ${data.transcript?.userTurns || 0} 轮提问`);
  }
  if (tot.checkpointSpentTokens > 0) {
    grandMetaParts.push(`含 ${tot.checkpointCount} 次压缩 ${fmtInt(tot.checkpointSpentTokens)}`);
  }
  if (tot.keepaliveSpentTokens > 0) {
    grandMetaParts.push(`含历史保活 ${fmtInt(tot.keepaliveSpentTokens)}`);
  }

  const turnEffective = ct.effectiveTotalTokens ?? ct.totalAllTokens;
  const turnWasted = ct.wastedTotalTokens || 0;
  const turnEffRate = ct.effectiveRatePct ?? (ct.totalAllTokens > 0 ? 100 : 0);
  const grandEffective = tot.grandEffectiveTotalTokens ?? tot.grandTotalAllTokens;
  const grandEffectiveNet = tot.grandEffectiveNetNewTokens ?? tot.grandNetNewTokens;
  const grandWasted = tot.grandWastedTotalTokens || 0;
  const grandEffRate = tot.grandEffectiveRatePct ?? (tot.grandTotalAllTokens > 0 ? 100 : 0);
  const grandEffNetRate = tot.grandEffectiveNetRatePct ?? (tot.grandNetNewTokens > 0 ? 100 : 0);
  const effRateCls = grandEffRate >= 85 ? 'c-emerald' : grandEffRate >= 70 ? 'c-blue' : 'c-red';

  return `
    <section class="tok-hero-grid">
      <div class="tok-hero-card ${data.isRunning ? 'tok-hero-active' : ''}">
        <div class="card-head">
          <span class="tok-hero-title">⚡ 本次对话</span>
          ${turnBadge}
        </div>
        <div class="tok-hero-val c-emerald">
          <span id="live-turn-total-tokens">${esc(fmtInt(ct.totalAllTokens))}</span>
          <span class="tok-unit">tokens</span>
        </div>
        <div class="tok-mini-grid">
          <div class="tok-mini-cell">
            <span class="tok-mini-k">缓存读</span>
            <span class="tok-mini-v c-emerald">${esc(fmtInt(ct.cacheReadTokens))}</span>
          </div>
          <div class="tok-mini-cell">
            <span class="tok-mini-k">新增输入</span>
            <span class="tok-mini-v">${esc(fmtInt(ct.uncachedInputTokens))}</span>
          </div>
          <div class="tok-mini-cell">
            <span class="tok-mini-k">模型输出</span>
            <span class="tok-mini-v">${esc(fmtInt(ct.outputTokens))}</span>
          </div>
          <div class="tok-mini-cell">
            <span class="tok-mini-k">净新(输入+输出)</span>
            <span class="tok-mini-v c-blue">${esc(fmtInt(ct.netNewTokens))}</span>
          </div>
          <div class="tok-mini-cell">
            <span class="tok-mini-k">✅ 本轮有效使用</span>
            <span class="tok-mini-v c-emerald">${esc(fmtInt(turnEffective))}</span>
          </div>
          <div class="tok-mini-cell">
            <span class="tok-mini-k">本轮无效损耗</span>
            <span class="tok-mini-v ${turnWasted > 0 ? 'c-red' : 'mono-dim'}">${esc(fmtInt(turnWasted))}</span>
          </div>
        </div>
        <div class="tok-hero-foot">
          ${turnMetaParts.length > 0 ? `<span>${esc(turnMetaParts.join(' · '))}</span>` : '<span>实时读取当前轮次 transcript.jsonl</span>'}
          ${ct.promptPreview ? `<span class="tok-prompt" title="${esc(ct.promptPreview)}">本轮：${esc(ct.promptPreview)}</span>` : ''}
        </div>
      </div>

      <div class="tok-hero-card tok-hero-total">
        <div class="card-head">
          <span class="tok-hero-title">📊 当前对话总耗费</span>
          <span class="step-tag">共 ${esc(tot.grandSteps)} 计费步${tot.subagentCount > 0 ? ` · 含 ${esc(tot.subagentCount)} 子代理` : ''}</span>
        </div>
        <div class="tok-hero-val c-blue">
          <span id="live-conv-total-tokens">${esc(fmtInt(tot.grandTotalAllTokens))}</span>
          <span class="tok-unit">tokens</span>
        </div>
        <div class="tok-mini-grid">
          <div class="tok-mini-cell">
            <span class="tok-mini-k">总缓存读</span>
            <span class="tok-mini-v c-emerald">${esc(fmtInt(tot.grandCachedTokens))}</span>
          </div>
          <div class="tok-mini-cell">
            <span class="tok-mini-k">总新增输入</span>
            <span class="tok-mini-v">${esc(fmtInt(tot.grandUncachedInputTokens))}</span>
          </div>
          <div class="tok-mini-cell">
            <span class="tok-mini-k">总输出</span>
            <span class="tok-mini-v">${esc(fmtInt(tot.grandOutputTokens))}</span>
          </div>
          <div class="tok-mini-cell">
            <span class="tok-mini-k">总净新(输入+输出)</span>
            <span class="tok-mini-v c-blue">${esc(fmtInt(tot.grandNetNewTokens))}</span>
          </div>
          <div class="tok-mini-cell">
            <span class="tok-mini-k">✅ 全对话有效</span>
            <span class="tok-mini-v c-emerald">${esc(fmtInt(grandEffective))}</span>
          </div>
          <div class="tok-mini-cell">
            <span class="tok-mini-k">全对话无效损耗</span>
            <span class="tok-mini-v ${grandWasted > 0 ? 'c-red' : 'mono-dim'}">${esc(fmtInt(grandWasted))}</span>
          </div>
        </div>
        <div class="tok-hero-foot">
          <span>${esc(grandMetaParts.join(' · '))}</span>
        </div>
      </div>
    </section>

    <section class="panel panel-tight eff-strip">
      <div class="sec-head">
        <div class="sec-title-group">
          <span class="sec-title">✅ 有效使用 Token</span>
          <span class="state-chip ${grandEffRate >= 85 ? 'is-warm' : grandEffRate >= 70 ? 'is-warn' : 'is-cold'}">全对话有效率 ${esc(grandEffRate)}% · 本轮 ${esc(turnEffRate)}%</span>
        </div>
      </div>
      <div class="eff-grid">
        <div class="eff-cell">
          <span class="imp-lbl">全对话有效使用 Token</span>
          <span class="eff-val ${effRateCls} mono-num">${esc(fmtInt(grandEffective))} <small>tokens</small></span>
        </div>
        <div class="eff-cell">
          <span class="imp-lbl">净新增有效 Token（不含缓存读）</span>
          <span class="eff-val c-blue mono-num">${esc(fmtInt(grandEffectiveNet))} <small>(${esc(grandEffNetRate)}%)</small></span>
        </div>
        <div class="eff-cell">
          <span class="imp-lbl">已扣除无效损耗 Token</span>
          <span class="eff-val ${grandWasted > 0 ? 'c-red' : 'mono-dim'} mono-num">${esc(fmtInt(grandWasted))} <small>tokens</small></span>
        </div>
      </div>
      <div class="eff-breakdown mono-num">
        损耗拆解：缓存断裂重填 <b>${esc(fmtInt(tot.refillWasteTokens || 0))}</b> · 报错返工/重复读 <b>${esc(fmtInt(tot.reworkWasteTokens || 0))}</b> · 历史保活空烧 <b>${esc(fmtInt(tot.keepaliveSpentTokens || 0))}</b> · 客套废话 <b>${esc(fmtInt(tot.fluffWasteTokens || 0))}</b>（总耗费 ${esc(fmtInt(tot.grandTotalAllTokens))} − 损耗 ${esc(fmtInt(grandWasted))} = 有效 ${esc(fmtInt(grandEffective))}）
      </div>
    </section>
  `;
}

function pickTopModels<T>(
  items: T[],
  isCurrentFn: (item: T) => boolean,
  scoreFn: (item: T) => number,
  maxItems = 2,
): T[] {
  if (!Array.isArray(items) || items.length <= maxItems) return items || [];
  const ranked = [...items].sort((a, b) => {
    const ca = isCurrentFn(a) ? 1 : 0;
    const cb = isCurrentFn(b) ? 1 : 0;
    if (cb !== ca) return cb - ca;
    return scoreFn(b) - scoreFn(a);
  });
  return ranked.slice(0, maxItems);
}

function renderSevenStepWorkflowSection(data: LiveSnapshot): string {
  const wf = data.workflow;
  if (!wf) return '';
  const on = Boolean(wf.enabled);
  const isLocked = wf.stage !== 'execute';
  const rules = Array.isArray(wf.rules) ? wf.rules : [];

  // Keep all 1–7 steps unified together in one cohesive list (no split 1–3 vs 4–7 panels)
  const rulesHtml = on
    ? `<div class="wf-list">
        ${rules
          .map(
            (r) => `
              <div class="wf-row wf-unified">
                <span class="wf-num">${esc(r.step)}</span>
                <span class="wf-txt"><b>${esc(r.title)}</b> · ${esc(r.prompt)}</span>
              </div>`,
          )
          .join('')}
      </div>`
    : '';

  const quickActionBtn = on
    ? isLocked
      ? `<button id="wf-quick-stage-btn" class="wf-quick-btn unlock" type="button" ${savingGuard ? 'disabled' : ''}>直接放行写盘</button>`
      : `<button id="wf-quick-stage-btn" class="wf-quick-btn relock" type="button" ${savingGuard ? 'disabled' : ''}>重新锁定规划</button>`
    : '';

  return `
    <section class="panel wf-card ${on ? 'wf-on' : 'wf-off'}">
      <div class="wf-head">
        <div class="wf-title-wrap">
          <span class="sec-title">七步工程规范（1–7）</span>
          <span class="state-chip ${on ? (isLocked ? 'is-warn' : 'is-warm') : 'is-idle'}">
            ${on ? (isLocked ? '等待选方案' : '已放行执行') : '本对话未启用'}
          </span>
        </div>
        <div class="wf-actions">
          ${quickActionBtn}
          <button
            id="wf-main-toggle-btn"
            class="wf-toggle ${on ? 'is-on' : 'is-off'}"
            type="button"
            role="switch"
            aria-checked="${on ? 'true' : 'false'}"
            ${savingGuard ? 'disabled' : ''}
          >
            <span class="wf-track"><span class="wf-thumb"></span></span>
            <span>${on ? '已开启' : '已关闭'}</span>
          </button>
        </div>
      </div>
      ${rulesHtml}
      <div class="wf-foot">
        <label class="wf-default-chk">
          <input id="wf-default-chk" type="checkbox" ${wf.defaultEnabled ? 'checked' : ''} ${savingGuard ? 'disabled' : ''} />
          <span>新对话默认开启</span>
        </label>
        <span class="mono-dim">${on ? '1–7 全套生效 · 本对话独立' : '仅控制本对话'}</span>
      </div>
    </section>
  `;
}

function renderIndependentAdvisorSection(data: LiveSnapshot): string {
  const adv = data.advisor;
  if (!adv) return '';
  const on = Boolean(adv.enabled);
  const rules = Array.isArray(adv.rules) ? adv.rules : [];

  const rulesHtml = on
    ? `<div class="wf-list">
        ${rules
          .map(
            (r) => `
              <div class="wf-row wf-unified">
                <span class="wf-num">${esc(r.step)}</span>
                <span class="wf-txt"><b>${esc(r.title)}</b> · ${esc(r.prompt)}</span>
              </div>`,
          )
          .join('')}
      </div>`
    : '';

  return `
    <section class="panel wf-card ${on ? 'wf-on' : 'wf-off'}">
      <div class="wf-head">
        <div class="wf-title-wrap">
          <span class="sec-title">独立顾问模式（6 条）</span>
          <span class="state-chip ${on ? 'is-warm' : 'is-idle'}">
            ${on ? '不迎合 · 直指风险' : '本对话未启用'}
          </span>
        </div>
        <div class="wf-actions">
          <button
            id="adv-main-toggle-btn"
            class="wf-toggle ${on ? 'is-on' : 'is-off'}"
            type="button"
            role="switch"
            aria-checked="${on ? 'true' : 'false'}"
            ${savingGuard ? 'disabled' : ''}
          >
            <span class="wf-track"><span class="wf-thumb"></span></span>
            <span>${on ? '已开启' : '已关闭'}</span>
          </button>
        </div>
      </div>
      ${rulesHtml}
      <div class="wf-foot">
        <label class="wf-default-chk">
          <input id="adv-default-chk" type="checkbox" ${adv.defaultEnabled ? 'checked' : ''} ${savingGuard ? 'disabled' : ''} />
          <span>新对话默认开启</span>
        </label>
        <span class="mono-dim">${on ? '本对话生效 · 事实/推测/建议分离' : '仅控制本对话'}</span>
      </div>
    </section>
  `;
}

function renderAutoIterateLaunchBar(data: LiveSnapshot): string {
  const onCooldown = Date.now() < autoIterateCooldownUntil;
  const ai = data.autoIterate;
  const enabled = ai ? ai.enabled !== false : true;
  const isActive = Boolean(ai && (ai.runningIntent || (ai.runningIterAgents || []).length > 0));
  const runningList = ai?.runningIterAgents || [];
  const roundsLogged = Number(ai?.completedRounds || 0);
  const slots = Array.isArray(ai?.slots) ? ai.slots : [];

  const statusChip = !enabled
    ? `<span class="state-chip is-idle">已关闭</span>`
    : runningList.length > 0
    ? `<span class="state-chip is-warm">运行中 · ${esc(runningList.join(', '))}</span>`
    : isActive
    ? `<span class="state-chip is-warm">已启动</span>`
    : roundsLogged > 0
    ? `<span class="state-chip is-warm">已迭代 ${esc(roundsLogged)} 轮</span>`
    : `<span class="state-chip is-idle">主→子1→子2→子3→子4→主</span>`;

  const roundsBtns = [1, 2, 3]
    .map(
      (n) =>
        `<button type="button" class="seg-btn ${autoIterateRounds === n ? 'seg-on' : ''}" data-iter-rounds="${n}" ${onCooldown || savingGuard ? 'disabled' : ''}>${n}轮</button>`,
    )
    .join('');

  const slotsHtml =
    enabled && slots.length > 0
      ? `<div class="ai-slot-list">
          ${slots
            .map((sl) => {
              const stCls = sl.status === 'running' ? 'slot-run' : sl.status === 'done' ? 'slot-done' : 'slot-idle';
              const runs = Number(sl.runCount || 0);
              const stLabel =
                sl.status === 'running'
                  ? runs > 1
                    ? `运行中 · ${runs}次/${sl.stepCount}步`
                    : `运行中 · ${sl.stepCount}步`
                  : sl.status === 'done'
                  ? runs > 1
                    ? `${runs}次 · ${sl.stepCount}步`
                    : `${sl.stepCount}步`
                  : '待命';
              return `
                <div class="ai-slot-row ${stCls}">
                  <span class="ai-slot-badge">${esc(sl.badge)}</span>
                  <span class="ai-slot-name">${esc(sl.title)}</span>
                  <span class="ai-slot-state">${esc(stLabel)}</span>
                  <span class="ai-slot-model ${sl.measured ? 'is-real' : ''}" title="${esc(sl.model || sl.modelDisplay)}">${esc(sl.modelDisplay)}</span>
                </div>`;
            })
            .join('')}
        </div>`
      : '';

  return `
    <section class="panel ai-bar ${enabled ? 'ai-on' : 'ai-off'}">
      <div class="ai-head">
        <div class="ai-title-wrap">
          <span class="sec-title">自主迭代</span>
          ${statusChip}
        </div>
        <div class="ai-controls">
          ${
            enabled && isActive
              ? `<button id="ai-stop-now-btn" class="ai-stop-btn" type="button" ${savingGuard ? 'disabled' : ''}>停止迭代</button>`
              : ''
          }
          <button
            id="ai-main-toggle-btn"
            class="wf-toggle ${enabled ? 'is-on' : 'is-off'}"
            type="button"
            role="switch"
            aria-checked="${enabled ? 'true' : 'false'}"
            ${savingGuard ? 'disabled' : ''}
          >
            <span class="wf-track"><span class="wf-thumb"></span></span>
            <span>${enabled ? '已开启' : '已关闭'}</span>
          </button>
        </div>
      </div>
      ${
        enabled
          ? `
      <div class="ai-launch-row">
        <div class="ai-rounds" role="group" aria-label="迭代轮数">${roundsBtns}</div>
        <button
          id="auto-iterate-start-btn"
          class="ai-start-btn"
          type="button"
          ${savingGuard || onCooldown ? 'disabled' : ''}
          title="按主→子1(暴力强化)→子2(创新机制)→子3(系统学分析)→子4(全局重构)→主循环执行"
        >
          ${onCooldown ? '已启动' : canSendHostMessage ? '启动迭代' : '复制启动词'}
        </button>
      </div>
      ${slotsHtml}
      `
          : `<div class="ai-closed-note">本对话自主迭代已关闭，已拦截继续派生子1–子4</div>`
      }
    </section>
  `;
}

function renderPerModelTokenBreakdownSection(data: LiveSnapshot): string {
  const list = data.modelsBreakdown || [];
  if (!data.found || list.length === 0) return '';
  const visibleList = pickTopModels(
    list,
    (m) => Boolean(m.isCurrent),
    (m) => m.totalAllTokens,
    2,
  );
  const hiddenCount = Math.max(0, list.length - visibleList.length);
  const sumAll = list.reduce((a, m) => a + m.totalAllTokens, 0);
  const sumNet = list.reduce((a, m) => a + m.netNewTokens, 0);

  return `
    <section class="panel">
      <div class="sec-head">
        <div class="sec-title-group">
          <span class="sec-title">🤖 主力模型 Token</span>
          <span class="state-chip is-warm">${esc(visibleList.length)} 模型${hiddenCount > 0 ? ` (+${hiddenCount})` : ''}</span>
        </div>
        <span class="mono-dim">合计 ${esc(fmtInt(sumAll))}（净新 ${esc(fmtInt(sumNet))}）</span>
      </div>
      <div class="mb-list">
        ${visibleList
          .map((m) => {
            const stepText =
              m.subagentSteps > 0
                ? `主 ${m.mainSteps} + 子代理 ${m.subagentSteps} = ${m.totalSteps} 步`
                : `${m.totalSteps} 步`;
            const turnTag =
              m.turnTotalAllTokens > 0
                ? `<span class="lp lp-ok">本轮 ${esc(fmtInt(m.turnTotalAllTokens))}</span>`
                : '';
            const hitCls = m.hitRatePct >= 95 ? 'c-green' : m.hitRatePct >= 80 ? 'c-blue' : 'c-red';
            const mEff = m.effectiveTotalTokens ?? m.totalAllTokens;
            const mWaste = m.wastedTotalTokens || 0;
            const mEffRate = m.effectiveRatePct ?? (m.totalAllTokens > 0 ? 100 : 0);
            const mEffCls = mEffRate >= 85 ? 'c-emerald' : mEffRate >= 70 ? 'c-blue' : 'c-red';
            return `
              <div class="mb-card ${m.isCurrent ? 'mb-card-active' : ''}">
                <div class="mb-top">
                  <div class="mb-name-group">
                    <span class="mb-name">${esc(m.modelDisplay)}</span>
                    ${m.isCurrent ? '<span class="live-tag exec-tag">当前</span>' : ''}
                    ${turnTag}
                  </div>
                  <div class="mb-total mono-num">
                    <span class="c-blue">${esc(fmtInt(m.totalAllTokens))}</span>
                    <small>(${esc(m.sharePct)}%)</small>
                  </div>
                </div>
                <div class="sk-meter">
                  <div class="sk-meter-fill ${m.isCurrent ? 'sk-plugin' : 'sk-builtin'}" style="width:${Math.max(3, Math.min(100, m.sharePct))}%"></div>
                </div>
                <div class="mb-stats mono-num">
                  <span>有效 <b class="${mEffCls}">${esc(fmtInt(mEff))}</b> <small>(${esc(mEffRate)}%)</small></span>
                  ${mWaste > 0 ? `<span>损耗 <b class="c-red">${esc(fmtInt(mWaste))}</b></span>` : ''}
                  <span>净新 <b class="c-blue">${esc(fmtInt(m.netNewTokens))}</b></span>
                  <span>缓存读 <b class="c-emerald">${esc(fmtInt(m.cacheReadTokens))}</b></span>
                  <span>新增 <b>${esc(fmtInt(m.uncachedInputTokens))}</b></span>
                  <span>输出 <b>${esc(fmtInt(m.outputTokens))}</b></span>
                  <span>命中 <b class="${hitCls}">${esc(m.hitRatePct)}%</b></span>
                  <span class="mono-dim">${esc(stepText)}</span>
                </div>
              </div>`;
          })
          .join('')}
      </div>
    </section>
  `;
}

function renderRecentTurnsComparisonSection(data: LiveSnapshot): string {
  const turns = data.transcript?.recentTurns || [];
  if (!data.found || turns.length < 2) return '';
  const maxTot = Math.max(1, ...turns.map((t) => t.totalAllTokens));

  return `
    <section class="panel">
      <div class="sec-head">
        <div class="sec-title-group">
          <span class="sec-title">📈 最近 ${esc(turns.length)} 轮消耗对比</span>
        </div>
        <span class="spark-legend"><i class="lg-dot lg-95"></i>有效<i class="lg-dot lg-low"></i>损耗</span>
      </div>
      <div class="stream-table">
        <div class="turn-row stream-head">
          <span>轮次</span>
          <span>提问摘要</span>
          <span>分布</span>
          <span class="num-col">总耗费</span>
          <span class="num-col">有效</span>
          <span class="num-col">有效率</span>
        </div>
        ${turns
          .map((t) => {
            const effW = Math.max(0, Math.round((t.effectiveTotalTokens / maxTot) * 100));
            const wasteW = Math.max(0, Math.round((t.wastedTotalTokens / maxTot) * 100));
            const rCls = t.effectiveRatePct >= 85 ? 'c-emerald' : t.effectiveRatePct >= 70 ? 'c-blue' : 'c-red';
            return `
              <div class="turn-row ${t.isCurrent ? 'turn-row-cur' : ''}" title="第 ${t.turnIndex} 轮 (${t.startTimeLabel || '--'}) · ${t.steps} 步 · ${esc(t.promptPreview || '')}">
                <span class="mono-dim">#${esc(t.turnIndex)}${t.isCurrent ? '·今' : ''}</span>
                <span class="stream-tool">${esc(t.promptPreview || `${t.steps} 步`)}</span>
                <div class="turn-bar"><span class="turn-bar-eff" style="width:${effW}%"></span><span class="turn-bar-waste" style="width:${wasteW}%"></span></div>
                <span class="num-col c-blue">${esc(fmtInt(t.totalAllTokens))}</span>
                <span class="num-col c-emerald">${esc(fmtInt(t.effectiveTotalTokens))}</span>
                <span class="num-col ${rCls}"><b>${esc(t.effectiveRatePct)}%</b></span>
              </div>`;
          })
          .join('')}
      </div>
    </section>
  `;
}

function renderWasteBlockedSection(data: LiveSnapshot): string {
  const wb = data.wasteBlocked;
  if (!data.found || !wb) return '';
  const allOn = wb.activeDefensesCount === wb.totalDefensesCount;
  const fluff = wb.fluffTelemetry;

  const recentHtml =
    wb.recentBlocks.length > 0
      ? `
        <div class="wb-recent">
          <span class="spark-title">最近实测阻挡记录：</span>
          ${wb.recentBlocks
            .slice(0, 4)
            .map(
              (b) =>
                `<span class="lp">${esc(b.kind)} <code>${esc(b.target)}</code> ${
                  b.savedTokens > 0 ? `拦 ${esc(fmtInt(b.savedTokens))} tok` : b.savedBytesLabel ? `拦 ${esc(b.savedBytesLabel)}` : ''
                }</span>`,
            )
            .join('')}
        </div>`
      : '';

  return `
    <section class="panel">
      <div class="sec-head">
        <div class="sec-title-group">
          <span class="sec-title">🚫 已阻挡无效 Token &amp; 防线</span>
          <span class="state-chip ${allOn ? 'is-warm' : 'is-warn'}">防线 ${esc(wb.activeDefensesCount)}/${esc(wb.totalDefensesCount)} 已开</span>
        </div>
        ${
          !allOn
            ? `<button class="btn btn-99" data-slim-action="full_boost" type="button" ${savingGuard ? 'disabled' : ''}>⚡ 一键全开省流</button>`
            : ''
        }
      </div>

      <div class="wb-hero-grid">
        <div class="wb-hero-card wb-hero-block">
          <div class="imp-lbl">本对话主动阻挡无效输入 / 噪点废话</div>
          <div class="wb-hero-val c-emerald mono-num">${esc(fmtInt(wb.totalBlockedInvalidTokens))} <span class="tok-unit">tokens</span></div>
          <div class="imp-sub">共真实拦截 <b>${esc(wb.totalBlockedEvents)}</b> 次无效大日志 / 超大读 / 锁文件 / 冷重填</div>
        </div>
        <div class="wb-hero-card wb-hero-cache">
          <div class="imp-lbl">本对话 KV 缓存复用免重填省下</div>
          <div class="wb-hero-val c-blue mono-num">${esc(fmtInt(wb.cacheSavedRefillTokens))} <span class="tok-unit">tokens</span></div>
          <div class="imp-sub">合计本对话累计免浪费 <b class="mono-num">${esc(fmtInt(wb.totalAllSavedTokens))}</b> tokens</div>
        </div>
      </div>

      <div class="wb-sources">
        <div class="wb-src-cell">
          <span class="tok-mini-k">命令/搜索废话截断</span>
          <span class="tok-mini-v c-emerald mono-num">${esc(fmtInt(wb.eventBlockedTokens))} <small>(${esc(wb.eventBlockedCount)}次)</small></span>
        </div>
        <div class="wb-src-cell">
          <span class="tok-mini-k">大文件全文阻挡</span>
          <span class="tok-mini-v c-emerald mono-num">${esc(fmtInt(wb.ghostBlockedTokens))} <small>(${esc(wb.ghostBlockedCount)}次)</small></span>
        </div>
        <div class="wb-src-cell">
          <span class="tok-mini-k">钩子限读/垃圾文件直拦</span>
          <span class="tok-mini-v c-emerald mono-num">${esc(fmtInt(wb.hookBlockedTokens))} <small>(${esc(wb.hookBlockedCount)}次)</small></span>
        </div>
        <div class="wb-src-cell">
          <span class="tok-mini-k">冷缓存/切模型重填阻挡</span>
          <span class="tok-mini-v c-blue mono-num">${esc(fmtInt(wb.refillBlockedTokens))} <small>(${esc(wb.refillBlockedCount)}次)</small></span>
        </div>
      </div>

      <div class="diag-info">
        <b>🧹 零废话输出监测</b>：${
          fluff.zeroFluffRuleActive
            ? '全局零废话规则 <code>token-zero-waste.md</code> 已生效 · '
            : '零废话规则未部署 · '
        }本对话实测客套/寒暄废话命中 <b class="mono-num">${esc(fluff.totalMatches)}</b> 次（本轮 <b class="mono-num">${esc(fluff.turnMatches)}</b> 次，约 <b class="mono-num">${esc(fmtInt(fluff.estFluffTokens))}</b> tokens）。
      </div>

      ${recentHtml}

      <div class="wb-def-grid">
        ${wb.activeDefenses
          .map(
            (d) =>
              `<div class="wb-def-pill ${d.active ? 'wb-def-on' : 'wb-def-off'}" title="${esc(d.detail)}"><span>${d.active ? '✅' : '⚪'}</span><b>${esc(d.label)}</b><span class="wb-def-sub">${esc(d.detail)}</span></div>`,
          )
          .join('')}
      </div>
    </section>
  `;
}

function renderLosslessCompactionSection(data: LiveSnapshot): string {
  const ca = data.transcript?.compactionAdvisor;
  if (!data.found || !ca) return '';
  const urgCls =
    ca.urgency === 'urgent'
      ? 'is-cold'
      : ca.urgency === 'recommended'
      ? 'is-warn'
      : ca.urgency === 'ready'
      ? 'is-warm'
      : 'is-idle';
  const fillCls =
    ca.urgency === 'urgent'
      ? 'is-cold'
      : ca.urgency === 'recommended'
      ? 'is-warn'
      : 'is-warm';
  const autoCompactOn = data.guard?.autoLosslessCompactEnabled !== false;
  const inlineRemindOn = data.guard?.inlineCompactRemindEnabled !== false;
  const sweetOpts = [120000, 180000, 240000, 300000];
  const lastCp = ca.lastCheckpoint;

  const anchorChips: string[] = [];
  for (const f of ca.anchors.keyFiles || []) {
    anchorChips.push(`<span class="lp lp-ok">📄 ${esc(f)}</span>`);
  }
  for (const sk of ca.anchors.touchedSkills || []) {
    anchorChips.push(`<span class="lp lp-99">🧩 ${esc(sk)}</span>`);
  }
  if (ca.anchors.lastTurnErrorHint) {
    anchorChips.push(`<span class="lp" style="color:#fca5a5;border-color:rgba(239,68,68,0.4)">⚠ 保留未闭环报错</span>`);
  }

  return `
    <section class="panel ${ca.urgency === 'urgent' || ca.urgency === 'recommended' ? 'cp-panel-hot' : ''}">
      <div class="sec-head">
        <div class="sec-title-group">
          <span class="sec-title">🗜️ 无损上下文压缩</span>
          <span class="state-chip ${urgCls}">${esc(ca.urgencyLabel)}</span>
          ${autoCompactOn ? '<span class="state-chip is-warm">📋 到线自动备好剪贴板 (0 Token)</span>' : '<span class="state-chip is-idle">手动复制</span>'}
        </div>
        <div class="btn-group">
          <button id="copy-lossless-compact-btn" class="btn ${ca.urgency === 'urgent' || ca.urgency === 'recommended' ? 'btn-amber' : 'btn-blue'}" type="button" ${savingGuard ? 'disabled' : ''} title="${esc(ca.losslessCompactCmd)}">📋 复制无损 /compact</button>
        </div>
      </div>

      ${
        autoCompactOn && autoCompactStatusNote
          ? `<div class="diag-info">📋 ${esc(autoCompactStatusNote)}</div>`
          : ''
      }

      <div class="cp-meter-wrap">
        <div class="loss-head">
          <span class="spark-title">当前上下文 <b class="mono-num">${esc(fmtInt(ca.currentContextTokens))}</b> / 黄金压缩线 <b class="mono-num">${esc(fmtInt(ca.sweetSpotTokens))}</b> / 自动压缩线 <b class="mono-num">${esc(fmtInt(ca.autoCompactLine))}</b></span>
          <span class="spark-title">距上次压缩已跑 <b class="mono-num">${esc(ca.stepsSinceLastCheckpoint)}</b> 步</span>
        </div>
        <div class="target-meter">
          <div class="temp-fill ${fillCls}" style="width:${Math.max(2, ca.pressurePct)}%"></div>
          <div class="target-mark" style="left:${ca.sweetSpotMarkPct}%" title="黄金无损压缩线 ${fmtInt(ca.sweetSpotTokens)} tokens"></div>
          <div class="target-mark target-mark-99" style="left:70%" title="350000 危险红线"></div>
        </div>
      </div>

      <div class="cp-stats-grid">
        <div class="cp-stat-cell">
          <div class="imp-lbl">此刻无损压缩预计每步省</div>
          <div class="cp-stat-val c-emerald mono-num">${esc(fmtInt(ca.projectedSavePerStepTokens))} <small>tokens/步</small></div>
          <div class="imp-sub">连续 10 步预计少耗 <b class="mono-num">${esc(fmtInt(ca.projectedSave10StepsTokens))}</b>（压缩后约 ${esc(fmtInt(ca.projectedAfterTokens))}）</div>
        </div>
        <div class="cp-stat-cell">
          <div class="imp-lbl">本对话实测压缩战绩 (${esc(ca.checkpointCount)} 次)</div>
          <div class="cp-stat-val c-blue mono-num">${
            lastCp
              ? `${esc(fmtInt(lastCp.beforeTokens))} → ${esc(fmtInt(lastCp.afterTokens))}`
              : '尚无压缩记录'
          }</div>
          <div class="imp-sub">${
            lastCp
              ? `上次单次立减 <b class="mono-num">${esc(fmtInt(lastCp.savedContextTokens))}</b> tokens（瘦身 <b>${esc(lastCp.shrinkRatioPct)}%</b> · 累计压缩耗 ${esc(fmtInt(ca.totalCheckpointBurnTokens))}）`
              : '到达黄金线触发无损压缩，可避免 500000 自动压缩单次空烧'
          }</div>
        </div>
      </div>

      <div class="cp-anchor-box">
        <div class="cp-anchor-head">🔒 本次无损压缩自动锁定锚点（压完不失忆、不重读文件）：</div>
        <div class="mini-tag-row">
          ${anchorChips.length > 0 ? anchorChips.join('') : '<span class="lp lp-ok">保留当前目标、约束与验证结论</span>'}
        </div>
        ${
          ca.anchors.recentGoals.length > 0
            ? `<div class="cp-goal-line" title="${esc(ca.anchors.recentGoals.join('；'))}">保留目标：${esc(ca.anchors.recentGoals[ca.anchors.recentGoals.length - 1])}</div>`
            : ''
        }
      </div>

      <div class="cfg-bar">
        <div class="cfg-group">
          <span class="cfg-lbl">到线自动复制</span>
          <button class="seg-btn ${autoCompactOn ? 'seg-on' : ''}" data-guard-bool="autoLosslessCompactEnabled" data-next="${!autoCompactOn}" type="button" ${savingGuard ? 'disabled' : ''}>${autoCompactOn ? '已开' : '已关'}</button>
        </div>
        <div class="cfg-group">
          <span class="cfg-lbl">到线行内提醒</span>
          <button class="seg-btn ${inlineRemindOn ? 'seg-on' : ''}" data-guard-bool="inlineCompactRemindEnabled" data-next="${!inlineRemindOn}" type="button" ${savingGuard ? 'disabled' : ''}>${inlineRemindOn ? '已开' : '已关'}</button>
        </div>
        <div class="cfg-group">
          <span class="cfg-lbl">黄金压缩线</span>
          ${sweetOpts
            .map(
              (v) =>
                `<button class="seg-btn mono-num ${ca.sweetSpotTokens === v ? 'seg-on' : ''}" data-compact-warn="${v}" type="button" ${savingGuard ? 'disabled' : ''}>${v}</button>`,
            )
            .join('')}
        </div>
      </div>
    </section>
  `;
}

function renderQualityAndEfficiencySection(data: LiveSnapshot): string {
  const qc = data.transcript?.qualityCheck;
  if (!data.found || !qc) return '';

  const statusCls =
    qc.overallStatus === 'ok'
      ? 'is-warm'
      : qc.overallStatus === 'warn'
      ? 'is-warn'
      : 'is-cold';
  const bannerCls =
    qc.overallStatus === 'ok'
      ? 'banner-golden'
      : qc.overallStatus === 'warn'
      ? 'banner-warn'
      : 'banner-danger';
  const bannerIcon = qc.overallStatus === 'ok' ? '✅' : qc.overallStatus === 'warn' ? '⚡' : '⚠';

  const checksHtml = `
    <div class="qc-grid">
      ${qc.checks
        .map((c) => {
          const dotCls = c.level === 'ok' ? 'qc-ok' : c.level === 'warn' ? 'qc-warn' : 'qc-alert';
          return `
            <div class="qc-card ${dotCls}">
              <div class="qc-head">
                <span class="qc-dot ${dotCls}"></span>
                <span class="qc-lbl">${esc(c.label)}</span>
              </div>
              <div class="qc-val mono-num">${esc(c.value)}</div>
              <div class="qc-hint">${esc(c.hint)}</div>
            </div>`;
        })
        .join('')}
    </div>
  `;

  const topTools = qc.topToolsByTokens || [];
  const maxToolTok = topTools.length > 0 ? Math.max(1, topTools[0].uncachedTokens) : 1;
  const toolsHtml =
    topTools.length > 0
      ? `
        <div class="qc-tools">
          <div class="spark-head">
            <span class="spark-title">本对话稳态新增 Token 消耗排行（按触发工具 · 纯数字）</span>
          </div>
          <div class="qc-tool-list">
            ${topTools
              .map((t) => {
                const w = Math.max(6, Math.round((t.uncachedTokens / maxToolTok) * 100));
                return `
                  <div class="qc-tool-row">
                    <span class="qc-tool-name" title="${esc(t.tool)}">${esc(t.tool)}</span>
                    <div class="qc-tool-bar-wrap">
                      <div class="qc-tool-bar" style="width:${w}%"></div>
                    </div>
                    <span class="qc-tool-stat mono-num">${esc(fmtInt(t.uncachedTokens))} <small>(${esc(t.calls)}次 · 均${esc(fmtInt(t.avgPerCall))})</small></span>
                  </div>`;
              })
              .join('')}
          </div>
        </div>`
      : '';

  return `
    <section class="panel">
      <div class="sec-head">
        <div class="sec-title-group">
          <span class="sec-title">🛡️ 质量与效率检测</span>
          <span class="state-chip ${statusCls}">${esc(qc.overallLabel)}</span>
        </div>
      </div>
      ${checksHtml}
      ${toolsHtml}
      <div class="${bannerCls}">${bannerIcon} ${esc(qc.recommendation)}</div>
    </section>
  `;
}

function renderModelsAndSubagentsSection(data: LiveSnapshot): string {
  if (!data.found) return '';
  const tx = data.transcript;
  const ls = tx?.latestStep || null;
  const latestToolText = data.isRunning && data.activeToolName
    ? `当前调用: ${data.activeToolName}`
    : ls
    ? ls.tools.length > 0
      ? `最新步 #${ls.stepIndex} 工具: ${ls.tools.join(', ')}`
      : `最新步 #${ls.stepIndex}: 纯文本回复 (无工具调用)`
    : '尚无模型调用';

  const models = data.modelsUsed || [];
  const topModels = pickTopModels(
    models,
    (m) => m.model === data.currentModel,
    (m) => m.calls,
    2,
  );
  const extraModels = Math.max(0, models.length - topModels.length);
  const sub = data.childSubagents;
  const modelBreakdownText =
    models.length === 0
      ? '本对话尚无模型调用记录'
      : models.length === 1
      ? `单模型 (${models[0].calls} 步)`
      : `主力 ${topModels.length}/${models.length} 模型 · 切换 ${data.modelSwitchCount} 次`;

  const modelsChipsHtml =
    topModels.length > 0
      ? `<div class="mini-tag-row">
          ${topModels
            .map(
              (m) =>
                `<span class="lp ${m.model === data.currentModel ? 'lp-ok' : ''}" title="${esc(m.model)}: 调用 ${m.calls} 次 | 缓存读 ${fmtInt(m.cachedTokens)} | 新增输入 ${fmtInt(m.uncachedInputTokens)} | 输出 ${fmtInt(m.outputTokens)}">${esc(m.modelDisplay)} ×${esc(m.calls)}</span>`,
            )
            .join('')}
          ${extraModels > 0 ? `<span class="lp">+${extraModels}</span>` : ''}
        </div>`
      : '';

  const subTitle =
    sub.totalCount === 0
      ? '本对话子代理: 0 个'
      : `本对话子代理: ${sub.totalCount} 个${sub.runningCount > 0 ? ` (🟢 ${sub.runningCount} 个运行中)` : ''}${sub.customCount > 0 ? ` · 自定义 ${sub.customCount} 个` : ''}`;

  const subDetail =
    sub.byAgent.length > 0
      ? sub.byAgent
          .map((a) => `${a.agentName}×${a.count}(${a.steps}步${a.running > 0 ? ',运行中' : ''})`)
          .join(' · ')
      : '本对话全程主代理直跑，未派生任何子代理';

  const allSubs = data.autoIterate?.allSubagents || [];
  const subModelsHtml =
    allSubs.length > 0
      ? `<div class="sub-model-list">
          ${allSubs
            .map((s) => {
              const titleText = s.roleTitle ? `${s.agentName} · ${s.roleTitle.slice(0, 18)}` : `${s.agentName} #${s.id}`;
              return `
                <div class="sub-model-row ${s.isRunning ? 'is-running' : ''}">
                  <span class="sub-m-name" title="${esc(s.roleTitle || s.agentName)}">${esc(titleText)}</span>
                  <span class="sub-m-meta">${s.isRunning ? '🟢 ' : ''}${esc(s.stepCount)}步</span>
                  <span class="sub-m-pill" title="${esc(s.model || '')}">${esc(s.modelDisplay)}</span>
                </div>`;
            })
            .join('')}
        </div>`
      : '';

  return `
    <div class="cards">
      <section class="role-card ${data.isRunning ? 'exec-ring' : ''}">
        <div class="card-head">
          <span class="role-label">当前主模型（实测）</span>
          ${
            data.isRunning
              ? `<span class="live-tag exec-tag">运行中 · #${esc(data.stepCount)}</span>`
              : `<span class="step-tag">调用 ${esc(tx?.llmCalls || 0)} 次</span>`
          }
        </div>
        <div class="model-name">${esc(data.currentModelDisplay)}</div>
        <div class="model-raw">${esc(data.currentModel || '无')} · ${esc(latestToolText)}</div>
      </section>

      <section class="role-card ${sub.runningCount > 0 ? 'plan-ring' : ''}">
        <div class="card-head">
          <span class="role-label">本对话模型轨迹 &amp; 子代理</span>
          <span class="step-tag">${esc(modelBreakdownText)}</span>
        </div>
        <div class="model-name" style="font-size:13px">${esc(subTitle)}</div>
        <div class="model-raw">${esc(subDetail)}</div>
        ${modelsChipsHtml}
        ${subModelsHtml}
      </section>
    </div>
  `;
}

function skillOriginClass(sourceType: string): string {
  if (sourceType === 'builtin' || sourceType === 'builtin-plugin') return 'sk-builtin';
  if (sourceType === 'plugin') return 'sk-plugin';
  if (sourceType === 'migrated') return 'sk-migrated';
  if (sourceType === 'workspace' || sourceType === 'global') return 'sk-custom';
  return 'sk-other';
}

function renderSkillsVisualizationSection(data: LiveSnapshot): string {
  if (!data.found) return '';
  const st = data.skillTelemetry;
  if (!st || (st.uniqueCount === 0 && !st.activeSkillName)) {
    return `
      <section class="panel panel-tight">
        <div class="sec-head">
          <div class="sec-title-group">
            <span class="sec-title">🧩 本对话 Skill 调用可视化</span>
            <span class="state-chip is-idle">实测 0 次触发（本对话及子代理暂未读取任何 SKILL.md 或技能脚本）</span>
          </div>
        </div>
      </section>
    `;
  }

  const activePill = st.activeSkillName
    ? `<span class="run-pill"><i class="run-dot"></i>正在读取 ${esc(st.activeSkillName)}</span>`
    : '';

  const countText = `已调用 ${st.uniqueCount} 个 Skill · 累计触发 ${st.totalCalls} 次${
    st.subagentCalls > 0 ? `（主对话 ${st.mainCalls} / 子代理 ${st.subagentCalls}）` : ''
  }`;

  const shareBarHtml =
    st.skills.length >= 2
      ? `
        <div class="sk-share-wrap">
          <div class="loss-track" title="本对话各 Skill 触发占比">
            ${st.skills
              .map(
                (s) =>
                  `<div class="loss-seg ${skillOriginClass(s.sourceType)}" style="width:${Math.max(4, s.shareOfTotalPct)}%" title="${esc(s.skillName)} [${esc(s.sourceLabel)}]: ${s.callCount} 次 (${s.shareOfTotalPct}%)"></div>`,
              )
              .join('')}
          </div>
        </div>`
      : '';

  const cardsHtml = `
    <div class="sk-grid">
      ${st.skills
        .map((s) => {
          const originCls = skillOriginClass(s.sourceType);
          const stepRange =
            s.firstStep === s.lastStep ? `步 #${s.lastStep}` : `步 #${s.firstStep} → #${s.lastStep}`;
          const actorSummary =
            s.subagentCount > 0 && s.mainCount > 0
              ? `主对话×${s.mainCount} + 子代理×${s.subagentCount}`
              : s.subagentCount > 0
              ? `子代理×${s.subagentCount}`
              : '主对话';
          return `
            <div class="sk-card ${s.isCurrentlyActive ? 'sk-card-active' : ''}">
              <div class="sk-card-top">
                <div class="sk-name-row">
                  <span class="sk-dot ${originCls}"></span>
                  <span class="sk-name">${esc(s.skillName)}</span>
                  <span class="sk-badge ${originCls}">${esc(s.sourceLabel)}</span>
                  ${s.isCurrentlyActive ? '<span class="live-tag exec-tag">读取中</span>' : ''}
                </div>
                <span class="sk-count">×${esc(s.callCount)} <small>(${esc(s.shareOfTotalPct)}%)</small></span>
              </div>
              <div class="sk-meter">
                <div class="sk-meter-fill ${originCls}" style="width:${s.barWidthPct}%"></div>
              </div>
              ${s.description ? `<div class="sk-desc">${esc(s.description)}</div>` : ''}
              <div class="sk-files">
                ${s.filesRead
                  .slice(0, 4)
                  .map((f) => `<code class="sk-file-chip">${esc(f)}</code>`)
                  .join('')}
                ${s.filesRead.length > 4 ? `<span class="mono-dim">+${s.filesRead.length - 4}</span>` : ''}
              </div>
              <div class="sk-meta">
                <span>${esc(stepRange)}</span>
                ${s.lastTimeLabel ? ` · <span>最近 ${esc(s.lastTimeLabel)}</span>` : ''}
                · <span>${esc(actorSummary)}</span>
                ${s.lastModelDisplay ? ` · <span>${esc(s.lastModelDisplay)}</span>` : ''}
              </div>
            </div>`;
        })
        .join('')}
    </div>
  `;

  const timelineHtml =
    st.timeline.length > 0
      ? `
        <div class="stream-wrap">
          <div class="spark-head">
            <span class="spark-title">最近 ${st.timeline.length} 次真实 Skill 调用时间轴（按步序倒序）</span>
          </div>
          <div class="stream-table">
            <div class="sk-tl-row stream-head">
              <span>步号</span>
              <span>时间</span>
              <span>调用方</span>
              <span>Skill 名称</span>
              <span>真实读取文件 / 动作</span>
            </div>
            ${st.timeline
              .map((ev) => {
                const originCls = skillOriginClass(ev.sourceType);
                const actionTag =
                  ev.actionKind === 'main'
                    ? '主文档'
                    : ev.actionKind === 'script'
                    ? '执行脚本'
                    : ev.actionKind === 'slash'
                    ? '斜杠触发'
                    : '参考文档';
                const detailText = `${ev.toolName === 'user_slash' ? '' : `${ev.toolName} → `}${ev.relFile}${
                  ev.rangeLabel ? ` (${ev.rangeLabel})` : ''
                }`;
                return `
                  <div class="sk-tl-row">
                    <span class="mono-dim">#${esc(ev.stepIndex)}</span>
                    <span class="mono-dim">${esc(ev.timeLabel || '--')}</span>
                    <span class="${ev.isSubagent ? 'c-blue' : 'mono-dim'}" style="font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(ev.actor)}</span>
                    <span class="sk-tl-name"><i class="sk-dot ${originCls}"></i><b>${esc(ev.skillName)}</b></span>
                    <span class="stream-tool" title="${esc(detailText)}"><span class="sk-act-tag">${esc(actionTag)}</span> ${esc(detailText)}</span>
                  </div>`;
              })
              .join('')}
          </div>
        </div>`
      : '';

  return `
    <section class="panel">
      <div class="sec-head">
        <div class="sec-title-group">
          <span class="sec-title">🧩 本对话 Skill 实时调用可视化</span>
          <span class="state-chip is-warm">${esc(countText)}</span>
          ${activePill}
        </div>
        <div class="spark-legend">
          <i class="lg-dot sk-builtin"></i>官方内置
          <i class="lg-dot sk-plugin"></i>已装插件
          <i class="lg-dot sk-migrated"></i>扩展技能库
          <i class="lg-dot sk-custom"></i>自定义/项目
        </div>
      </div>
      ${shareBarHtml}
      ${cardsHtml}
      ${timelineHtml}
    </section>
  `;
}

function renderRealTokenLedgerAndStream(data: LiveSnapshot): string {
  const tx = data.transcript;
  const db = data.dbTelemetry;
  const { dart, guard, live } = data;
  const rem = getLiveRemainSec();
  const idle = getLiveIdleSec();
  const warmState = !live.hasData ? 'idle' : rem <= 0 ? 'cold' : rem <= 60 ? 'expiring' : 'warm';
  const warmCls =
    warmState === 'warm'
      ? 'is-warm'
      : warmState === 'expiring'
      ? 'is-warn'
      : warmState === 'cold'
      ? 'is-cold'
      : 'is-idle';
  const warmText = !live.hasData
    ? '等待模型步数据'
    : rem <= 0
    ? `已过 5m TTL · 静置 ${formatIdleDuration(idle)}`
    : rem <= 60
    ? `TTL 剩余 ${rem}s`
    : `TTL 热缓存 · 剩余 ${formatMmSs(rem)}`;
  const warmPct = live.hasData
    ? Math.max(0, Math.min(100, Math.round((rem / Math.max(1, live.effectiveTtlSec || 300)) * 100)))
    : 0;

  const isExtreme = Boolean(dart.isExtreme99Active);
  const smartReadOn = guard.smartReadCapEnabled !== false;
  const ls = tx?.latestStep || null;
  const lossBuckets = tx?.lossBreakdown || [];
  const recentBars = tx?.recentBars || [];
  const recentSteps = tx?.recentSteps || [];

  const linkStripHtml = dart.linked
    ? `
      <div class="link-strip link-ok">
        <div class="link-left">
          <span class="link-dot"></span>
          <span class="link-inline-text"><b>agy-dart ${esc(dart.version || '')}</b> 已连接 · ${
            dart.ttlKeepalive
              ? `后台自动 OK 续温已开 (<b>${esc(dart.keepaliveUsed)}/${esc(dart.ttlKeepaliveMaxCount)}</b> 次)`
              : '后台自动 OK 续温：<b>已关闭（0 空烧）</b>'
          }</span>
        </div>
        <div class="link-pills">
          <span class="lp ${dart.configConnected ? 'lp-ok' : ''}">config.json</span>
          <span class="lp ${dart.dbConnected ? 'lp-ok' : ''}">context.db</span>
          <span class="lp ${smartReadOn ? 'lp-ok' : ''}">限读${esc(guard.smartReadCapLines || 280)}行</span>
        </div>
      </div>`
    : '';

  const lossBarHtml =
    tx && tx.llmCalls > 0 && lossBuckets.length > 0 && tx.rawUncachedInputTokens > 0
      ? `
        <div class="loss-wrap">
          <div class="loss-head">
            <span class="spark-title">本对话未命中输入归因（实测未命中 <b class="mono-num">${esc(fmtInt(tx.rawUncachedInputTokens))}</b> / 占总输入 <b>${esc(tx.totalLossPp)}%</b>）</span>
            <span class="spark-title">热态单步中位新增 <b class="mono-num">${esc(fmtInt(tx.medianSteadyDeltaTokens))}</b> tokens</span>
          </div>
          <div class="loss-track">
            ${lossBuckets
              .filter((b) => b.sharePct > 0)
              .map(
                (b) =>
                  `<div class="loss-seg lb-${esc(b.key)}" style="width:${Math.max(2, b.sharePct)}%" title="${esc(b.label)}: ${esc(fmtInt(b.uncachedTokens))} tokens (-${esc(b.ppLost)}pp, ${esc(b.turns)} 步)"></div>`,
              )
              .join('')}
          </div>
          <div class="loss-legend">
            ${lossBuckets
              .map(
                (b) =>
                  `<span class="loss-item ${b.uncachedTokens === 0 ? 'loss-zero' : ''}"><i class="lg-dot lb-${esc(b.key)}"></i>${esc(b.label)} <b class="mono-num">${esc(fmtInt(b.uncachedTokens))}</b><span class="loss-sub">${b.turns > 0 ? ` (${esc(b.turns)}步)` : ''}</span></span>`,
              )
              .join('')}
          </div>
        </div>`
      : '';

  const sparkHtml =
    recentBars.length > 0
      ? `
        <div class="spark-wrap">
          <div class="spark-head">
            <span class="spark-title">本对话最近 ${recentBars.length} 步真实缓存命中柱状轨迹</span>
            <span class="spark-legend">
              <i class="lg-dot lg-99"></i>≥99%
              <i class="lg-dot lg-95"></i>95–98%
              <i class="lg-dot lg-mid"></i>80–94%
              <i class="lg-dot lg-jitter"></i>短间隔掉缓存
              <i class="lg-dot lg-low"></i>&lt;80%
            </span>
          </div>
          <div class="spark-chart">
            <div class="spark-target-line" title="95% 线"></div>
            <div class="spark-target-99" title="99% 线"></div>
            ${recentBars
              .map((b) => {
                const h = Math.max(6, Math.min(100, Math.round(b.ratePct)));
                const cls = b.replicaDrop
                  ? 'sb-jitter'
                  : b.ratePct >= 99
                  ? 'sb-99'
                  : b.ratePct >= 95
                  ? 'sb-95'
                  : b.ratePct >= 80
                  ? 'sb-mid'
                  : 'sb-low';
                const toolTip = b.tools.length > 0 ? ` | 工具: ${b.tools.join(',')}` : '';
                const stepTot = b.cacheReadTokens + b.inputTokens + b.outputTokens;
                return `<div class="spark-col" title="步 #${b.stepIndex} (${b.timeLabel}) | 命中 ${b.ratePct}% | 本步总计 ${fmtInt(stepTot)} | 缓存读 ${fmtInt(b.cacheReadTokens)} | 新增输入 ${fmtInt(b.inputTokens)} | 输出 ${fmtInt(b.outputTokens)}${toolTip}"><div class="spark-bar ${cls}" style="height:${h}%"></div></div>`;
              })
              .join('')}
          </div>
        </div>`
      : '';

  const streamHtml =
    recentSteps.length > 0
      ? `
        <div class="stream-wrap">
          <div class="spark-head">
            <span class="spark-title">本对话最新 ${recentSteps.length} 步真实 Token 流水（纯数字 · 直接取自 transcript.jsonl）</span>
          </div>
          <div class="stream-table">
            <div class="stream-row stream-head">
              <span>步号</span>
              <span>时间</span>
              <span>真实工具 / 动作</span>
              <span class="num-col">缓存读</span>
              <span class="num-col">新增输入</span>
              <span class="num-col">输出</span>
              <span class="num-col">命中率</span>
            </div>
            ${recentSteps
              .map((s) => {
                const rCls = s.hitRatePct >= 95 ? 'c-green' : s.hitRatePct >= 80 ? 'c-blue' : 'c-red';
                const toolText = s.tools.length > 0 ? s.tools.join(', ') : '文本回复';
                const stepTotal = s.cacheReadTokens + s.inputTokens + s.outputTokens;
                const skBadges =
                  s.skillsTouched && s.skillsTouched.length > 0
                    ? s.skillsTouched
                        .map((sk) => `<span class="sk-inline-pill">🧩 ${esc(sk)}</span> `)
                        .join('')
                    : '';
                return `
                  <div class="stream-row" title="步 #${s.stepIndex} · ${esc(s.modelDisplay)} · 本步总消耗 ${fmtInt(stepTotal)} tokens">
                    <span class="mono-dim">#${esc(s.stepIndex)}</span>
                    <span class="mono-dim">${esc(s.timeLabel || '--')}</span>
                    <span class="stream-tool" title="${esc(s.modelDisplay)} · ${esc(toolText)}">${skBadges}${esc(toolText)}</span>
                    <span class="num-col c-emerald">${esc(fmtInt(s.cacheReadTokens))}</span>
                    <span class="num-col">${esc(fmtInt(s.inputTokens))}</span>
                    <span class="num-col mono-dim">${esc(fmtInt(s.outputTokens))}</span>
                    <span class="num-col ${rCls}"><b>${esc(s.hitRatePct)}%</b></span>
                  </div>`;
              })
              .join('')}
          </div>
        </div>`
      : '';

  const totalBigFileCount = (db?.ghostCount || 0) + (db?.hookCappedCount || 0);
  const totalBigFileBytes = fmtBytes((db?.ghostSavedBytes || 0) + (db?.hookSavedBytes || 0));

  return `
    <section class="panel">
      ${linkStripHtml}

      <div class="sec-head">
        <div class="sec-title-group">
          <span class="sec-title">本对话真实 Token 账单 &amp; 实时步级流水</span>
          <span id="guard-warmth-chip" class="state-chip ${warmCls}">${esc(warmText)}</span>
        </div>
        <div class="btn-group">
          <button id="copy-compact-btn" class="btn ${live.totalContextTokens >= (live.compactWarnTokens || 180000) ? 'btn-amber' : ''}" type="button" ${savingGuard ? 'disabled' : ''} title="${esc(live.recommendedCompactCmd || '/compact 继续')}">📋 复制 /compact</button>
          ${guard.enabled ? `<button id="bypass-once-btn" class="btn btn-green" type="button" ${savingGuard ? 'disabled' : ''}>放行本次</button>` : ''}
          <button id="optimal-preset-btn" class="btn ${!isExtreme ? 'btn-blue' : ''}" type="button" ${savingGuard ? 'disabled' : ''}>平衡档</button>
          <button id="extreme-99-btn" class="btn ${isExtreme ? 'btn-99-on' : 'btn-99'}" type="button" ${savingGuard ? 'disabled' : ''}>${isExtreme ? '⚡ 极省+99%已开' : '⚡ 极省+99%档'}</button>
        </div>
      </div>

      ${toastMsg ? `<div class="banner-ok">${esc(toastMsg)}</div>` : ''}

      <div class="impact-box">
        <div class="impact-compare-3">
          <div class="imp-card">
            <div class="imp-lbl">最新单步实测${ls ? ` (#${esc(ls.stepIndex)})` : ''}</div>
            <div class="imp-num ${ls && ls.hitRatePct >= 95 ? 'c-green' : 'c-blue'}">${ls ? `${esc(ls.hitRatePct)}%` : '--'}</div>
            <div class="imp-sub mono-num">${ls ? `缓存读 ${esc(fmtInt(ls.cacheReadTokens))} · 新增 ${esc(fmtInt(ls.inputTokens))} · 输出 ${esc(fmtInt(ls.outputTokens))}` : '暂无步记录'}</div>
          </div>
          <div class="imp-card">
            <div class="imp-lbl">本对话交互累计 (${esc(tx?.llmCalls || 0)} 步)</div>
            <div class="imp-num ${tx && tx.overallHitRatePct >= 95 ? 'c-green' : 'c-blue'}">${tx && tx.llmCalls > 0 ? `${esc(tx.overallHitRatePct)}%` : '--'}</div>
            <div class="imp-sub mono-num">${tx && tx.llmCalls > 0 ? `缓存读 ${esc(fmtInt(tx.rawCachedTokens))} · 未命中 ${esc(fmtInt(tx.rawUncachedInputTokens))} · 输出 ${esc(fmtInt(tx.rawOutputTokens))}` : '暂无累计'}</div>
          </div>
          <div class="imp-card imp-card-warm">
            <div class="imp-lbl">本对话连续热态 (${esc(tx?.warmSteadyCalls || 0)} 步)</div>
            <div class="imp-num c-emerald">${tx && tx.llmCalls > 0 ? `${esc(tx.warmSteadyHitRatePct)}%` : '--'}</div>
            <div class="imp-sub">${tx && tx.llmCalls > 0 ? `≥95% 占 ${esc(tx.ge95RatioPct)}% · ≥98% 占 ${esc(tx.ge98RatioPct)}% · ≥99% 占 ${esc(tx.ge99RatioPct)}%` : '--'}</div>
          </div>
        </div>

        ${lossBarHtml}
        ${sparkHtml}
        ${streamHtml}
      </div>

      <div class="temp-wrap">
        <div class="temp-track">
          <div id="temp-fill-bar" class="temp-fill ${warmCls}" style="width:${warmPct}%"></div>
        </div>
      </div>

      <div class="kpi-strip">
        <div class="kpi">
          <div class="kpi-v mono-num">${esc(fmtInt(live.totalContextTokens))}</div>
          <div class="kpi-k">当前上下文体积 (tokens)</div>
        </div>
        <div class="kpi">
          <div class="kpi-v ${tx && tx.recent10AvgHitRatePct >= 95 ? 'c-green' : ''}">${tx && tx.llmCalls > 0 ? `${esc(tx.recent10AvgHitRatePct)}%` : '--'}</div>
          <div class="kpi-k">本对话近 10 步均值</div>
        </div>
        <div class="kpi">
          <div class="kpi-v ${(db?.eventCount || 0) > 0 ? 'c-emerald' : ''}">${esc(db?.eventCount || 0)} 次</div>
          <div class="kpi-k">命令/去重截流 (${esc(db?.eventSavedLabel || '0 B')})</div>
        </div>
        <div class="kpi">
          <div class="kpi-v ${totalBigFileCount > 0 ? 'c-green' : ''}">${esc(totalBigFileCount)} 次</div>
          <div class="kpi-k">本对话大文件拦截 (${esc(totalBigFileBytes)})</div>
        </div>
      </div>
    </section>
  `;
}

function renderRealConversationDiagnostics(data: LiveSnapshot): string {
  if (!data.found) return '';
  const findings = data.transcript?.realFindings || [];
  const db = data.dbTelemetry;
  const ghosts = db?.recentGhosts || [];

  const ghostsHtml =
    ghosts.length > 0
      ? `
        <div class="diag-info">
          <b>🛡️ 本对话 SQLite 实测大文件拦截明细（共 ${esc(db?.ghostCount || 0)} 次 · 已跟踪文件读 ${esc(db?.trackedFileReads || 0)} 次 / ${esc(db?.trackedReadLabel || '0 B')}）</b>：
          ${ghosts
            .map(
              (g) =>
                `<code>${esc(g.fileName)}</code> (${esc(g.fileSizeLabel)} → 实拦 ${esc(g.savedBytesLabel)}${g.timeLabel ? ` @ ${esc(g.timeLabel)}` : ''})`,
            )
            .join(' · ')}
        </div>`
      : db
      ? `<div class="subtle-note">本对话 SQLite 记录：已跟踪文件读取 <b>${esc(db.trackedFileReads)}</b> 次（${esc(db.trackedReadLabel)}）· 命令/检索输出过滤 <b>${esc(db.eventCount)}</b> 次（实减 ${esc(db.eventSavedLabel)}）· 大文件拦截 <b>${esc(db.ghostCount + db.hookCappedCount)}</b> 次。</div>`
      : '';

  return `
    <section class="panel">
      <div class="sec-head">
        <div class="sec-title-group">
          <span class="sec-title">🔍 本对话实测事件 &amp; 拦截记录（100% 仅统计当前对话）</span>
        </div>
      </div>
      <div class="diag-conv-list">
        ${findings
          .map((item) => {
            const cls =
              item.severity === 'ok'
                ? 'banner-golden'
                : item.severity === 'warn'
                ? 'banner-warn'
                : 'diag-info';
            const icon = item.severity === 'ok' ? '✅' : item.severity === 'warn' ? '⚠' : 'ℹ';
            return `<div class="${cls}"><b>${icon} ${esc(item.title)}</b>：${esc(item.detail)}</div>`;
          })
          .join('')}
        ${ghostsHtml}
      </div>
    </section>
  `;
}

function renderRealControlsSection(data: LiveSnapshot): string {
  const { guard, dart, dbTelemetry } = data;
  const thresholdOpts = [40000, 60000, 100000, 150000];
  const keepaliveOpts = [2, 4, 8];
  const intervalSec = dart.ttlKeepaliveIntervalSec || 0;
  const smartReadOn = guard.smartReadCapEnabled !== false;
  const dedupKB = Math.max(1, Math.round((dart.readDedupMinBytes || 4096) / 1024));
  const readKB = Math.max(1, Math.round((dart.maxReadBytes || 24576) / 1024));
  const outKB = Math.max(1, Math.round((dart.maxOutputBytes || 3500) / 1024));
  const sk = dbTelemetry?.skills;

  const skillsRowHtml = sk
    ? `
      <div class="slim-row">
        <div class="slim-info">
          <div class="slim-title">磁盘 Skills 目录实际挂载数：活跃 <b>${esc(sk.activeCount)}</b> 个 / 归档夹 <b>${esc(sk.archivedCount)}</b> 个</div>
          <div class="slim-desc">${
            sk.archivableCount > 0
              ? `当前活跃目录中仍有 ${esc(sk.archivableCount)} 个闲置美术/场景技能目录可移入归档夹`
              : '归档夹内的技能目录可随时一键原样移回活跃目录'
          }</div>
        </div>
        <div class="btn-group">
          ${
            sk.archivableCount > 0
              ? `<button class="btn btn-99" data-slim-action="slim_skills" type="button" ${savingGuard ? 'disabled' : ''}>归档闲置 (${esc(sk.archivableCount)})</button>`
              : ''
          }
          ${
            sk.archivedCount > 0
              ? `<button class="btn" data-slim-action="restore_skills" type="button" ${savingGuard ? 'disabled' : ''}>↩ 恢复归档 (${esc(sk.archivedCount)})</button>`
              : ''
          }
        </div>
      </div>`
    : '';

  return `
    <section class="panel">
      <div class="sec-head">
        <div class="sec-title-group">
          <span class="sec-title">⚙️ 真实配置开关（直写 config.json 与 context.db）</span>
        </div>
      </div>

      <div class="sw-grid">
        ${renderSwitchRow(
          '垃圾/锁文件直拦',
          'node_modules / 锁文件 / .min.js / .map 自动截断',
          guard.blockJunkFileReads !== false,
          'data-guard-bool',
          'blockJunkFileReads',
        )}
        ${renderSwitchRow(
          '智能读文件收窄省流',
          `无范围大文件限读前 ${guard.smartReadCapLines || 260} 行`,
          smartReadOn,
          'data-guard-bool',
          'smartReadCapEnabled',
        )}
        ${renderSwitchRow(
          '超长读自动改写读头',
          `agy-dart · 单次限 ${readKB}KB`,
          Boolean(dart.readGuardHeadOverwrite),
          'data-dart-bool',
          'readGuardHeadOverwrite',
        )}
        ${renderSwitchRow(
          'TTL 自动发 OK 续温',
          dart.ttlKeepalive ? `已开启 · 上限 ${dart.ttlKeepaliveMaxCount} 次（后台发 OK 会耗 token）` : '已关闭（推荐 · 不再自动发 System OK 耗 token）',
          dart.ttlKeepalive,
          'data-dart-bool',
          'ttlKeepalive',
        )}
        ${renderSwitchRow('锁定前缀', 'agy-dart · stablePrefixOnly', dart.stablePrefixOnly, 'data-dart-bool', 'stablePrefixOnly')}
        ${renderSwitchRow('重复读去重', `agy-dart · ≥${dedupKB}KB 重复读去重`, dart.readDedup, 'data-dart-bool', 'readDedup')}
        ${renderSwitchRow('大日志截断', `agy-dart · 命令输出上限 ${outKB}KB`, dart.cliFilter, 'data-dart-bool', 'cliFilter')}
        ${renderSwitchRow('增量 Diff 读取', 'agy-dart · 重读只发差异', Boolean(dart.diffRead), 'data-dart-bool', 'diffRead')}
        ${renderSwitchRow('严格大文件拦截', `agy-dart · 当前模式 ${dart.readGuardMode || 'soft'}`, dart.readGuardMode === 'strict', 'data-dart-strict', 'readGuardMode')}
      </div>

      ${skillsRowHtml}

      <div class="cfg-bar">
        ${
          dart.ttlKeepalive
            ? `<div class="cfg-group">
                <span class="cfg-lbl">续温间隔</span>
                <button class="seg-btn ${intervalSec === 0 ? 'seg-on' : ''}" data-keepalive-interval="0" type="button" ${savingGuard ? 'disabled' : ''}>自适应</button>
                <button class="seg-btn ${intervalSec === 180 ? 'seg-on' : ''}" data-keepalive-interval="180" type="button" ${savingGuard ? 'disabled' : ''}>180s</button>
              </div>
              <div class="cfg-group">
                <span class="cfg-lbl">保活上限</span>
                ${keepaliveOpts
                  .map(
                    (n) =>
                      `<button class="seg-btn ${dart.ttlKeepaliveMaxCount === n ? 'seg-on' : ''}" data-keepalive-max="${n}" type="button" ${savingGuard ? 'disabled' : ''}>${n}次</button>`,
                  )
                  .join('')}
              </div>`
            : ''
        }
        <div class="cfg-group">
          <span class="cfg-lbl">到期提醒</span>
          <button class="seg-btn ${dart.ttlDesktopNotify ? 'seg-on' : ''}" data-dart-bool="ttlDesktopNotify" data-next="${!dart.ttlDesktopNotify}" type="button" ${savingGuard ? 'disabled' : ''}>${dart.ttlDesktopNotify ? '已开' : '已关'}</button>
        </div>
        <div class="cfg-group">
          <span class="cfg-lbl">超时强拦</span>
          <button class="seg-btn ${guard.enabled ? 'seg-on' : ''}" data-guard-bool="enabled" data-next="${!guard.enabled}" type="button" ${savingGuard ? 'disabled' : ''}>${guard.enabled ? '已开' : '已关'}</button>
        </div>
        ${
          guard.enabled
            ? `<div class="cfg-group">
                <span class="cfg-lbl">拦截线</span>
                ${thresholdOpts
                  .map(
                    (v) =>
                      `<button class="seg-btn ${guard.minTokens === v ? 'seg-on' : ''}" data-min-tokens="${v}" type="button" ${savingGuard ? 'disabled' : ''}>${v}</button>`,
                  )
                  .join('')}
              </div>
              <div class="cfg-group">
                <span class="cfg-lbl">切模型强拦</span>
                <button class="seg-btn ${guard.blockModelSwitch ? 'seg-on' : ''}" data-guard-bool="blockModelSwitch" data-next="${!guard.blockModelSwitch}" type="button" ${savingGuard ? 'disabled' : ''}>${guard.blockModelSwitch ? '已开' : '已关'}</button>
              </div>`
            : ''
        }
      </div>
    </section>
  `;
}

function computeRenderSignature(data: LiveSnapshot): string {
  const rem = getLiveRemainSec();
  const warmBucket = !data.live.hasData ? 'idle' : rem <= 0 ? 'cold' : rem <= 60 ? 'expiring' : 'warm';
  const kaOnCooldown = Date.now() < keepaliveCooldownUntil;
  const tx = data.transcript;
  const db = data.dbTelemetry;
  return JSON.stringify([
    data.found,
    data.conversationId,
    data.conversationTitle,
    data.isRunning,
    data.nativeStatus,
    data.activeToolName,
    data.stepCount,
    data.currentTurnSteps,
    data.lastUserInputLabel,
    data.lastModifiedLabel,
    data.currentModel,
    data.modelSwitchCount,
    data.childSubagents.totalCount,
    data.childSubagents.runningCount,
    data.skillTelemetry?.uniqueCount || 0,
    data.skillTelemetry?.totalCalls || 0,
    data.skillTelemetry?.activeSkillName || '',
    data.skillTelemetry?.timeline?.[0]?.stepIndex ?? -1,
    warmBucket,
    tx?.llmCalls || 0,
    tx?.latestStep?.stepIndex ?? -1,
    tx?.latestStep?.hitRatePct ?? -1,
    tx?.rawCachedTokens || 0,
    tx?.rawUncachedInputTokens || 0,
    tx?.rawOutputTokens || 0,
    data.currentTurn?.turnIndex || 0,
    data.currentTurn?.steps || 0,
    data.currentTurn?.subagentSteps || 0,
    data.currentTurn?.totalAllTokens || 0,
    data.currentTurn?.cacheReadTokens || 0,
    data.currentTurn?.uncachedInputTokens || 0,
    data.currentTurn?.outputTokens || 0,
    data.currentTurn?.promptPreview || '',
    data.conversationTotals?.grandSteps || 0,
    data.conversationTotals?.grandTotalAllTokens || 0,
    data.conversationTotals?.grandEffectiveTotalTokens || 0,
    data.conversationTotals?.grandWastedTotalTokens || 0,
    data.currentTurn?.effectiveTotalTokens || 0,
    data.conversationTotals?.grandNetNewTokens || 0,
    data.conversationTotals?.mainTotalAllTokens || 0,
    data.conversationTotals?.subagentTotalAllTokens || 0,
    data.conversationTotals?.keepaliveSpentTokens || 0,
    data.conversationTotals?.checkpointSpentTokens || 0,
    tx?.qualityCheck?.overallStatus || '',
    tx?.qualityCheck?.toolErrorCount || 0,
    tx?.qualityCheck?.turnToolErrorCount || 0,
    tx?.qualityCheck?.duplicateReadCount || 0,
    tx?.qualityCheck?.turnDuplicateReadCount || 0,
    tx?.qualityCheck?.topToolsByTokens?.[0]?.uncachedTokens || 0,
    data.modelsBreakdown?.length || 0,
    data.modelsBreakdown?.[0]?.totalAllTokens || 0,
    data.modelsBreakdown?.[0]?.wastedTotalTokens || 0,
    tx?.recentTurns?.length || 0,
    tx?.recentTurns?.[0]?.totalAllTokens || 0,
    data.wasteBlocked?.totalBlockedInvalidTokens || 0,
    data.wasteBlocked?.totalBlockedEvents || 0,
    data.wasteBlocked?.activeDefensesCount || 0,
    data.wasteBlocked?.fluffTelemetry?.totalMatches || 0,
    tx?.compactionAdvisor?.checkpointCount || 0,
    tx?.compactionAdvisor?.currentContextTokens || 0,
    tx?.compactionAdvisor?.sweetSpotTokens || 0,
    tx?.compactionAdvisor?.urgency || '',
    tx?.compactionAdvisor?.anchors?.keyFiles?.length || 0,
    data.guard?.autoLosslessCompactEnabled !== false,
    data.guard?.inlineCompactRemindEnabled !== false,
    autoCompactInFlight,
    autoCompactStatusNote,
    db?.eventCount || 0,
    db?.eventSavedBytes || 0,
    db?.ghostCount || 0,
    db?.ghostSavedBytes || 0,
    db?.trackedFileReads || 0,
    db?.hookCappedCount || 0,
    db?.skills?.activeCount || 0,
    db?.skills?.archivedCount || 0,
    data.dart.keepaliveUsed,
    data.dart.isExtreme99Active,
    data.dart.ttlKeepalive,
    data.dart.ttlKeepaliveMaxCount,
    data.dart.ttlKeepaliveIntervalSec,
    data.dart.ttlDesktopNotify,
    data.dart.stablePrefixOnly,
    data.dart.readDedup,
    data.dart.cliFilter,
    data.dart.diffRead,
    data.dart.readGuardHeadOverwrite,
    data.dart.readGuardMode,
    data.guard.enabled,
    data.guard.blockModelSwitch,
    data.guard.minTokens,
    data.guard.smartReadCapEnabled,
    data.guard.blockJunkFileReads !== false,
    Boolean(data.workflow?.enabled),
    data.workflow?.stage || 'plan_gate',
    Boolean(data.workflow?.defaultEnabled),
    Boolean(data.advisor?.enabled),
    Boolean(data.advisor?.defaultEnabled),
    autoIterateRounds,
    Date.now() < autoIterateCooldownUntil,
    data.autoIterate?.enabled !== false,
    Boolean(data.autoIterate?.runningIntent),
    Boolean(data.autoIterate?.stopRequested),
    data.autoIterate?.completedRounds || 0,
    (data.autoIterate?.runningIterAgents || []).join(','),
    (data.autoIterate?.allSubagents || []).map((s) => `${s.id}:${s.model}:${s.stepCount}:${s.isRunning}`).join('|'),
    savingGuard,
    kaOnCooldown,
    toastMsg,
  ]);
}

function updateLiveTickDom(): void {
  const clockEl = document.getElementById('live-sync-clock');
  if (clockEl) {
    clockEl.textContent = nowClockStr();
  }
  if (!lastData?.live?.hasData) return;

  const rem = getLiveRemainSec();
  const idle = getLiveIdleSec();
  const ttl = Math.max(1, baseEffectiveTtlSec || 300);
  const pct = Math.max(0, Math.min(100, Math.round((rem / ttl) * 100)));

  const topEl = document.getElementById('top-warmth-chip');
  if (topEl) {
    topEl.className = `state-chip ${rem > 60 ? 'is-warm' : rem > 0 ? 'is-warn' : 'is-idle'}`;
    topEl.textContent = rem > 60 ? `🔥 ${formatMmSs(rem)}` : rem > 0 ? `⚠ ${rem}s` : `🧊 静置 ${formatIdleDuration(idle)}`;
  }

  if (!lastData.isRunning) {
    const sessEl = document.getElementById('sess-warmth-chip');
    if (sessEl) {
      sessEl.className = `state-chip ${rem > 60 ? 'is-warm' : rem > 0 ? 'is-warn' : 'is-idle'}`;
      sessEl.textContent =
        rem > 60 ? `🔥 热缓存 ${formatMmSs(rem)}` : rem > 0 ? `⚠ 剩余 ${rem}s` : `🧊 静置 ${formatIdleDuration(idle)}`;
    }
  }

  const guardEl = document.getElementById('guard-warmth-chip');
  if (guardEl) {
    guardEl.className = `state-chip ${rem > 60 ? 'is-warm' : rem > 0 ? 'is-warn' : 'is-cold'}`;
    guardEl.textContent =
      rem > 60
        ? `TTL 热缓存 · 剩余 ${formatMmSs(rem)}`
        : rem > 0
        ? `TTL 剩余 ${rem}s`
        : `已过 5m TTL · 静置 ${formatIdleDuration(idle)}`;
  }

  const barEl = document.getElementById('temp-fill-bar') as HTMLElement | null;
  if (barEl) {
    barEl.style.width = `${pct}%`;
  }
  evaluateAutoLosslessCompact(lastData);
}

function render(data: LiveSnapshot, forceDom = false, updateTimerAnchor = false): void {
  lastData = data;
  if (updateTimerAnchor && data.live) {
    snapshotReceivedAtMs = Date.now();
    baseRemainSec = data.live.remainSec || 0;
    baseIdleSec = data.live.idleSec || 0;
    baseEffectiveTtlSec = data.live.effectiveTtlSec || 300;
  }
  evaluateAutoLosslessCompact(data);

  const sig = computeRenderSignature(data);
  if (!forceDom && sig === lastRenderSig) {
    updateLiveTickDom();
    return;
  }
  // Never destroy user's active text selection during automatic 800ms background refreshes
  if (!forceDom) {
    try {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
        updateLiveTickDom();
        return;
      }
    } catch {
      // ignore
    }
  }
  const prevTableScrolls = Array.from(rootEl.querySelectorAll<HTMLElement>('.stream-table')).map(
    (el) => el.scrollLeft,
  );
  lastRenderSig = sig;

  const isRunning = Boolean(data.isRunning);
  const statusLabel = isRunning
    ? `运行中 · 步 #${data.stepCount}${data.activeToolName ? ` · ${data.activeToolName}` : ''}`
    : data.found
    ? `空闲 · 共 ${data.stepCount} 步`
    : '无活跃对话';
  const statusCls = isRunning ? 'pill-exec' : 'pill-idle';

  const rem = getLiveRemainSec();
  const idle = getLiveIdleSec();
  const miniWarmth = data.live?.hasData
    ? `<span id="top-warmth-chip" class="state-chip ${
        rem > 60 ? 'is-warm' : rem > 0 ? 'is-warn' : 'is-idle'
      }">${
        rem > 60 ? `🔥 ${formatMmSs(rem)}` : rem > 0 ? `⚠ ${rem}s` : `🧊 静置 ${formatIdleDuration(idle)}`
      }</span>`
    : '';

  const shortCid = data.conversationId ? `#${data.conversationId.slice(0, 8)}` : '--';
  const kaOnCooldown = Date.now() < keepaliveCooldownUntil;

  rootEl.innerHTML = `
    <div class="shell">
      <header class="top-bar">
        <div class="title-group">
          <span class="dot ${statusCls}"></span>
          <h1>强化命中</h1>
          <span class="phase-pill ${statusCls}">${esc(statusLabel)}</span>
          ${miniWarmth}
        </div>
        <div class="btn-group">
          <span id="live-sync-clock" class="sync-clock">${esc(nowClockStr())}</span>
          ${
            canSendHostMessage && data.dart?.ttlKeepalive
              ? `<button id="manual-keepalive-btn" class="btn btn-green" type="button" ${savingGuard || kaOnCooldown ? 'disabled' : ''} title="向当前对话发送 1 次 OK 保活消息重置 5 分钟 TTL">${kaOnCooldown ? '已发送' : '🔥 续温'}</button>`
              : ''
          }
          <button id="refresh-btn" class="btn" type="button">刷新</button>
        </div>
      </header>

      ${renderActiveConversationBanner(data)}

      ${renderSevenStepWorkflowSection(data)}

      ${renderIndependentAdvisorSection(data)}

      ${renderAutoIterateLaunchBar(data)}

      ${renderLivePureTokenCounters(data)}

      ${renderPerModelTokenBreakdownSection(data)}

      ${renderRecentTurnsComparisonSection(data)}

      ${renderWasteBlockedSection(data)}

      ${renderLosslessCompactionSection(data)}

      ${renderQualityAndEfficiencySection(data)}

      ${renderModelsAndSubagentsSection(data)}

      ${renderSkillsVisualizationSection(data)}

      ${renderRealTokenLedgerAndStream(data)}

      ${renderRealConversationDiagnostics(data)}

      ${renderRealControlsSection(data)}

      <footer class="foot-bar">
        <span class="time-text">实时跟随对话 ${esc(shortCid)} · 全部数据 100% 源自本对话实时日志与 SQLite</span>
        <span class="time-text">采样 ${esc(data.checkedAt)}</span>
      </footer>
    </div>
  `;

  if (prevTableScrolls.length > 0) {
    const nextTables = rootEl.querySelectorAll<HTMLElement>('.stream-table');
    nextTables.forEach((el, idx) => {
      if (prevTableScrolls[idx] > 0) el.scrollLeft = prevTableScrolls[idx];
    });
  }

  document.getElementById('refresh-btn')?.addEventListener('click', () => {
    void pollOnce(true);
  });

  document.getElementById('manual-keepalive-btn')?.addEventListener('click', async () => {
    if (Date.now() < keepaliveCooldownUntil) return;
    keepaliveCooldownUntil = Date.now() + 18000;
    if (lastData) render(lastData, true);
    try {
      await app.sendMessage({
        role: 'user',
        content: [
          {
            type: 'text',
            text: '[agy-dart TTL保活 手动] 仅回复 OK 以保持上下文缓存热度，请勿调用任何工具或修改任何内容。',
          },
        ],
      });
      setToast('🔥 已向当前对话发送续温消息');
    } catch (err) {
      console.error('manual keepalive sendMessage failed:', err);
      keepaliveCooldownUntil = 0;
    }
    if (lastData) render(lastData, true);
  });

  const handleCopyLosslessCompact = async () => {
    savingGuard = true;
    if (lastData) render(lastData, true);
    try {
      const res = await app.callServerTool({
        name: 'copy_compact_command',
        arguments: {
          ...(pinnedUrlConvId ? { conversationId: pinnedUrlConvId } : {}),
          prevConversationId: lastData?.conversationId || '',
        },
      });
      const sc = (res?.structuredContent || {}) as { copied?: boolean; text?: string };
      const cmd = sc.text || '/compact 继续';
      const preview = cmd.length > 56 ? `${cmd.slice(0, 56)}...` : cmd;
      setToast(sc.copied ? `📋 已复制无损压缩指令（Ctrl+V 回车执行）：${preview}` : `请手动复制：${preview}`);
    } catch (err) {
      console.error('copy_compact_command failed:', err);
    } finally {
      savingGuard = false;
      if (lastData) render(lastData, true);
    }
  };

  document.getElementById('copy-compact-btn')?.addEventListener('click', () => {
    void handleCopyLosslessCompact();
  });
  document.getElementById('copy-lossless-compact-btn')?.addEventListener('click', () => {
    void handleCopyLosslessCompact();
  });

  rootEl.querySelectorAll<HTMLButtonElement>('[data-compact-warn]').forEach((el) => {
    el.addEventListener('click', () => {
      void updateGuard({ compactWarnTokens: Number(el.dataset.compactWarn) });
    });
  });

  document.getElementById('bypass-once-btn')?.addEventListener('click', async () => {
    savingGuard = true;
    if (lastData) render(lastData, true);
    try {
      await app.callServerTool({
        name: 'grant_one_time_bypass',
        arguments: { conversationId: pinnedUrlConvId || lastData?.conversationId || '' },
      });
      setToast('✅ 已放行当前对话下一次发送（2 分钟内有效）');
    } catch (err) {
      console.error(err);
    } finally {
      savingGuard = false;
      if (lastData) render(lastData, true);
    }
  });

  document.getElementById('optimal-preset-btn')?.addEventListener('click', () => {
    void updateGuard({ applyOptimalPreset: true });
  });

  document.getElementById('extreme-99-btn')?.addEventListener('click', () => {
    void updateGuard({ applyExtreme99Preset: true });
  });

  rootEl.querySelectorAll<HTMLButtonElement>('[data-guard-bool]').forEach((el) => {
    el.addEventListener('click', () => {
      void updateGuard({ [el.dataset.guardBool!]: el.dataset.next === 'true' });
    });
  });

  rootEl.querySelectorAll<HTMLButtonElement>('[data-dart-bool]').forEach((el) => {
    el.addEventListener('click', () => {
      void updateGuard({ [el.dataset.dartBool!]: el.dataset.next === 'true' });
    });
  });

  rootEl.querySelectorAll<HTMLButtonElement>('[data-dart-strict]').forEach((el) => {
    el.addEventListener('click', () => {
      void updateGuard({ readGuardMode: el.dataset.next === 'true' ? 'strict' : 'soft' });
    });
  });

  rootEl.querySelectorAll<HTMLButtonElement>('[data-min-tokens]').forEach((el) => {
    el.addEventListener('click', () => {
      void updateGuard({ minTokens: Number(el.dataset.minTokens) });
    });
  });

  rootEl.querySelectorAll<HTMLButtonElement>('[data-keepalive-interval]').forEach((el) => {
    el.addEventListener('click', () => {
      void updateGuard({ ttlKeepaliveIntervalSec: Number(el.dataset.keepaliveInterval) });
    });
  });

  rootEl.querySelectorAll<HTMLButtonElement>('[data-keepalive-max]').forEach((el) => {
    el.addEventListener('click', () => {
      void updateGuard({ ttlKeepaliveMaxCount: Number(el.dataset.keepaliveMax) });
    });
  });

  rootEl.querySelectorAll<HTMLButtonElement>('[data-slim-action]').forEach((el) => {
    el.addEventListener('click', () => {
      const action = el.dataset.slimAction;
      if (action) void runSlimAction(action);
    });
  });

  document.getElementById('wf-main-toggle-btn')?.addEventListener('click', () => {
    if (!lastData?.workflow) return;
    void runWorkflowTool('toggle_conversation_workflow', {
      enabled: !lastData.workflow.enabled,
    });
  });

  document.getElementById('wf-quick-stage-btn')?.addEventListener('click', () => {
    if (!lastData?.workflow) return;
    const nextStage = lastData.workflow.stage === 'execute' ? 'plan_gate' : 'execute';
    void runWorkflowTool('set_conversation_workflow_stage', { stage: nextStage });
  });

  document.getElementById('wf-default-chk')?.addEventListener('change', (ev) => {
    const checked = (ev.target as HTMLInputElement)?.checked;
    void runWorkflowTool('toggle_default_workflow', { enabled: Boolean(checked) });
  });

  document.getElementById('adv-main-toggle-btn')?.addEventListener('click', () => {
    if (!lastData?.advisor) return;
    void runWorkflowTool('toggle_advisor_mode', {
      enabled: !lastData.advisor.enabled,
    });
  });

  document.getElementById('adv-default-chk')?.addEventListener('change', (ev) => {
    const checked = (ev.target as HTMLInputElement)?.checked;
    void runWorkflowTool('toggle_default_advisor', { enabled: Boolean(checked) });
  });

  rootEl.querySelectorAll<HTMLButtonElement>('[data-iter-rounds]').forEach((el) => {
    el.addEventListener('click', () => {
      const n = Number(el.dataset.iterRounds);
      if (n >= 1 && n <= 3 && n !== autoIterateRounds) {
        autoIterateRounds = n;
        if (lastData) render(lastData, true);
      }
    });
  });

  document.getElementById('ai-main-toggle-btn')?.addEventListener('click', () => {
    const curEnabled = lastData?.autoIterate?.enabled !== false;
    void runWorkflowTool('toggle_auto_iterate', { enabled: !curEnabled, runningIntent: false });
  });

  document.getElementById('ai-stop-now-btn')?.addEventListener('click', () => {
    void runWorkflowTool('toggle_auto_iterate', { enabled: false, runningIntent: false });
  });

  document.getElementById('auto-iterate-start-btn')?.addEventListener('click', async () => {
    if (Date.now() < autoIterateCooldownUntil) return;
    const rounds = autoIterateRounds;
    const wsHint = lastData?.workspacePath ? `（项目目录：${lastData.workspacePath}）` : '';
    const promptText = `[强化命中 · 自主迭代] 请立即激活「强化命中」内置的 auto-iterate 技能${wsHint}，对当前项目执行 ${rounds} 轮「主 → 子1(暴力强化并验证) → 子2(增加创新机制并验证) → 子3(系统学全面分析·只读) → 子4(全局拆解暴力删改重构并验证) → 主(总结现状与灵活决策)」自主迭代闭环。`;
    autoIterateCooldownUntil = Date.now() + 6000;
    await runWorkflowTool('toggle_auto_iterate', { enabled: true, runningIntent: true, rounds });
    try {
      if (canSendHostMessage) {
        await app.sendMessage({
          role: 'user',
          content: [{ type: 'text', text: promptText }],
        });
        setToast(`已启动 ${rounds} 轮自主迭代（随时可点右上角关闭/停止）`);
      } else {
        const res = await app.callServerTool({
          name: 'copy_compact_command',
          arguments: { text: promptText, rawText: true },
        });
        const ok = Boolean((res?.structuredContent as { copied?: boolean } | undefined)?.copied);
        setToast(ok ? `已复制 ${rounds} 轮自主迭代启动词，直接粘贴发送即可` : '请切回对话侧边栏点击启动迭代');
      }
    } catch (err) {
      console.error('auto-iterate launch failed:', err);
      autoIterateCooldownUntil = 0;
      setToast('启动失败，请重试');
    }
    if (lastData) render(lastData, true);
  });
}

async function runWorkflowTool(toolName: string, extraArgs: Record<string, unknown>): Promise<void> {
  if (savingGuard) return;
  savingGuard = true;
  stateMutationSeq += 1;
  if (lastData) render(lastData, true);
  try {
    const res = await app.callServerTool({
      name: toolName,
      arguments: {
        ...extraArgs,
        ...(pinnedUrlConvId
          ? { conversationId: pinnedUrlConvId }
          : lastData?.conversationId
          ? { conversationId: lastData.conversationId }
          : {}),
        prevConversationId: lastData?.conversationId || '',
      },
    });
    if (res?.structuredContent) {
      const sc = res.structuredContent as unknown as LiveSnapshot & { actionMessage?: string };
      if (sc.actionMessage) {
        toastMsg = sc.actionMessage;
      }
      render(sc, true, false);
    }
  } catch (err) {
    toastMsg = `操作失败: ${err instanceof Error ? err.message : String(err)}`;
    if (lastData) render(lastData, true);
  } finally {
    savingGuard = false;
    if (lastData) render(lastData, true);
  }
}

async function runSlimAction(action: string): Promise<void> {
  if (savingGuard) return;
  savingGuard = true;
  stateMutationSeq += 1;
  if (lastData) render(lastData, true);
  try {
    const res = await app.callServerTool({
      name: 'manage_token_slimmer',
      arguments: {
        action,
        ...(pinnedUrlConvId ? { conversationId: pinnedUrlConvId } : {}),
        prevConversationId: lastData?.conversationId || '',
      },
    });
    if (res?.structuredContent) {
      const sc = res.structuredContent as unknown as LiveSnapshot;
      if (sc.actionMessage) setToast(sc.actionMessage);
      render(sc, true, true);
    }
  } catch (err) {
    console.error('Failed to run disk skills action:', err);
  } finally {
    savingGuard = false;
    if (lastData) render(lastData, true);
  }
}

async function updateGuard(patch: Record<string, unknown>): Promise<void> {
  if (savingGuard) return;
  savingGuard = true;
  stateMutationSeq += 1;
  if (lastData) render(lastData, true);
  try {
    const res = await app.callServerTool({
      name: 'update_cache_guard_config',
      arguments: {
        ...(pinnedUrlConvId ? { conversationId: pinnedUrlConvId } : {}),
        prevConversationId: lastData?.conversationId || '',
        ...patch,
      },
    });
    if (res?.structuredContent) {
      setToast('✅ 配置已写入磁盘并同步 SQLite', 2500);
      render(res.structuredContent as unknown as LiveSnapshot, true, true);
    }
  } catch (err) {
    console.error('Failed to update cache guard config:', err);
  } finally {
    savingGuard = false;
    if (lastData) render(lastData, true);
  }
}

async function pollOnce(manual = false): Promise<void> {
  if (polling || savingGuard) return;
  polling = true;
  const reqSeq = stateMutationSeq;
  const btn = document.getElementById('refresh-btn') as HTMLButtonElement | null;
  if (manual && btn) {
    btn.disabled = true;
    btn.textContent = '刷新中';
  }
  try {
    const res = await app.callServerTool({
      name: 'get_model_roles',
      arguments: {
        ...(pinnedUrlConvId ? { conversationId: pinnedUrlConvId } : {}),
        prevConversationId: lastData?.conversationId || '',
      },
    });
    if (reqSeq !== stateMutationSeq || savingGuard) return;
    if (res?.structuredContent) {
      render(res.structuredContent as unknown as LiveSnapshot, manual, true);
    }
  } catch (err) {
    console.error('Failed to poll live telemetry:', err);
  } finally {
    polling = false;
    const latestBtn = document.getElementById('refresh-btn') as HTMLButtonElement | null;
    if (latestBtn) {
      latestBtn.disabled = false;
      latestBtn.textContent = '刷新';
    }
  }
}

function startPolling(): void {
  if (pollTimer !== null) window.clearInterval(pollTimer);
  pollTimer = window.setInterval(() => {
    void pollOnce(false);
  }, 800);

  if (tickTimer !== null) window.clearInterval(tickTimer);
  tickTimer = window.setInterval(() => {
    updateLiveTickDom();
  }, 1000);
}

app.ontoolinput = () => {
  if (!lastData) renderLoading();
};

app.ontoolresult = (result) => {
  if (result?.structuredContent) {
    render(result.structuredContent as unknown as LiveSnapshot, true, true);
  } else if (!lastData) {
    void pollOnce(false);
  }
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

async function init(): Promise<void> {
  renderLoading();
  await app.connect();
  const caps = app.getHostCapabilities() as Record<string, unknown> | undefined;
  canSendHostMessage = Boolean(caps?.message);
  const ctx = app.getHostContext() as Record<string, unknown> | undefined;
  if (ctx?.theme) applyDocumentTheme(ctx.theme as 'light' | 'dark');
  if ((ctx?.styles as { variables?: Record<string, string> } | undefined)?.variables) {
    applyHostStyleVariables((ctx!.styles as { variables: Record<string, string> }).variables);
  }
  await new Promise((r) => window.setTimeout(r, 60));
  if (!lastData) {
    await pollOnce(false);
  }
  startPolling();
}

init().catch((err) => {
  console.error('MCP App init failed:', err);
  renderLoading('连接插件服务失败，请尝试重新打开面板。');
});
