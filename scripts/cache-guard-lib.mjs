import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let _DatabaseSync = null;
let _sqliteWarnSuppressed = false;
function getDatabaseSync() {
  if (_DatabaseSync) return _DatabaseSync;
  if (!_sqliteWarnSuppressed) {
    _sqliteWarnSuppressed = true;
    try {
      const origEmit = process.emitWarning.bind(process);
      process.emitWarning = (warning, ...args) => {
        const msg = typeof warning === 'string' ? warning : String(warning?.message || '');
        const type = typeof args[0] === 'string' ? args[0] : args[0]?.type || warning?.name || '';
        if (/ExperimentalWarning/i.test(String(type)) && /sqlite/i.test(msg)) return;
        return origEmit(warning, ...args);
      };
    } catch {}
  }
  const req = createRequire(import.meta.url);
  _DatabaseSync = req('node:sqlite').DatabaseSync;
  return _DatabaseSync;
}

export function formatBytesExact(bytes) {
  const b = Math.max(0, Math.floor(Number(bytes) || 0));
  if (b >= 1048576) return `${(b / 1048576).toFixed(2)} MB`;
  if (b >= 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${b} B`;
}

export function formatTokensExact(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return '0';
  return String(Math.round(v));
}

export function formatTimeHMS(tsMs) {
  const n = Number(tsMs);
  if (!Number.isFinite(n) || n <= 0) return '';
  const d = new Date(n);
  const hh = d.getHours();
  const mm = d.getMinutes();
  const ss = d.getSeconds();
  return `${hh < 10 ? '0' : ''}${hh}:${mm < 10 ? '0' : ''}${mm}:${ss < 10 ? '0' : ''}${ss}`;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PLUGIN_ROOT = path.resolve(__dirname, '..');

export const DEFAULT_GUARD_CONFIG = Object.freeze({
  enabled: false,
  minTokens: 180000,
  ttlSec: 300,
  blockModelSwitch: true,
  doubleSendWindowSec: 180,
  autoCopyCompactOnBlock: true,
  compactWarnTokens: 180000,
  autoLosslessCompactEnabled: true,
  inlineCompactRemindEnabled: true,
  smartReadCapEnabled: true,
  smartReadCapLines: 260,
  blockJunkFileReads: true,
  defaultWorkflowEnabled: false,
  defaultAdvisorEnabled: false,
});

export function stripLosslessCompactWrapper(rawText) {
  let s = String(rawText || '')
    .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, '')
    .replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/gi, '')
    .replace(/<USER_REQUEST>|<\/USER_REQUEST>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Unwrap arbitrarily deep nested "/compact 【无损压缩...】必须精确保留：1)核心目标与约束：..." shells
  for (let i = 0; i < 12; i++) {
    const before = s;
    s = s.replace(/^\/compact\b\s*/i, '').trim();
    if (/^【无损压缩[^】]*】/.test(s)) {
      const m = s.match(/1\)\s*核心目标与约束[：:]\s*([\s\S]*)$/);
      if (m) {
        s = m[1].trim();
      } else {
        s = s.replace(/^【无损压缩[^】]*】(?:必须精确保留[：:])?\s*/, '').trim();
      }
      s = s.split(/[；;]\s*2\)\s*关键文件/)[0].trim();
      s = s.split(/。\s*直接丢弃[：:]/)[0].trim();
    }
    if (s === before) break;
  }

  s = s.replace(/^当前用户核心目标、全部硬性约束与偏好$/g, '').trim();
  if (s.includes('[agy-dart TTL保活')) return '';
  return s;
}

export function buildCompactCommand(promptText) {
  let clean = stripLosslessCompactWrapper(promptText);
  if (!clean) return '/compact 继续';
  if (clean.length > 3500) {
    clean = clean.slice(0, 3500).trim();
  }
  return `/compact ${clean}`;
}

export function copyTextToClipboard(text) {
  const value = String(text || '');
  if (!value) return false;
  try {
    if (process.platform === 'win32') {
      execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          '[Console]::InputEncoding = [System.Text.Encoding]::UTF8; $t = [Console]::In.ReadToEnd(); Set-Clipboard -Value $t',
        ],
        {
          input: value,
          encoding: 'utf8',
          timeout: 2500,
          stdio: ['pipe', 'ignore', 'ignore'],
          windowsHide: true,
        },
      );
      return true;
    }
    if (process.platform === 'darwin') {
      execFileSync('pbcopy', [], { input: value, encoding: 'utf8', timeout: 2000, stdio: ['pipe', 'ignore', 'ignore'] });
      return true;
    }
    const linuxClipCmds = [
      ['wl-copy', []],
      ['xclip', ['-selection', 'clipboard']],
      ['xsel', ['--clipboard', '--input']],
    ];
    for (const [bin, binArgs] of linuxClipCmds) {
      try {
        execFileSync(bin, binArgs, {
          input: value,
          encoding: 'utf8',
          timeout: 2000,
          stdio: ['pipe', 'ignore', 'ignore'],
        });
        return true;
      } catch {
        // try next clipboard utility
      }
    }
    return false;
  } catch {
    return false;
  }
}

export function parseWorkspaceUriToPath(rawUri) {
  const s = String(rawUri || '').trim();
  if (!s) return '';
  if (/^file:\/\//i.test(s)) {
    try {
      return fileURLToPath(s);
    } catch {
      const stripped = decodeURIComponent(s.replace(/^file:\/\//i, ''));
      if (process.platform === 'win32') {
        return stripped.replace(/^\/+([A-Za-z]:)/, '$1').replace(/\//g, '\\');
      }
      return stripped.startsWith('/') ? stripped : `/${stripped}`;
    }
  }
  return s;
}

function parseCliDataDir() {
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith('--data_dir=')) {
      const val = arg.slice('--data_dir='.length).trim();
      if (val && !val.includes('${PLUGIN_DATA}')) return val;
    }
  }
  return '';
}

export function getStateDir() {
  const cliDir = parseCliDataDir();
  const envDir =
    process.env.PLUGIN_DATA && !process.env.PLUGIN_DATA.includes('${PLUGIN_DATA}')
      ? process.env.PLUGIN_DATA
      : '';
  const defaultPluginData = path.join(
    os.homedir(),
    '.gemini',
    'antigravity',
    'plugin_data',
    'model-roles-panel',
  );
  const dir = cliDir || envDir || defaultPluginData;
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function resolveCompactTranscriptPath(transcriptPath) {
  if (!transcriptPath) return transcriptPath;
  if (path.basename(transcriptPath).toLowerCase() === 'transcript_full.jsonl') {
    const compact = path.join(path.dirname(transcriptPath), 'transcript.jsonl');
    try {
      if (fs.existsSync(compact) && fs.statSync(compact).size > 0) {
        return compact;
      }
    } catch {
      // ignore
    }
  }
  return transcriptPath;
}

export function getGuardConfigPath() {
  return path.join(getStateDir(), 'cache-guard.json');
}

export function getGuardStatsPath() {
  return path.join(getStateDir(), 'guard-stats.json');
}

export function getGuardBypassPath() {
  return path.join(getStateDir(), 'guard-bypass.json');
}

export function getCompactRemindStatePath() {
  return path.join(getStateDir(), 'compact-remind-state.json');
}

export function getBaselinePath() {
  return path.join(getStateDir(), 'cache-baseline.json');
}

export function getAgyDartConfigPath() {
  return path.join(os.homedir(), '.agy-dart', 'config.json');
}

export function getAgyDartDbPath() {
  return path.join(os.homedir(), '.agy-dart', 'context.db');
}

export function readAgyDartPluginMeta() {
  const pluginDir = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'agy-dart');
  const manifestPath = path.join(pluginDir, 'plugin.json');
  let installed = false;
  let version = '';
  try {
    if (fs.existsSync(manifestPath)) {
      const pj = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      installed = true;
      version = pj.version ? (String(pj.version).startsWith('v') ? String(pj.version) : `v${pj.version}`) : '已安装';
    }
  } catch {
    installed = fs.existsSync(pluginDir);
  }
  return {
    installed,
    version,
    dbConnected: fs.existsSync(getAgyDartDbPath()),
    configConnected: fs.existsSync(getAgyDartConfigPath()),
  };
}

export function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const payload = JSON.stringify(data, null, 2) + '\n';
  const tmp = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  try {
    fs.writeFileSync(tmp, payload, 'utf8');
    fs.renameSync(tmp, filePath);
  } catch {
    try {
      fs.writeFileSync(filePath, payload, 'utf8');
    } finally {
      try {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      } catch {
        // ignore
      }
    }
  }
}

export function readGuardConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(getGuardConfigPath(), 'utf8'));
    return {
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_GUARD_CONFIG.enabled,
      minTokens: Number.isFinite(Number(raw.minTokens)) && Number(raw.minTokens) >= 4000
        ? Math.floor(Number(raw.minTokens))
        : DEFAULT_GUARD_CONFIG.minTokens,
      ttlSec: Number.isFinite(Number(raw.ttlSec)) && Number(raw.ttlSec) >= 60
        ? Math.floor(Number(raw.ttlSec))
        : DEFAULT_GUARD_CONFIG.ttlSec,
      blockModelSwitch: typeof raw.blockModelSwitch === 'boolean'
        ? raw.blockModelSwitch
        : DEFAULT_GUARD_CONFIG.blockModelSwitch,
      doubleSendWindowSec: Number.isFinite(Number(raw.doubleSendWindowSec))
        ? Math.floor(Number(raw.doubleSendWindowSec))
        : DEFAULT_GUARD_CONFIG.doubleSendWindowSec,
      autoCopyCompactOnBlock: typeof raw.autoCopyCompactOnBlock === 'boolean'
        ? raw.autoCopyCompactOnBlock
        : DEFAULT_GUARD_CONFIG.autoCopyCompactOnBlock,
      compactWarnTokens:
        Number.isFinite(Number(raw.compactWarnTokens)) && Number(raw.compactWarnTokens) >= 100000
          ? Math.floor(Number(raw.compactWarnTokens))
          : DEFAULT_GUARD_CONFIG.compactWarnTokens,
      autoLosslessCompactEnabled:
        typeof raw.autoLosslessCompactEnabled === 'boolean'
          ? raw.autoLosslessCompactEnabled
          : DEFAULT_GUARD_CONFIG.autoLosslessCompactEnabled,
      inlineCompactRemindEnabled:
        typeof raw.inlineCompactRemindEnabled === 'boolean'
          ? raw.inlineCompactRemindEnabled
          : DEFAULT_GUARD_CONFIG.inlineCompactRemindEnabled,
      smartReadCapEnabled:
        typeof raw.smartReadCapEnabled === 'boolean'
          ? raw.smartReadCapEnabled
          : DEFAULT_GUARD_CONFIG.smartReadCapEnabled,
      smartReadCapLines:
        Number.isFinite(Number(raw.smartReadCapLines)) && Number(raw.smartReadCapLines) >= 80
          ? Math.min(600, Math.floor(Number(raw.smartReadCapLines)))
          : DEFAULT_GUARD_CONFIG.smartReadCapLines,
      blockJunkFileReads:
        typeof raw.blockJunkFileReads === 'boolean'
          ? raw.blockJunkFileReads
          : DEFAULT_GUARD_CONFIG.blockJunkFileReads,
      defaultWorkflowEnabled:
        typeof raw.defaultWorkflowEnabled === 'boolean'
          ? raw.defaultWorkflowEnabled
          : DEFAULT_GUARD_CONFIG.defaultWorkflowEnabled,
      defaultAdvisorEnabled:
        typeof raw.defaultAdvisorEnabled === 'boolean'
          ? raw.defaultAdvisorEnabled
          : DEFAULT_GUARD_CONFIG.defaultAdvisorEnabled,
    };
  } catch {
    return { ...DEFAULT_GUARD_CONFIG };
  }
}

export function saveGuardConfig(patch = {}) {
  const current = readGuardConfig();
  const next = {
    ...current,
    ...(typeof patch.enabled === 'boolean' ? { enabled: patch.enabled } : {}),
    ...(Number.isFinite(Number(patch.minTokens)) && Number(patch.minTokens) >= 4000
      ? { minTokens: Math.floor(Number(patch.minTokens)) }
      : {}),
    ...(Number.isFinite(Number(patch.ttlSec)) && Number(patch.ttlSec) >= 60
      ? { ttlSec: Math.floor(Number(patch.ttlSec)) }
      : {}),
    ...(typeof patch.blockModelSwitch === 'boolean' ? { blockModelSwitch: patch.blockModelSwitch } : {}),
    ...(typeof patch.autoCopyCompactOnBlock === 'boolean'
      ? { autoCopyCompactOnBlock: patch.autoCopyCompactOnBlock }
      : {}),
    ...(Number.isFinite(Number(patch.compactWarnTokens)) && Number(patch.compactWarnTokens) >= 100000
      ? { compactWarnTokens: Math.floor(Number(patch.compactWarnTokens)) }
      : {}),
    ...(typeof patch.autoLosslessCompactEnabled === 'boolean'
      ? { autoLosslessCompactEnabled: patch.autoLosslessCompactEnabled }
      : {}),
    ...(typeof patch.inlineCompactRemindEnabled === 'boolean'
      ? { inlineCompactRemindEnabled: patch.inlineCompactRemindEnabled }
      : {}),
    ...(typeof patch.smartReadCapEnabled === 'boolean'
      ? { smartReadCapEnabled: patch.smartReadCapEnabled }
      : {}),
    ...(Number.isFinite(Number(patch.smartReadCapLines)) && Number(patch.smartReadCapLines) >= 80
      ? { smartReadCapLines: Math.min(600, Math.floor(Number(patch.smartReadCapLines))) }
      : {}),
    ...(typeof patch.blockJunkFileReads === 'boolean'
      ? { blockJunkFileReads: patch.blockJunkFileReads }
      : {}),
    ...(typeof patch.defaultWorkflowEnabled === 'boolean'
      ? { defaultWorkflowEnabled: patch.defaultWorkflowEnabled }
      : {}),
    ...(typeof patch.defaultAdvisorEnabled === 'boolean'
      ? { defaultAdvisorEnabled: patch.defaultAdvisorEnabled }
      : {}),
  };
  writeJsonAtomic(getGuardConfigPath(), next);
  return next;
}

export function readGuardStats() {
  try {
    const raw = JSON.parse(fs.readFileSync(getGuardStatsPath(), 'utf8'));
    const recentEvents = Array.isArray(raw.recentEvents) ? raw.recentEvents.slice(0, 8) : [];
    const perConv = raw.perConv && typeof raw.perConv === 'object' ? { ...raw.perConv } : {};
    // Backfill durable perConv from recentEvents for older stats files
    if (Object.keys(perConv).length === 0 && recentEvents.length > 0) {
      for (const e of recentEvents) {
        const k = String(e?.convId || '').slice(0, 8);
        if (!k) continue;
        const prev = perConv[k] || { count: 0, tokens: 0 };
        prev.count += 1;
        prev.tokens += Math.max(0, Math.floor(Number(e?.tokens) || 0));
        perConv[k] = prev;
      }
    }
    return {
      blockedCount: Number(raw.blockedCount) || 0,
      savedRefillTokens: Number(raw.savedRefillTokens) || 0,
      lastBlockedAt: raw.lastBlockedAt || null,
      lastBlockedReason: raw.lastBlockedReason || '',
      lastCompactCmd: typeof raw.lastCompactCmd === 'string' ? raw.lastCompactCmd : '',
      lastCompactAtMs: Number(raw.lastCompactAtMs) || 0,
      perConv,
      recentEvents,
    };
  } catch {
    return {
      blockedCount: 0,
      savedRefillTokens: 0,
      lastBlockedAt: null,
      lastBlockedReason: '',
      lastCompactCmd: '',
      lastCompactAtMs: 0,
      perConv: {},
      recentEvents: [],
    };
  }
}

export function recordBlockedEvent({ convId, tokens, reason, compactCmd = '' }) {
  const stats = readGuardStats();
  const nowStr = formatTimeHMS(Date.now());
  const cleanTokens = Math.max(0, Math.floor(Number(tokens) || 0));
  const shortId = String(convId || '').slice(0, 8);
  stats.blockedCount += 1;
  stats.savedRefillTokens += cleanTokens;
  stats.lastBlockedAt = nowStr;
  stats.lastBlockedReason = reason;
  if (compactCmd) {
    stats.lastCompactCmd = compactCmd;
    stats.lastCompactAtMs = Date.now();
  }
  if (shortId) {
    const prev = stats.perConv[shortId] || { count: 0, tokens: 0 };
    stats.perConv[shortId] = {
      count: (Number(prev.count) || 0) + 1,
      tokens: (Number(prev.tokens) || 0) + cleanTokens,
    };
    const perEntries = Object.entries(stats.perConv);
    if (perEntries.length > 50) {
      perEntries.sort((a, b) => {
        if (a[0] === shortId) return -1;
        if (b[0] === shortId) return 1;
        return (Number(b[1]?.tokens) || 0) - (Number(a[1]?.tokens) || 0);
      });
      stats.perConv = Object.fromEntries(perEntries.slice(0, 50));
    }
  }
  stats.recentEvents = [
    {
      time: nowStr,
      convId: shortId,
      tokens: cleanTokens,
      reason,
    },
    ...(stats.recentEvents || []),
  ].slice(0, 8);
  writeJsonAtomic(getGuardStatsPath(), stats);
  return stats;
}

export function readBypassMap() {
  try {
    const raw = JSON.parse(fs.readFileSync(getGuardBypassPath(), 'utf8'));
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

export function grantOneTimeBypass(conversationId, ttlMs = 120000) {
  const key = conversationId || '__ANY__';
  const map = readBypassMap();
  map[key] = {
    type: 'manual',
    expiresAt: Date.now() + ttlMs,
    grantedAt: Date.now(),
  };
  writeJsonAtomic(getGuardBypassPath(), map);
  return map[key];
}

export function hashPrompt(text) {
  return crypto.createHash('sha1').update(String(text || '').trim()).digest('hex').slice(0, 12);
}

export function checkAndConsumeBypass(conversationId, promptText, doubleSendWindowSec = 180) {
  const now = Date.now();
  const map = readBypassMap();

  // Purge expired entries
  for (const [k, v] of Object.entries(map)) {
    if (!v || (v.expiresAt && v.expiresAt < now)) {
      delete map[k];
    }
  }

  // 1. Check explicit manual bypass for this conversation or global
  for (const key of [conversationId, '__ANY__']) {
    if (key && map[key] && map[key].type === 'manual' && map[key].expiresAt >= now) {
      delete map[key];
      writeJsonAtomic(getGuardBypassPath(), map);
      return { bypassed: true, reason: 'manual_panel_bypass' };
    }
  }

  // 2. Check recent confirmation on this conversation (ANY follow-up message within window passes!)
  const confirmKey = `confirm:${conversationId}`;
  const pending = map[confirmKey];
  if (pending && pending.type === 'pending_confirm' && pending.expiresAt >= now) {
    delete map[confirmKey];
    writeJsonAtomic(getGuardBypassPath(), map);
    return { bypassed: true, reason: 'followup_confirmed' };
  }

  // Record pending confirmation so ANY follow-up message within 180s automatically passes
  map[confirmKey] = {
    type: 'pending_confirm',
    promptHash: hashPrompt(promptText),
    expiresAt: now + doubleSendWindowSec * 1000,
    createdAt: now,
  };
  writeJsonAtomic(getGuardBypassPath(), map);
  return { bypassed: false, reason: null };
}

export function readAgyDartConfig() {
  const cfgPath = getAgyDartConfigPath();
  let raw = {};
  let exists = false;
  try {
    if (fs.existsSync(cfgPath)) {
      raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      exists = true;
    }
  } catch {
    raw = {};
  }
  const stablePrefixOnly = Boolean(raw.stablePrefixOnly);
  const ttlKeepalive = Boolean(raw.ttlKeepalive);
  const ttlKeepaliveMaxCount = Number.isFinite(Number(raw.ttlKeepaliveMaxCount))
    ? Number(raw.ttlKeepaliveMaxCount)
    : 1;
  const ttlKeepaliveIntervalSec = Number.isFinite(Number(raw.ttlKeepaliveIntervalSec))
    ? Math.max(0, Math.floor(Number(raw.ttlKeepaliveIntervalSec)))
    : 0;
  const ttlKeepaliveMinTokens = Number.isFinite(Number(raw.ttlKeepaliveMinTokens))
    ? Math.max(0, Math.floor(Number(raw.ttlKeepaliveMinTokens)))
    : 0;
  const ttlDesktopNotify = Boolean(raw.ttlDesktopNotify);
  const readDedup = raw.readDedup !== false;
  const readDedupMinBytes = Number.isFinite(Number(raw.readDedupMinBytes)) && Number(raw.readDedupMinBytes) > 0
    ? Math.floor(Number(raw.readDedupMinBytes))
    : 4096;
  const diffRead = Boolean(raw.diffRead);
  const readGuardHeadOverwrite = Boolean(raw.readGuardHeadOverwrite);
  const readGuardMode =
    raw.readGuardMode === 'strict' || raw.readGuardMode === 'off' ? raw.readGuardMode : 'soft';
  const maxReadBytes = Number.isFinite(Number(raw.maxReadBytes)) && Number(raw.maxReadBytes) > 0
    ? Math.floor(Number(raw.maxReadBytes))
    : 46080;
  const maxLineRange = Number.isFinite(Number(raw.maxLineRange)) && Number(raw.maxLineRange) > 0
    ? Math.floor(Number(raw.maxLineRange))
    : 800;
  const noiseMaxReadBytes = Number.isFinite(Number(raw.noiseMaxReadBytes)) && Number(raw.noiseMaxReadBytes) > 0
    ? Math.floor(Number(raw.noiseMaxReadBytes))
    : 16384;
  const maxOutputBytes = Number.isFinite(Number(raw.maxOutputBytes)) && Number(raw.maxOutputBytes) > 0
    ? Math.floor(Number(raw.maxOutputBytes))
    : 8100;
  const shellDumpMaxBytes =
    Number.isFinite(Number(raw.shellDumpMaxBytes)) && Number(raw.shellDumpMaxBytes) > 0
      ? Math.floor(Number(raw.shellDumpMaxBytes))
      : 16384;
  const cliFilter = raw.cliFilter !== false;
  const cacheWatch = raw.cacheWatch !== false;
  const isExtreme99Active = Boolean(
    stablePrefixOnly &&
      diffRead &&
      readGuardMode === 'strict' &&
      readGuardHeadOverwrite &&
      maxReadBytes <= 24576 &&
      maxOutputBytes <= 4096 &&
      readDedup &&
      cliFilter,
  );
  return {
    exists,
    path: cfgPath,
    raw,
    stablePrefixOnly,
    ttlKeepalive,
    ttlKeepaliveMaxCount,
    ttlKeepaliveIntervalSec,
    ttlKeepaliveMinTokens,
    ttlDesktopNotify,
    readDedup,
    readDedupMinBytes,
    diffRead,
    readGuardHeadOverwrite,
    readGuardMode,
    maxReadBytes,
    maxLineRange,
    noiseMaxReadBytes,
    maxOutputBytes,
    shellDumpMaxBytes,
    cliFilter,
    cacheWatch,
    cacheTtlSec: Number.isFinite(Number(raw.cacheTtlSec)) && Number(raw.cacheTtlSec) > 0
      ? Number(raw.cacheTtlSec)
      : null,
    toolLoading: raw.toolLoading || 'lazy',
    isExtreme99Active,
  };
}

export function updateAgyDartConfig(patch = {}) {
  const current = readAgyDartConfig();
  const next = { ...current.raw };
  const allowedBool = [
    'stablePrefixOnly',
    'ttlKeepalive',
    'readDedup',
    'cliFilter',
    'cacheWatch',
    'diffRead',
    'readGuardHeadOverwrite',
    'ttlDesktopNotify',
  ];
  for (const k of allowedBool) {
    if (typeof patch[k] === 'boolean') next[k] = patch[k];
  }
  if (patch.ttlKeepalive === true && !(Number(next.ttlKeepaliveMaxCount) > 0) && patch.ttlKeepaliveMaxCount === undefined) {
    next.ttlKeepaliveMaxCount = 2;
  }
  if (Number.isFinite(Number(patch.ttlKeepaliveMaxCount))) {
    const mc = Math.max(0, Math.min(20, Math.floor(Number(patch.ttlKeepaliveMaxCount))));
    next.ttlKeepaliveMaxCount = mc;
    if (mc === 0) next.ttlKeepalive = false;
  }
  if (Number.isFinite(Number(patch.ttlKeepaliveIntervalSec))) {
    const iv = Math.floor(Number(patch.ttlKeepaliveIntervalSec));
    next.ttlKeepaliveIntervalSec = iv <= 0 ? 0 : Math.max(60, Math.min(600, iv));
  }
  if (Number.isFinite(Number(patch.ttlKeepaliveMinTokens))) {
    next.ttlKeepaliveMinTokens = Math.max(0, Math.min(500000, Math.floor(Number(patch.ttlKeepaliveMinTokens))));
  }
  if (Number.isFinite(Number(patch.ttlKeepaliveMinContextPct))) {
    next.ttlKeepaliveMinContextPct = Math.max(0, Math.min(100, Math.floor(Number(patch.ttlKeepaliveMinContextPct))));
  }
  if (patch.readGuardMode === 'strict' || patch.readGuardMode === 'soft' || patch.readGuardMode === 'off') {
    next.readGuardMode = patch.readGuardMode;
  }
  if (Number.isFinite(Number(patch.maxReadBytes))) {
    next.maxReadBytes = Math.max(4096, Math.min(46080, Math.floor(Number(patch.maxReadBytes))));
  }
  if (Number.isFinite(Number(patch.maxLineRange))) {
    next.maxLineRange = Math.max(80, Math.min(800, Math.floor(Number(patch.maxLineRange))));
  }
  if (Number.isFinite(Number(patch.maxOutputBytes))) {
    next.maxOutputBytes = Math.max(1024, Math.min(32768, Math.floor(Number(patch.maxOutputBytes))));
  }
  if (Number.isFinite(Number(patch.shellDumpMaxBytes))) {
    next.shellDumpMaxBytes = Math.max(2048, Math.min(65536, Math.floor(Number(patch.shellDumpMaxBytes))));
  }
  if (Number.isFinite(Number(patch.readDedupMinBytes))) {
    next.readDedupMinBytes = Math.max(256, Math.min(16384, Math.floor(Number(patch.readDedupMinBytes))));
  }
  if (patch.applyExtreme99Preset) {
    next.toolLoading = next.toolLoading || 'lazy';
    next.stablePrefixOnly = true;
    next.readDedup = true;
    next.readDedupMinBytes = 1024;
    next.diffRead = true;
    next.readGuardHeadOverwrite = true;
    next.readGuardMode = 'strict';
    next.maxReadBytes = 24576;
    next.maxLineRange = 280;
    next.noiseMaxReadBytes = 6144;
    next.maxOutputBytes = 3200;
    next.shellDumpMaxBytes = 4096;
    next.cliFilter = true;
    next.cacheWatch = true;
    next.ttlDesktopNotify = false;
    next.ttlKeepalive = false;
    next.ttlKeepaliveIntervalSec = 0;
    next.ttlKeepaliveMaxCount = 0;
    next.ttlKeepaliveLeadSec = 90;
    next.ttlKeepaliveMinRemainSec = 15;
    next.ttlKeepaliveMinContextPct = 10;
    next.ttlKeepaliveMinTokens = 50000;
    next.uiLang = 'zh';
  } else if (patch.applyOptimalPreset) {
    next.toolLoading = next.toolLoading || 'lazy';
    next.stablePrefixOnly = true;
    next.readDedup = true;
    next.readDedupMinBytes = 4096;
    next.diffRead = false;
    next.readGuardHeadOverwrite = true;
    next.readGuardMode = 'soft';
    next.maxReadBytes = 36864;
    next.maxLineRange = 600;
    next.noiseMaxReadBytes = 16384;
    next.maxOutputBytes = 8100;
    next.shellDumpMaxBytes = 16384;
    next.cliFilter = true;
    next.cacheWatch = true;
    next.ttlDesktopNotify = false;
    next.ttlKeepalive = false;
    next.ttlKeepaliveIntervalSec = 0;
    next.ttlKeepaliveMaxCount = 0;
    next.ttlKeepaliveLeadSec = 60;
    next.ttlKeepaliveMinRemainSec = 15;
    next.ttlKeepaliveMinContextPct = 10;
    next.ttlKeepaliveMinTokens = 50000;
    next.uiLang = 'zh';
  }
  writeJsonAtomic(current.path, next);
  return readAgyDartConfig();
}

export async function syncAgyDartSqliteMeta(dartCfg = null) {
  const dbPath = getAgyDartDbPath();
  if (!fs.existsSync(dbPath)) return { synced: false, reason: 'db_missing' };
  const cfg = dartCfg || readAgyDartConfig();
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(dbPath, { open: true });
    try {
      db.exec('PRAGMA busy_timeout = 3000;');
      const upsert = db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
      const effMax = cfg.ttlKeepalive ? Math.max(1, Math.min(20, Math.floor(cfg.ttlKeepaliveMaxCount || 1))) : 0;
      upsert.run('cache:ttl_keepalive_global_max_count', String(effMax));
      if (effMax >= 1) {
        upsert.run('cache:ttl_keepalive_last_nonzero_max', String(effMax));
      } else {
        // Disable per-conversation keepalive overrides so no open window keeps sending background OK pings
        const stateRows = db
          .prepare("SELECT key, value FROM meta WHERE key LIKE 'cache:ttl_keepalive_state:%'")
          .all();
        for (const r of stateRows || []) {
          try {
            const stObj = JSON.parse(String(r.value || '{}'));
            if (stObj && (stObj.enabled === true || stObj.pendingAck === true || Number(stObj.maxCount) > 0)) {
              stObj.enabled = false;
              stObj.maxCount = 0;
              stObj.pendingAck = false;
              upsert.run(r.key, JSON.stringify(stObj));
            }
          } catch {}
        }
      }
      upsert.run(
        'cache:ttl_keepalive_global_interval_sec',
        String(Math.max(0, Math.floor(cfg.ttlKeepaliveIntervalSec || 0))),
      );
      const minPct = Number.isFinite(Number(cfg.raw?.ttlKeepaliveMinContextPct))
        ? Math.max(0, Math.min(100, Math.floor(Number(cfg.raw.ttlKeepaliveMinContextPct))))
        : 4;
      upsert.run('cache:ttl_keepalive_min_context_pct', String(minPct));
      upsert.run('cache:ttl_desktop_notify', cfg.ttlDesktopNotify ? 'true' : 'false');
      return {
        synced: true,
        effMax,
        intervalSec: cfg.ttlKeepaliveIntervalSec || 0,
        minPct,
        ttlDesktopNotify: Boolean(cfg.ttlDesktopNotify),
      };
    } finally {
      db.close();
    }
  } catch (err) {
    return { synced: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

export async function readAgyDartKeepaliveState(conversationId) {
  if (!conversationId) return null;
  const dbPath = getAgyDartDbPath();
  if (!fs.existsSync(dbPath)) return null;
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(dbPath, { open: true, readOnly: true });
    try {
      const row = db
        .prepare('SELECT value FROM meta WHERE key = ?')
        .get(`cache:ttl_keepalive_state:${conversationId}`);
      if (!row || !row.value) return null;
      return JSON.parse(row.value);
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

const LOSS_META = [
  { key: 'coldTtl', label: '冷 TTL 过期', controllable: true },
  { key: 'replicaJitter', label: '服务端副本抖动', controllable: false },
  { key: 'steadyDelta', label: '工具/读取新增', controllable: true },
  { key: 'modelSwitch', label: '切模型重填', controllable: true },
  { key: 'startupCompact', label: '首轮/压缩重建', controllable: true },
];

function createLossBuckets() {
  const map = {};
  for (const m of LOSS_META) {
    map[m.key] = { turns: 0, uncachedTokens: 0 };
  }
  return map;
}

function finalizeLossBreakdown(buckets, totalTokens, totalUncached) {
  return LOSS_META.map((m) => {
    const b = buckets[m.key] || { turns: 0, uncachedTokens: 0 };
    return {
      key: m.key,
      label: m.label,
      controllable: m.controllable,
      turns: b.turns,
      uncachedTokens: b.uncachedTokens,
      ppLost: totalTokens > 0 ? Math.round((b.uncachedTokens / totalTokens) * 1000) / 10 : 0,
      sharePct: totalUncached > 0 ? Math.round((b.uncachedTokens / totalUncached) * 1000) / 10 : 0,
    };
  });
}

function computeMedian(arr) {
  if (!arr || arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  return Math.round(sorted[Math.floor(sorted.length / 2)]);
}

function classifyCacheTurn({ prev, turnIdx, hadCheckpoint, ts, model, inp, cached, total }) {
  const rate = total > 0 ? cached / total : 0;
  const gapSec = prev && prev.ts && Number.isFinite(ts) ? (ts - prev.ts) / 1000 : 0;
  const isCompact =
    hadCheckpoint || Boolean(prev && prev.total > 40000 && total < prev.total * 0.65);

  if (!prev || turnIdx === 0 || isCompact) {
    return 'startupCompact';
  }
  if (prev.model && model && prev.model !== model && rate < 0.92) {
    return 'modelSwitch';
  }
  if ((gapSec > 240 && rate < 0.92) || (gapSec > 120 && cached === 0 && prev.total >= 10000)) {
    return 'coldTtl';
  }
  if (gapSec >= 0 && gapSec <= 120 && cached === 0 && prev.total >= 10000) {
    return 'replicaJitter';
  }
  return 'steadyDelta';
}

export function inspectTranscriptCacheTail(transcriptPath, tailBytes = 524288) {
  const effectivePath = resolveCompactTranscriptPath(transcriptPath);
  const emptyRes = {
    hasData: false,
    lastModel: null,
    lastTsMs: null,
    totalContextTokens: 0,
    lastInputTokens: 0,
    lastCacheReadTokens: 0,
    lastHitRatePct: 0,
    recentHitRatePct: 0,
    sessionWeightedHitRatePct: 0,
    sessionWarmSteadyHitRatePct: 0,
    sessionWarmSteadyTurns: 0,
    sessionGe95RatioPct: 0,
    sessionGe98RatioPct: 0,
    sessionGe99RatioPct: 0,
    sessionColdDrops: 0,
    sessionReplicaDrops: 0,
    sessionModelSwitches: 0,
    sessionMedianSteadyDelta: 0,
    sessionLossBreakdown: finalizeLossBreakdown(createLossBuckets(), 0, 0),
    sessionTotalLossPp: 0,
    sessionTotalUncachedTokens: 0,
    recentTurnBars: [],
    sampleTurns: 0,
  };
  if (!effectivePath || !fs.existsSync(effectivePath)) {
    return emptyRes;
  }

  try {
    const stat = fs.statSync(effectivePath);
    const readLen = Math.min(stat.size, tailBytes);
    const startPos = Math.max(0, stat.size - readLen);
    const fd = fs.openSync(effectivePath, 'r');
    let chunk = '';
    try {
      const buf = Buffer.alloc(readLen);
      fs.readSync(fd, buf, 0, readLen, startPos);
      chunk = buf.toString('utf8');
    } finally {
      fs.closeSync(fd);
    }

    const lines = chunk.split(/\r?\n/);
    if (startPos > 0) lines.shift(); // drop partial first line

    let lastModel = null;
    let lastTsMs = null;
    let lastInputTokens = 0;
    let lastCacheReadTokens = 0;
    let totalContextTokens = 0;
    let lastHitRatePct = 0;
    let lastUserHitRatePct = null;
    let lastTurnIsColdWakeup = false;
    let sumTotal = 0;
    let sumCached = 0;
    let sumUncached = 0;
    let warmTotal = 0;
    let warmCached = 0;
    let warmTurns = 0;
    let turnCount = 0;
    let ge95Count = 0;
    let ge98Count = 0;
    let ge99Count = 0;
    let coldDrops = 0;
    let replicaDrops = 0;
    let modelSwitches = 0;
    let prev = null;
    let hadCheckpoint = false;
    let inKeepalivePing = false;
    const steadyDeltas = [];
    const lossBuckets = createLossBuckets();
    const recentRates = [];
    const turnBars = [];

    for (const line of lines) {
      if (!line) continue;
      if (line.includes('"USER_INPUT"')) {
        inKeepalivePing = false;
      }
      if (line.includes('agy-dart TTL')) {
        inKeepalivePing = true;
      }
      if (line.includes('CHECKPOINT') || line.includes('CONTEXT_SUMMARY')) {
        hadCheckpoint = true;
      }
      if (!line.includes('PLANNER_RESPONSE')) continue;
      let obj;
      try {
        obj = JSON.parse(line);
      } catch {
        continue;
      }
      if (obj.type !== 'PLANNER_RESPONSE') continue;

      const ts = obj.created_at ? Date.parse(obj.created_at) : NaN;
      const inp = Number(obj.input_tokens) || 0;
      const cached = Number(obj.cache_read_tokens) || 0;
      const total = inp + cached;
      const model = obj.model ? String(obj.model) : lastModel;

      if (Number.isFinite(ts)) lastTsMs = ts;
      if (obj.model) lastModel = String(obj.model);
      if (total > 0) {
        const rate = cached / total;
        const ratePct = Math.round(rate * 1000) / 10;
        const cat = classifyCacheTurn({
          prev,
          turnIdx: startPos > 0 ? turnCount + 1 : turnCount,
          hadCheckpoint,
          ts,
          model,
          inp,
          cached,
          total,
        });
        const isSwitch = cat === 'modelSwitch';
        const isCold = cat === 'coldTtl';
        const isReplica = cat === 'replicaJitter';

        totalContextTokens = total;
        lastInputTokens = inp;
        lastCacheReadTokens = cached;

        // Do not let a failed background keepalive OK ping overwrite the user's real turn hit rate
        const isFailedBackgroundPing = inKeepalivePing && rate < 0.5;
        if (!isFailedBackgroundPing) {
          if (isSwitch) modelSwitches += 1;
          if (isCold) coldDrops += 1;
          if (isReplica) replicaDrops += 1;

          lossBuckets[cat].turns += 1;
          lossBuckets[cat].uncachedTokens += inp;

          if (cat === 'steadyDelta') {
            warmTotal += total;
            warmCached += cached;
            warmTurns += 1;
            steadyDeltas.push(inp);
          }

          lastHitRatePct = ratePct;
          if (!inKeepalivePing) {
            lastUserHitRatePct = ratePct;
            lastTurnIsColdWakeup = (cat === 'coldTtl' || cat === 'startupCompact') && rate < 0.2;
          }
          sumTotal += total;
          sumCached += cached;
          sumUncached += inp;
          turnCount += 1;
          if (rate >= 0.95) ge95Count += 1;
          if (rate >= 0.98) ge98Count += 1;
          if (rate >= 0.99) ge99Count += 1;
          recentRates.push(rate * 100);
          turnBars.push({
            ratePct,
            coldDrop: isCold,
            replicaDrop: isReplica,
            modelSwitch: isSwitch,
            tokens: total,
          });
        }
        prev = { ts: Number.isFinite(ts) ? ts : 0, model, total, cached, inp };
        hadCheckpoint = false;
        inKeepalivePing = false;
      }
    }
    if (lastUserHitRatePct !== null) {
      lastHitRatePct = lastUserHitRatePct;
    }

    const lastN = recentRates.slice(-10);
    const recentHitRatePct =
      lastN.length > 0
        ? Math.round((lastN.reduce((a, b) => a + b, 0) / lastN.length) * 10) / 10
        : 0;
    const sessionWeightedHitRatePct =
      sumTotal > 0 ? Math.round((sumCached / sumTotal) * 1000) / 10 : 0;
    const sessionWarmSteadyHitRatePct =
      warmTotal > 0 ? Math.round((warmCached / warmTotal) * 1000) / 10 : sessionWeightedHitRatePct;
    const sessionGe95RatioPct =
      turnCount > 0 ? Math.round((ge95Count / turnCount) * 1000) / 10 : 0;
    const sessionGe98RatioPct =
      turnCount > 0 ? Math.round((ge98Count / turnCount) * 1000) / 10 : 0;
    const sessionGe99RatioPct =
      turnCount > 0 ? Math.round((ge99Count / turnCount) * 1000) / 10 : 0;

    const hasData = lastTsMs !== null && totalContextTokens > 0;
    if (!hasData && stat.size > readLen && tailBytes < 1572864) {
      return inspectTranscriptCacheTail(effectivePath, 1572864);
    }

    return {
      hasData,
      lastModel,
      lastTsMs,
      totalContextTokens,
      lastInputTokens,
      lastCacheReadTokens,
      lastHitRatePct,
      lastTurnIsColdWakeup,
      recentHitRatePct,
      sessionWeightedHitRatePct,
      sessionWarmSteadyHitRatePct,
      sessionWarmSteadyTurns: warmTurns,
      sessionGe95RatioPct,
      sessionGe98RatioPct,
      sessionGe99RatioPct,
      sessionColdDrops: coldDrops,
      sessionReplicaDrops: replicaDrops,
      sessionModelSwitches: modelSwitches,
      sessionMedianSteadyDelta: computeMedian(steadyDeltas),
      sessionLossBreakdown: finalizeLossBreakdown(lossBuckets, sumTotal, sumUncached),
      sessionTotalLossPp: sumTotal > 0 ? Math.round((sumUncached / sumTotal) * 1000) / 10 : 0,
      sessionTotalUncachedTokens: sumUncached,
      recentTurnBars: turnBars.slice(-16),
      sampleTurns: lastN.length,
    };
  } catch {
    return emptyRes;
  }
}

// ============================================================================
// Millisecond-Accurate Active Viewed Conversation Tracker (annotations/*.pbtxt)
// ============================================================================

const _annFileCache = new Map();
const _topLevelConvCache = new Map();
let _lastBurstStamp = '';

function unescapePbtxtString(raw) {
  if (!raw || !raw.includes('\\')) return raw;
  const bytes = [];
  for (let i = 0; i < raw.length; i += 1) {
    if (raw[i] === '\\' && i + 1 < raw.length) {
      const c1 = raw[i + 1];
      if (c1 >= '0' && c1 <= '7') {
        let oct = c1;
        let step = 1;
        if (i + 2 < raw.length && raw[i + 2] >= '0' && raw[i + 2] <= '7') {
          oct += raw[i + 2];
          step += 1;
          if (i + 3 < raw.length && raw[i + 3] >= '0' && raw[i + 3] <= '7') {
            oct += raw[i + 3];
            step += 1;
          }
        }
        bytes.push(parseInt(oct, 8));
        i += step;
        continue;
      }
      if (c1 === 'n') { bytes.push(10); i += 1; continue; }
      if (c1 === 't') { bytes.push(9); i += 1; continue; }
      if (c1 === 'r') { bytes.push(13); i += 1; continue; }
      bytes.push(...Buffer.from(c1, 'utf8'));
      i += 1;
      continue;
    }
    bytes.push(...Buffer.from(raw[i], 'utf8'));
  }
  return Buffer.from(bytes).toString('utf8');
}

function parsePbtxtViewMeta(rawText) {
  if (typeof rawText !== 'string' || !rawText) {
    return { title: '', viewMs: 0, viewNs: 0n, archived: false };
  }
  const archived = /(?:^|\s)archived\s*:\s*true\b/i.test(rawText);
  let title = '';
  const tm = rawText.match(/(?:^|\s)title\s*:\s*"((?:[^"\\]|\\.)*)"/);
  if (tm && tm[1]) {
    title = unescapePbtxtString(tm[1]).replace(/\s+/g, ' ').trim().slice(0, 48);
  }
  let viewMs = 0;
  let viewNs = 0n;
  const vm = rawText.match(/last_user_view_time\s*:\s*\{([^}]*)\}/);
  if (vm && vm[1]) {
    const sec = Number(vm[1].match(/seconds\s*:\s*(-?\d+)/)?.[1] || 0);
    const nanos = Number(vm[1].match(/nanos\s*:\s*(\d+)/)?.[1] || 0);
    if (sec > 0) {
      viewMs = sec * 1000 + Math.round(nanos / 1e6);
      viewNs = BigInt(sec) * 1000000000n + BigInt(nanos);
    }
  }
  return { title, viewMs, viewNs, archived };
}

function isTopLevelConversationCached(convId) {
  if (_topLevelConvCache.has(convId)) return _topLevelConvCache.get(convId);
  const tp = path.join(
    os.homedir(),
    '.gemini',
    'antigravity',
    'brain',
    convId,
    '.system_generated',
    'logs',
    'transcript.jsonl',
  );
  if (fs.existsSync(tp)) {
    try {
      const fd = fs.openSync(tp, 'r');
      try {
        const buf = Buffer.alloc(2048);
        const n = fs.readSync(fd, buf, 0, buf.length, 0);
        if (n > 0) {
          const headChunk = buf.toString('utf8', 0, n);
          const firstLine = headChunk.split(/\r?\n/)[0];
          if (firstLine) {
            let isExplicitUser = false;
            let contentForWorkerCheck = firstLine;
            try {
              const obj = JSON.parse(firstLine);
              isExplicitUser = obj.source === 'USER_EXPLICIT' && obj.type === 'USER_INPUT';
              contentForWorkerCheck = String(obj.content || '');
            } catch {
              // Step 0 JSON line may exceed 4KB (e.g. long worker prompt); inspect header fields directly
              isExplicitUser =
                /"source"\s*:\s*"USER_EXPLICIT"/.test(firstLine.slice(0, 400)) &&
                /"type"\s*:\s*"USER_INPUT"/.test(firstLine.slice(0, 400));
            }
            let ok = isExplicitUser && !parseAutoIterateWorkerPrompt(contentForWorkerCheck);
            if (ok) {
              const dbRow = getDbConversationRoleRow(convId);
              if (
                dbRow &&
                (Boolean(dbRow.parent_conversation_id) ||
                  Boolean(dbRow.agent_name) ||
                  (Number(dbRow.nesting_depth) || 0) > 0)
              ) {
                ok = false;
              }
            }
            if (_topLevelConvCache.size >= 512) {
              const firstKey = _topLevelConvCache.keys().next().value;
              if (firstKey) _topLevelConvCache.delete(firstKey);
            }
            _topLevelConvCache.set(convId, ok);
            return ok;
          }
        }
      } finally {
        fs.closeSync(fd);
      }
    } catch {
      // fall through to conversation_summaries.db check
    }
  }
  // Fallback for brand-new conversations whose transcript.jsonl hasn't flushed yet
  const sumDbPath = path.join(os.homedir(), '.gemini', 'antigravity', 'conversation_summaries.db');
  if (fs.existsSync(sumDbPath)) {
    let db = null;
    try {
      const DatabaseSync = getDatabaseSync();
      db = new DatabaseSync(sumDbPath, { readOnly: true, timeout: 25 });
      const row = db
        .prepare(
          'SELECT parent_conversation_id, agent_name, nesting_depth FROM conversation_summaries WHERE conversation_id = ?',
        )
        .get(convId);
      if (row) {
        const ok =
          !row.parent_conversation_id &&
          !row.agent_name &&
          (Number(row.nesting_depth) || 0) === 0;
        return ok;
      }
    } catch {
      // ignore
    } finally {
      if (db) {
        try {
          db.close();
        } catch {}
      }
    }
  }
  return false;
}

export function findNewestNativeTopLevelConversation() {
  const sumDbPath = path.join(os.homedir(), '.gemini', 'antigravity', 'conversation_summaries.db');
  if (!fs.existsSync(sumDbPath)) return null;
  let db = null;
  try {
    const DatabaseSync = getDatabaseSync();
    db = new DatabaseSync(sumDbPath, { readOnly: true, timeout: 25 });
    const rows = db
      .prepare(
        `SELECT conversation_id, title, status, step_count, last_modified_time, last_user_input_time
         FROM conversation_summaries
         WHERE (parent_conversation_id IS NULL OR parent_conversation_id = '')
           AND (agent_name IS NULL OR agent_name = '')
           AND COALESCE(nesting_depth, 0) = 0
         ORDER BY COALESCE(NULLIF(last_user_input_time, ''), last_modified_time) DESC
         LIMIT 5`,
      )
      .all();
    for (const r of rows || []) {
      const cid = String(r.conversation_id || '').trim();
      if (!cid) continue;
      const vm = getConversationViewMeta(cid);
      if (vm.archived) continue;
      const lastUserInputMs = parseAnySqlTimeMs(r.last_user_input_time);
      const lastModifiedMs = parseAnySqlTimeMs(r.last_modified_time);
      return {
        conversationId: cid,
        title: typeof r.title === 'string' ? r.title.trim() : '',
        status: String(r.status || ''),
        isNativeRunning: String(r.status || '') === 'CASCADE_RUN_STATUS_RUNNING',
        stepCount: Math.max(0, Number(r.step_count) || 0),
        lastUserInputMs,
        lastModifiedMs,
      };
    }
  } catch {
    // ignore
  } finally {
    if (db) {
      try {
        db.close();
      } catch {}
    }
  }
  return null;
}

export function parseAutoIterateWorkerPrompt(rawContent) {
  const txt = String(rawContent || '');
  if (!txt) return null;
  const tag = txt.match(
    /<!--\s*auto-iterate-parent:([A-Za-z0-9._-]{4,128})\s+slot:([a-z0-9_]+)\s+round:(\d+)(?:\s+role:([^>]{1,60}))?\s*-->/i,
  );
  if (tag) {
    const slotKey = String(tag[2] || '').toLowerCase();
    const round = Number(tag[3]) || 0;
    const role = String(tag[4] || '').trim();
    return {
      parentConvId: tag[1].trim(),
      slotKey,
      round,
      role,
    };
  }
  // Works on both decoded text and raw JSONL line slices (where \n is escaped as \\n)
  const clean = txt
    .replace(/\\n/g, '\n')
    .replace(/<USER_REQUEST>|<\/USER_REQUEST>/gi, ' ')
    .slice(0, 800);
  if (/你是「强化命中\s*[·.]\s*自主迭代引擎」的主模型/.test(clean)) {
    return { parentConvId: '', slotKey: 'master_init', round: 0, role: '主模型 · 首轮定调' };
  }
  const subM = clean.match(/你是第\s*(\d+)\/\d+\s*轮的【子智能体\s*([1-4])[：:]([^】]{1,30})】/);
  if (subM) {
    const r = Number(subM[1]) || 1;
    const n = subM[2];
    const title = subM[3].trim().slice(0, 14);
    return { parentConvId: '', slotKey: `sub${n}`, round: r, role: `R${r} 子${n}·${title}` };
  }
  const decM = clean.match(/你是【主模型（总结现状与灵活决策）】[^\n]{0,40}第\s*(\d+)\/\d+\s*轮/);
  if (decM) {
    const r = Number(decM[1]) || 1;
    return { parentConvId: '', slotKey: 'master_decision', round: r, role: `R${r} 主模型·总结决策` };
  }
  return null;
}

const SLOT_TO_AGENT_NAME = {
  sub1: 'iter-fortifier',
  sub2: 'iter-innovator',
  sub3: 'iter-systems-analyst',
  sub4: 'iter-refactorer',
  master_init: 'auto-iterate-master',
  master_decision: 'auto-iterate-master',
};

function getDbConversationRoleRow(convId) {
  if (!convId) return null;
  const sumDbPath = path.join(os.homedir(), '.gemini', 'antigravity', 'conversation_summaries.db');
  if (!fs.existsSync(sumDbPath)) return null;
  let db = null;
  try {
    const DatabaseSync = getDatabaseSync();
    db = new DatabaseSync(sumDbPath, { readOnly: true, timeout: 25 });
    return (
      db
        .prepare(
          'SELECT parent_conversation_id, agent_name, nesting_depth, title FROM conversation_summaries WHERE conversation_id = ? LIMIT 1',
        )
        .get(convId) || null
    );
  } catch {
    return null;
  } finally {
    if (db) {
      try {
        db.close();
      } catch {}
    }
  }
}

export function isKnownSubagentInDb(convId) {
  const row = getDbConversationRoleRow(convId);
  if (!row) return false;
  return Boolean(row.parent_conversation_id) || Boolean(row.agent_name) || (Number(row.nesting_depth) || 0) > 0;
}

export function isTopLevelConversation(convId) {
  return isTopLevelConversationCached(convId);
}

export function getConversationViewMeta(convId) {
  if (!convId) return { title: '', viewMs: 0, archived: false };
  const annPath = path.join(os.homedir(), '.gemini', 'antigravity', 'annotations', `${convId}.pbtxt`);
  try {
    if (!fs.existsSync(annPath)) return { title: '', viewMs: 0, archived: false };
    const st = fs.statSync(annPath);
    const hit = _annFileCache.get(convId);
    if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) {
      return { title: hit.title || '', viewMs: hit.viewMs || 0, archived: Boolean(hit.archived) };
    }
    const raw = fs.readFileSync(annPath, 'utf8').slice(0, 16384);
    const parsed = parsePbtxtViewMeta(raw);
    if (_annFileCache.size >= 512) {
      const firstKey = _annFileCache.keys().next().value;
      if (firstKey) _annFileCache.delete(firstKey);
    }
    _annFileCache.set(convId, { convId, mtimeMs: st.mtimeMs, size: st.size, ...parsed });
    return { title: parsed.title || '', viewMs: parsed.viewMs || 0, archived: Boolean(parsed.archived) };
  } catch {
    return { title: '', viewMs: 0, archived: false };
  }
}

export function getConversationAnnotationTitle(convId) {
  return getConversationViewMeta(convId).title;
}

export function pollActiveViewedConversation(prevConvId = '') {
  const annDir = path.join(os.homedir(), '.gemini', 'antigravity', 'annotations');
  if (!fs.existsSync(annDir)) return null;
  let names;
  try {
    names = fs.readdirSync(annDir);
  } catch {
    return null;
  }
  const cutoffMs = Date.now() - 14 * 24 * 3600 * 1000;
  const candidates = [];

  for (const name of names) {
    if (!name.endsWith('.pbtxt')) continue;
    const convId = name.slice(0, -6);
    if (!convId || !/^[A-Za-z0-9._-]{8,128}$/.test(convId)) continue;
    const full = path.join(annDir, name);
    let st;
    try {
      st = fs.statSync(full);
    } catch {
      continue;
    }
    if (st.mtimeMs < cutoffMs || st.size <= 0) continue;
    let entry = _annFileCache.get(convId);
    if (!entry || entry.mtimeMs !== st.mtimeMs || entry.size !== st.size) {
      try {
        const raw = fs.readFileSync(full, 'utf8').slice(0, 16384);
        const parsed = parsePbtxtViewMeta(raw);
        entry = { convId, mtimeMs: st.mtimeMs, size: st.size, ...parsed };
        if (_annFileCache.size >= 512) {
          const firstKey = _annFileCache.keys().next().value;
          if (firstKey) _annFileCache.delete(firstKey);
        }
        _annFileCache.set(convId, entry);
      } catch {
        continue;
      }
    }
    if (!entry || entry.archived || entry.viewMs <= 0) continue;
    candidates.push(entry);
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    if (b.viewNs !== a.viewNs) return b.viewNs > a.viewNs ? 1 : -1;
    return b.mtimeMs - a.mtimeMs;
  });

  // Collect <= 250ms departing+arriving burst among top-level user conversations
  const burstWindowNs = 250000000n;
  let maxNs = 0n;
  let maxBurstMtime = 0;
  const burst = [];
  for (const c of candidates) {
    if (maxNs > 0n && maxNs - c.viewNs > burstWindowNs) break;
    if (!isTopLevelConversationCached(c.convId)) continue;
    if (maxNs === 0n) maxNs = c.viewNs;
    if (maxNs - c.viewNs <= burstWindowNs) {
      burst.push(c);
      if (c.mtimeMs > maxBurstMtime) maxBurstMtime = c.mtimeMs;
    } else {
      break;
    }
  }
  if (burst.length === 0) return null;

  const burstStamp = `${maxNs}:${Math.round(maxBurstMtime)}`;
  const isNewBurst = burstStamp !== _lastBurstStamp;
  let pool = burst;
  if (burst.length >= 2 && prevConvId) {
    if (isNewBurst) {
      const arriving = burst.filter((e) => e.convId !== prevConvId);
      if (arriving.length > 0) pool = arriving;
    } else {
      const stay = burst.filter((e) => e.convId === prevConvId);
      if (stay.length > 0) pool = stay;
    }
  }
  // Within the same switch burst, arriving .pbtxt is ALWAYS flushed second on disk (higher mtimeMs)
  pool.sort((a, b) => {
    if (b.mtimeMs !== a.mtimeMs) return b.mtimeMs - a.mtimeMs;
    if (b.viewNs !== a.viewNs) return b.viewNs > a.viewNs ? 1 : -1;
    return 0;
  });
  const best = pool[0];
  _lastBurstStamp = burstStamp;
  return {
    conversationId: best.convId,
    viewMs: best.viewMs,
    mtimeMs: best.mtimeMs,
    title: best.title || '',
  };
}

// ============================================================================
// Token-Saver Telemetry, Idle-Skills Slimmer, Workspace Ignore & Weak-Cache Doctor
// ============================================================================

export function getTokenSaverStatsPath() {
  return path.join(getStateDir(), 'token-saver-stats.json');
}

export function readTokenSaverStats() {
  try {
    const raw = JSON.parse(fs.readFileSync(getTokenSaverStatsPath(), 'utf8'));
    return {
      cappedReadCount: Number(raw.cappedReadCount) || 0,
      savedReadBytes: Number(raw.savedReadBytes) || 0,
      savedReadTokens: Number(raw.savedReadTokens) || 0,
      perConv: raw.perConv && typeof raw.perConv === 'object' ? raw.perConv : {},
    };
  } catch {
    return { cappedReadCount: 0, savedReadBytes: 0, savedReadTokens: 0, perConv: {} };
  }
}

export function recordSmartReadCapSave({ convId = '', savedBytes = 0, kind = 'readCap', target = '' }) {
  const cleanBytes = Math.max(0, Math.floor(Number(savedBytes) || 0));
  if (cleanBytes <= 0) return;
  const estTokens = Math.max(1, Math.round(cleanBytes / 3.6));
  const stats = readTokenSaverStats();
  stats.cappedReadCount += 1;
  stats.savedReadBytes += cleanBytes;
  stats.savedReadTokens += estTokens;
  if (convId) {
    const prev = stats.perConv[convId] || {
      count: 0,
      junkCount: 0,
      bytes: 0,
      tokens: 0,
      recent: [],
    };
    const prevRecent = Array.isArray(prev.recent) ? prev.recent : [];
    const nextRecent = target
      ? [
          {
            time: formatTimeHMS(Date.now()),
            kind,
            target: path.basename(String(target)) || String(target),
            savedBytes: cleanBytes,
            savedTokens: estTokens,
          },
          ...prevRecent,
        ].slice(0, 6)
      : prevRecent;
    stats.perConv[convId] = {
      count: (Number(prev.count) || 0) + 1,
      junkCount: (Number(prev.junkCount) || 0) + (kind === 'junkBlock' ? 1 : 0),
      bytes: (Number(prev.bytes) || 0) + cleanBytes,
      tokens: (Number(prev.tokens) || 0) + estTokens,
      updatedAtMs: Date.now(),
      recent: nextRecent,
    };
    // Keep perConv bounded to latest 30 conversations so Hook startup stays fast
    const entries = Object.entries(stats.perConv);
    if (entries.length > 30) {
      entries.sort((a, b) => Number(b[1]?.updatedAtMs || 0) - Number(a[1]?.updatedAtMs || 0));
      stats.perConv = Object.fromEntries(entries.slice(0, 30));
    }
  }
  writeJsonAtomic(getTokenSaverStatsPath(), stats);
}

const OFFICIAL_1X_AGENTS = new Set([
  'self',
  'research',
  'browser',
  'image-generator',
  'deepcoder',
  'deepinvestigator',
]);

function parseAnySqlTimeMs(val) {
  if (!val) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val > 1e12 ? val : val * 1000;
  }
  const s = String(val).trim();
  if (!s) return 0;
  const iso = s.includes('T') ? s : s.replace(' ', 'T');
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

export function readConversationNativeSummary(conversationId = '') {
  const empty = {
    found: false,
    title: '',
    status: '',
    isNativeRunning: false,
    stepCount: 0,
    lastUserInputStepIndex: 0,
    currentTurnSteps: 0,
    lastModifiedMs: 0,
    lastModifiedLabel: '',
    lastUserInputMs: 0,
    lastUserInputLabel: '',
    workspacePath: '',
    isSubagent: false,
    childSubagents: {
      totalCount: 0,
      runningCount: 0,
      officialCount: 0,
      customCount: 0,
      byAgent: [],
      recent: [],
    },
  };
  if (!conversationId) return empty;
  const dbPath = path.join(os.homedir(), '.gemini', 'antigravity', 'conversation_summaries.db');
  if (!fs.existsSync(dbPath)) return empty;

  let db = null;
  try {
    const DatabaseSync = getDatabaseSync();
    db = new DatabaseSync(dbPath, { readOnly: true, timeout: 30 });
    const row = db
      .prepare(
        'SELECT title, step_count, last_modified_time, workspace_uris, status, agent_name, parent_conversation_id, nesting_depth, last_user_input_time, last_user_input_step_index FROM conversation_summaries WHERE conversation_id = ? LIMIT 1',
      )
      .get(conversationId);

    const children = db
      .prepare(
        'SELECT conversation_id, title, agent_name, step_count, status, last_modified_time FROM conversation_summaries WHERE parent_conversation_id = ? ORDER BY rowid DESC',
      )
      .all(conversationId);

    const byAgentMap = new Map();
    let runningChildren = 0;
    let officialCount = 0;
    let customCount = 0;
    const recentChildren = [];

    for (const ch of children || []) {
      const agentName = String(ch.agent_name || 'subagent').trim() || 'subagent';
      const chRunning = String(ch.status || '') === 'CASCADE_RUN_STATUS_RUNNING';
      const chSteps = Math.max(0, Number(ch.step_count) || 0);
      if (chRunning) runningChildren += 1;
      if (OFFICIAL_1X_AGENTS.has(agentName.toLowerCase())) {
        officialCount += 1;
      } else {
        customCount += 1;
      }
      const prev = byAgentMap.get(agentName) || { agentName, count: 0, steps: 0, running: 0 };
      prev.count += 1;
      prev.steps += chSteps;
      if (chRunning) prev.running += 1;
      byAgentMap.set(agentName, prev);
      if (recentChildren.length < 4) {
        const modMs = parseAnySqlTimeMs(ch.last_modified_time);
        recentChildren.push({
          id: String(ch.conversation_id || '').slice(0, 8),
          fullId: String(ch.conversation_id || ''),
          agentName,
          roleTitle: String(ch.title || '').trim(),
          stepCount: chSteps,
          isRunning: chRunning,
          timeLabel: formatTimeHMS(modMs),
        });
      }
    }

    if (!row) {
      return {
        ...empty,
        childSubagents: {
          totalCount: (children || []).length,
          runningCount: runningChildren,
          officialCount,
          customCount,
          byAgent: [...byAgentMap.values()],
          recent: recentChildren,
        },
      };
    }

    const stepCount = Math.max(0, Number(row.step_count) || 0);
    const lastUserStep = Math.max(0, Number(row.last_user_input_step_index) || 0);
    const lastModifiedMs = parseAnySqlTimeMs(row.last_modified_time);
    const lastUserInputMs = parseAnySqlTimeMs(row.last_user_input_time);
    const status = String(row.status || '');
    const isNativeRunning = status === 'CASCADE_RUN_STATUS_RUNNING' || runningChildren > 0;
    let workspacePath = '';
    if (typeof row.workspace_uris === 'string' && row.workspace_uris.trim()) {
      const firstUri = row.workspace_uris.split(/[,\n]/)[0].trim();
      workspacePath = parseWorkspaceUriToPath(firstUri);
    }

    return {
      found: true,
      title: typeof row.title === 'string' ? row.title.trim() : '',
      status,
      isNativeRunning,
      stepCount,
      lastUserInputStepIndex: lastUserStep,
      currentTurnSteps: stepCount >= lastUserStep ? stepCount - lastUserStep : 0,
      lastModifiedMs,
      lastModifiedLabel: formatTimeHMS(lastModifiedMs),
      lastUserInputMs,
      lastUserInputLabel: formatTimeHMS(lastUserInputMs),
      workspacePath,
      isSubagent:
        Boolean(row.parent_conversation_id) ||
        Boolean(row.agent_name) ||
        (Number(row.nesting_depth) || 0) > 0,
      childSubagents: {
        totalCount: (children || []).length,
        runningCount: runningChildren,
        officialCount,
        customCount,
        byAgent: [...byAgentMap.values()],
        recent: recentChildren,
      },
    };
  } catch {
    return empty;
  } finally {
    if (db) {
      try {
        db.close();
      } catch {}
    }
  }
}

const _descendantCache = new Map();
const _subagentModelFallbackCache = new Map();
const _workerStep0Cache = new Map();
let _selfWorkersDbCache = { at: 0, rows: [] };

function readCachedWorkerStep0Meta(ctp) {
  if (!ctp) return null;
  try {
    if (!fs.existsSync(ctp)) return null;
    const st = fs.statSync(ctp);
    const hit = _workerStep0Cache.get(ctp);
    if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) {
      return hit.info;
    }
    let info = null;
    const fd = fs.openSync(ctp, 'r');
    try {
      const buf = Buffer.alloc(Math.min(st.size, 4096));
      const n = fs.readSync(fd, buf, 0, buf.length, 0);
      const firstLine = buf.toString('utf8', 0, n).split(/\r?\n/)[0];
      if (firstLine) {
        let content = firstLine;
        let createdMs = 0;
        const tsM = firstLine.match(/"created_at"\s*:\s*"([^"]+)"/);
        if (tsM) createdMs = Date.parse(tsM[1]) || 0;
        try {
          const obj = JSON.parse(firstLine);
          content = String(obj?.content || '');
          if (obj?.created_at) createdMs = Date.parse(obj.created_at) || createdMs;
        } catch {
          // Step 0 line > 4KB: parseAutoIterateWorkerPrompt handles raw head safely
        }
        const workerMeta = parseAutoIterateWorkerPrompt(content);
        if (workerMeta) {
          info = { ...workerMeta, createdMs, headText: content.replace(/\\\\/g, '\\').slice(0, 1200) };
        }
      }
    } finally {
      fs.closeSync(fd);
    }
    if (_workerStep0Cache.size >= 128) {
      const oldest = _workerStep0Cache.keys().next().value;
      if (oldest) _workerStep0Cache.delete(oldest);
    }
    _workerStep0Cache.set(ctp, { mtimeMs: st.mtimeMs, size: st.size, info });
    return info;
  } catch {
    return null;
  }
}

function listRecentSelfWorkflowRows() {
  const now = Date.now();
  if (now - _selfWorkersDbCache.at < 2000) {
    return _selfWorkersDbCache.rows;
  }
  const sumDbPath = path.join(os.homedir(), '.gemini', 'antigravity', 'conversation_summaries.db');
  if (!fs.existsSync(sumDbPath)) return [];
  let db = null;
  let rows = [];
  try {
    const DatabaseSync = getDatabaseSync();
    db = new DatabaseSync(sumDbPath, { readOnly: true, timeout: 25 });
    rows = db
      .prepare(
        "SELECT conversation_id, title, agent_name, step_count, status, last_modified_time FROM conversation_summaries WHERE (parent_conversation_id IS NULL OR parent_conversation_id = '') AND LOWER(COALESCE(agent_name, '')) = 'self' ORDER BY rowid DESC LIMIT 25",
      )
      .all();
  } catch {
    rows = [];
  } finally {
    if (db) {
      try {
        db.close();
      } catch {}
    }
  }
  _selfWorkersDbCache = { at: now, rows: rows || [] };
  return _selfWorkersDbCache.rows;
}

export function discoverAutoIterateWorkflowWorkers(conversationId = '', workspacePath = '', trackedWorkers = {}) {
  if (!conversationId) return [];
  const brainDir = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
  const normWs = String(workspacePath || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/\/+$/, '')
    .toLowerCase();
  const wsBase = normWs ? path.basename(normWs) : '';
  const merged = new Map();

  // 1. Explicitly tracked workers from auto-iterate-sessions/<parentConvId>.json
  if (trackedWorkers && typeof trackedWorkers === 'object') {
    for (const [wid, rec] of Object.entries(trackedWorkers)) {
      if (!wid || !rec || typeof rec !== 'object') continue;
      const slotKey = String(rec.slotKey || '');
      merged.set(wid, {
        id: wid,
        agentName: SLOT_TO_AGENT_NAME[slotKey] || 'self',
        title: String(rec.role || ''),
        stepCount: Math.max(0, Number(rec.stepCount) || 0),
        isRunning: Boolean(rec.isRunning),
        lastModifiedMs: rec.updatedAt ? Date.parse(rec.updatedAt) || 0 : 0,
        fallbackModel: String(rec.model || ''),
      });
    }
  }

  // 2. Live DB rows for run_workflow agent_name='self' workers (catches both tagged and pre-tag running workers)
  const selfRows = listRecentSelfWorkflowRows();
  const parsedSelfRows = [];
  const matchedInitWindows = [];
  for (const r of selfRows) {
    const wid = String(r.conversation_id || '');
    if (!wid || wid === conversationId) continue;
    const ctp = path.join(brainDir, wid, '.system_generated', 'logs', 'transcript.jsonl');
    const step0 = readCachedWorkerStep0Meta(ctp);
    const dbRunning = String(r.status || '') === 'CASCADE_RUN_STATUS_RUNNING';
    const dbSteps = Math.max(0, Number(r.step_count) || 0);
    const dbModMs = parseAnySqlTimeMs(r.last_modified_time);
    parsedSelfRows.push({ r, wid, step0, dbRunning, dbSteps, dbModMs });

    if (step0 && !step0.parentConvId && step0.slotKey === 'master_init' && normWs) {
      const headNorm = String(step0.headText || '').replace(/\\/g, '/').toLowerCase();
      if (headNorm.includes(normWs) || (wsBase && wsBase.length >= 4 && headNorm.includes(wsBase))) {
        const startMs = step0.createdMs || dbModMs;
        if (startMs > 0) matchedInitWindows.push({ startMs, endMs: startMs + 3 * 3600 * 1000 });
      }
    }
  }

  for (const item of parsedSelfRows) {
    const { r, wid, step0, dbRunning, dbSteps, dbModMs } = item;
    if (merged.has(wid)) {
      const prev = merged.get(wid);
      prev.stepCount = Math.max(prev.stepCount, dbSteps);
      prev.isRunning = dbRunning;
      prev.lastModifiedMs = Math.max(prev.lastModifiedMs, dbModMs);
      if (step0?.role && !prev.title) prev.title = step0.role;
      continue;
    }

    if (!step0) continue;
    let belongs = false;
    if (step0.parentConvId) {
      belongs = step0.parentConvId === conversationId;
    } else if (normWs) {
      const headNorm = String(step0.headText || '').replace(/\\/g, '/').toLowerCase();
      if (headNorm.includes(normWs) || (wsBase && wsBase.length >= 4 && headNorm.includes(wsBase))) {
        belongs = true;
      } else if (matchedInitWindows.length > 0) {
        const wMs = step0.createdMs || dbModMs;
        if (wMs > 0 && matchedInitWindows.some((win) => wMs >= win.startMs - 5000 && wMs <= win.endMs)) {
          belongs = true;
        }
      }
    }
    if (!belongs) continue;

    merged.set(wid, {
      id: wid,
      agentName: SLOT_TO_AGENT_NAME[step0.slotKey] || 'self',
      title: step0.role || String(r.title || '').trim(),
      stepCount: dbSteps,
      isRunning: dbRunning,
      lastModifiedMs: dbModMs,
      fallbackModel: '',
    });
  }

  return [...merged.values()];
}

export function getConversationDescendantEntries(conversationId = '') {
  if (!conversationId) return [];
  const now = Date.now();
  const cached = _descendantCache.get(conversationId);
  if (cached && now - cached.at < 1500) {
    return cached.entries;
  }
  const sumDbPath = path.join(os.homedir(), '.gemini', 'antigravity', 'conversation_summaries.db');
  if (!fs.existsSync(sumDbPath)) return [];
  let db = null;
  const entries = [];
  try {
    const DatabaseSync = getDatabaseSync();
    db = new DatabaseSync(sumDbPath, { readOnly: true, timeout: 25 });
    const rows = db
      .prepare(
        "SELECT conversation_id, parent_conversation_id, title, agent_name, step_count, status, last_modified_time FROM conversation_summaries WHERE parent_conversation_id IS NOT NULL AND parent_conversation_id != '' ORDER BY rowid ASC",
      )
      .all();
    const byParent = new Map();
    for (const r of rows || []) {
      const p = String(r.parent_conversation_id || '');
      const c = String(r.conversation_id || '');
      if (!p || !c) continue;
      let list = byParent.get(p);
      if (!list) {
        list = [];
        byParent.set(p, list);
      }
      list.push({
        id: c,
        agentName: String(r.agent_name || 'sub').trim() || 'sub',
        title: String(r.title || '').trim(),
        stepCount: Math.max(0, Number(r.step_count) || 0),
        isRunning: String(r.status || '') === 'CASCADE_RUN_STATUS_RUNNING',
        lastModifiedMs: parseAnySqlTimeMs(r.last_modified_time),
      });
    }
    const visited = new Set([conversationId]);
    const queue = [conversationId];
    while (queue.length > 0) {
      const cur = queue.shift();
      const kids = byParent.get(cur) || [];
      for (const kid of kids) {
        if (visited.has(kid.id)) continue;
        visited.add(kid.id);
        entries.push(kid);
        queue.push(kid.id);
      }
    }
  } catch {
    return [];
  } finally {
    if (db) {
      try {
        db.close();
      } catch {}
    }
  }
  if (_descendantCache.size >= 32) {
    const oldest = _descendantCache.keys().next().value;
    if (oldest) _descendantCache.delete(oldest);
  }
  _descendantCache.set(conversationId, { at: now, entries });
  return entries;
}

export function getConversationDescendantIds(conversationId = '') {
  return getConversationDescendantEntries(conversationId).map((e) => e.id);
}

function readCachedFallbackModelFromTranscript(ctp) {
  if (!ctp) return '';
  try {
    if (!fs.existsSync(ctp)) return '';
    const st = fs.statSync(ctp);
    const cached = _subagentModelFallbackCache.get(ctp);
    if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) {
      return cached.model;
    }
    const sz = Math.min(st.size, 32768);
    let model = '';
    if (sz > 0) {
      const fd = fs.openSync(ctp, 'r');
      try {
        const buf = Buffer.alloc(sz);
        fs.readSync(fd, buf, 0, sz, Math.max(0, st.size - sz));
        const matches = buf.toString('utf8').match(/"model"\s*:\s*"([^"]{2,80})"/g);
        if (matches && matches.length > 0) {
          const m = matches[matches.length - 1].match(/"([^"]+)"$/);
          if (m) model = m[1];
        }
      } finally {
        fs.closeSync(fd);
      }
    }
    if (_subagentModelFallbackCache.size >= 64) {
      const oldest = _subagentModelFallbackCache.keys().next().value;
      if (oldest) _subagentModelFallbackCache.delete(oldest);
    }
    _subagentModelFallbackCache.set(ctp, { mtimeMs: st.mtimeMs, size: st.size, model });
    return model;
  } catch {
    return '';
  }
}

export function readSubagentModelDetails(conversationId = '', limit = 32, options = {}) {
  if (!conversationId) return [];
  const brainDir = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
  const descendants = getConversationDescendantEntries(conversationId);
  const workflowWorkers = discoverAutoIterateWorkflowWorkers(
    conversationId,
    options?.workspacePath || '',
    options?.trackedWorkers || {},
  );
  const combinedMap = new Map();
  for (const e of descendants) {
    combinedMap.set(e.id, e);
  }
  for (const w of workflowWorkers) {
    if (!combinedMap.has(w.id)) {
      combinedMap.set(w.id, w);
    } else {
      const prev = combinedMap.get(w.id);
      if (!prev.title && w.title) prev.title = w.title;
      if (w.isRunning) prev.isRunning = true;
    }
  }
  const combined = [...combinedMap.values()];
  if (combined.length === 0) return [];

  const details = [];
  for (const entry of combined) {
    const cid = entry.id;
    const ctp = path.join(brainDir, cid, '.system_generated', 'logs', 'transcript.jsonl');
    const tok = scanSingleSubagentTokens(ctp);
    const byModel = Array.isArray(tok?.byModel) ? [...tok.byModel] : [];
    byModel.sort((a, b) => Number(b.totalAllTokens || 0) - Number(a.totalAllTokens || 0));
    let primaryModel = byModel[0]?.model || '';
    if (!primaryModel) {
      primaryModel = readCachedFallbackModelFromTranscript(ctp) || entry.fallbackModel || '';
    }
    const effectiveSteps = Math.max(Number(entry.stepCount) || 0, Number(tok?.steps) || 0);
    details.push({
      id: cid.slice(0, 8),
      fullId: cid,
      agentName: entry.agentName || 'subagent',
      roleTitle: entry.title || '',
      stepCount: effectiveSteps,
      isRunning: Boolean(entry.isRunning),
      model: primaryModel,
      models: byModel.map((m) => m.model).filter(Boolean),
      totalTokens: Number(tok?.totalAllTokens || 0),
      lastModifiedMs: Number(entry.lastModifiedMs || 0),
      timeLabel: formatTimeHMS(entry.lastModifiedMs || 0),
    });
  }

  // Sort running first, then newest modified
  details.sort((a, b) => {
    if (a.isRunning !== b.isRunning) return a.isRunning ? -1 : 1;
    return Number(b.lastModifiedMs || 0) - Number(a.lastModifiedMs || 0);
  });
  return details.slice(0, Math.max(1, Number(limit) || 32));
}

export function readConversationDbTelemetry(conversationId = '') {
  const local = readTokenSaverStats();
  const guardStats = readGuardStats();
  const descendantIds = conversationId ? getConversationDescendantIds(conversationId) : [];
  const allSessionIds = conversationId ? [conversationId, ...descendantIds] : [];

  let hookCappedCount = 0;
  let hookJunkBlockedCount = 0;
  let hookSavedBytes = 0;
  let hookSavedTokens = 0;
  const recentHookBlocks = [];
  for (const sid of allSessionIds) {
    const rec = local.perConv[sid];
    if (!rec) continue;
    hookCappedCount += Number(rec.count) || 0;
    hookJunkBlockedCount += Number(rec.junkCount) || 0;
    const b = Number(rec.bytes) || 0;
    hookSavedBytes += b;
    hookSavedTokens += Number(rec.tokens) > 0 ? Math.round(Number(rec.tokens)) : Math.round(b / 3.6);
    if (Array.isArray(rec.recent)) {
      for (const item of rec.recent) {
        if (recentHookBlocks.length < 6) recentHookBlocks.push(item);
      }
    }
  }

  const shortIds = new Set(allSessionIds.map((id) => id.slice(0, 8)));
  let refillBlockedCount = 0;
  let refillBlockedTokens = 0;
  for (const sid of shortIds) {
    const rec = guardStats.perConv?.[sid];
    if (rec) {
      refillBlockedCount += Number(rec.count) || 0;
      refillBlockedTokens += Math.max(0, Number(rec.tokens) || 0);
    }
  }

  let eventCount = 0;
  let eventRawBytes = 0;
  let eventReturnedBytes = 0;
  let eventSavedBytes = 0;
  let ghostCount = 0;
  let ghostTotalBytes = 0;
  let ghostSavedBytes = 0;
  let trackedFileReads = 0;
  let trackedReadBytes = 0;
  const recentGhosts = [];

  const dbPath = getAgyDartDbPath();
  if (allSessionIds.length > 0 && fs.existsSync(dbPath)) {
    let db = null;
    try {
      const DatabaseSync = getDatabaseSync();
      db = new DatabaseSync(dbPath, { open: true, readOnly: true, timeout: 30 });
      const queryIds = allSessionIds.slice(0, 200);
      const placeholders = queryIds.map(() => '?').join(',');
      // 1. Command / search / dedup / execution savings (including run_command rows logged under kind='interception'!)
      const evRow = db
        .prepare(
          `SELECT COUNT(*) AS cnt, COALESCE(SUM(COALESCE(sandbox_bytes, bytes, 0)), 0) AS rawB, COALESCE(SUM(COALESCE(returned_bytes, 0)), 0) AS retB, COALESCE(SUM(MAX(0, COALESCE(sandbox_bytes, bytes, 0) - COALESCE(returned_bytes, 0))), 0) AS savedB FROM events WHERE session_id IN (${placeholders}) AND NOT (COALESCE(kind, '') = 'interception' AND COALESCE(tool, '') IN ('read_file', 'view_file')) AND COALESCE(sandbox_bytes, bytes, 0) > COALESCE(returned_bytes, 0)`,
        )
        .get(...queryIds);
      eventCount = Number(evRow?.cnt) || 0;
      eventRawBytes = Number(evRow?.rawB) || 0;
      eventReturnedBytes = Number(evRow?.retB) || 0;
      eventSavedBytes = Number(evRow?.savedB) || 0;

      // 2. Oversized file-read interceptions: single authoritative truth from events(kind='interception', tool in read_file/view_file)
      const fileIntRow = db
        .prepare(
          `SELECT COUNT(*) AS cnt, COALESCE(SUM(COALESCE(sandbox_bytes, bytes, 0)), 0) AS totB, COALESCE(SUM(MAX(0, COALESCE(sandbox_bytes, bytes, 0) - COALESCE(returned_bytes, 0))), 0) AS savedB FROM events WHERE session_id IN (${placeholders}) AND kind = 'interception' AND COALESCE(tool, '') IN ('read_file', 'view_file') AND COALESCE(sandbox_bytes, bytes, 0) > COALESCE(returned_bytes, 0)`,
        )
        .get(...queryIds);
      if ((Number(fileIntRow?.cnt) || 0) > 0) {
        ghostCount = Number(fileIntRow?.cnt) || 0;
        ghostTotalBytes = Number(fileIntRow?.totB) || 0;
        ghostSavedBytes = Number(fileIntRow?.savedB) || 0;
      } else {
        const ghRow = db
          .prepare(
            `SELECT COUNT(*) AS cnt, COALESCE(SUM(COALESCE(file_size, 0)), 0) AS totB, COALESCE(SUM(MAX(0, COALESCE(file_size, 0) - COALESCE(cutoff_bytes, 0))), 0) AS savedB FROM ghost_interceptions WHERE session_id IN (${placeholders}) AND COALESCE(file_size, 0) > COALESCE(cutoff_bytes, 0)`,
          )
          .get(...queryIds);
        ghostCount = Number(ghRow?.cnt) || 0;
        ghostTotalBytes = Number(ghRow?.totB) || 0;
        ghostSavedBytes = Number(ghRow?.savedB) || 0;
      }

      const ghList = db
        .prepare(
          `SELECT file_path, file_size, cutoff_bytes, blocked_ts FROM ghost_interceptions WHERE session_id IN (${placeholders}) ORDER BY blocked_ts DESC LIMIT 3`,
        )
        .all(...queryIds);
      for (const g of ghList || []) {
        const fp = String(g.file_path || '');
        const base = path.basename(fp) || fp;
        const ts = Number(g.blocked_ts) || 0;
        const sb = Math.max(0, (Number(g.file_size) || 0) - (Number(g.cutoff_bytes) || 0));
        recentGhosts.push({
          fileName: base,
          fileSizeLabel: formatBytesExact(g.file_size),
          savedBytes: sb,
          savedTokens: Math.round(sb / 3.6),
          savedBytesLabel: formatBytesExact(sb),
          timeLabel: formatTimeHMS(ts),
        });
      }

      const frRow = db
        .prepare(
          `SELECT COUNT(*) AS cnt, COALESCE(SUM(COALESCE(byte_est, 0)), 0) AS readB FROM file_reads WHERE session_id IN (${placeholders})`,
        )
        .get(...queryIds);
      trackedFileReads = Number(frRow?.cnt) || 0;
      trackedReadBytes = Number(frRow?.readB) || 0;
    } catch {
      // ignore
    } finally {
      if (db) {
        try {
          db.close();
        } catch {}
      }
    }
  }

  const eventSavedTokens = Math.round(eventSavedBytes / 3.6);
  const ghostSavedTokens = Math.round(ghostSavedBytes / 3.6);
  const totalConvSavedBytes = eventSavedBytes + ghostSavedBytes + hookSavedBytes;
  const totalConvBlockedTokens =
    eventSavedTokens + ghostSavedTokens + hookSavedTokens + refillBlockedTokens;
  const skills = getSkillsSlimmerStatus();
  const ignores = getWorkspaceIgnoreStatus();
  const zeroFluffRuleActive = fs.existsSync(path.join(PLUGIN_ROOT, 'rules', 'token-zero-waste.md'));

  return {
    eventCount,
    eventRawBytes,
    eventReturnedBytes,
    eventSavedBytes,
    eventSavedTokens,
    eventSavedLabel: formatBytesExact(eventSavedBytes),
    ghostCount,
    ghostTotalBytes,
    ghostSavedBytes,
    ghostSavedTokens,
    ghostSavedLabel: formatBytesExact(ghostSavedBytes),
    recentGhosts,
    trackedFileReads,
    trackedReadBytes,
    trackedReadLabel: formatBytesExact(trackedReadBytes),
    hookCappedCount,
    hookJunkBlockedCount,
    hookSavedBytes,
    hookSavedTokens,
    hookSavedLabel: formatBytesExact(hookSavedBytes),
    recentHookBlocks,
    refillBlockedCount,
    refillBlockedTokens,
    totalConvInterceptions: eventCount + ghostCount + hookCappedCount + refillBlockedCount,
    totalConvSavedBytes,
    totalConvSavedLabel: formatBytesExact(totalConvSavedBytes),
    totalConvBlockedTokens,
    zeroFluffRuleActive,
    ignores: {
      totalProjects: ignores.totalProjects,
      protectedCount: ignores.protectedCount,
      missingCount: ignores.missingCount,
    },
    skills: {
      activeCount: skills.activeCount,
      archivedCount: skills.archivedCount,
      archivableCount: skills.archivableCount,
    },
  };
}

const _realTranscriptCache = new Map();
const _subagentTokenCache = new Map();
const _skillFileTranscriptCache = new Map();
const _skillMetaCache = new Map();
let _installedSkillsIndexCache = { at: 0, map: new Map() };

export const SKILL_FILE_PATH_RE =
  /([A-Za-z]:[\\/](?:[^\\/:*?"<>|\r\n]+[\\/])*?skills(?:\.archived-by-panel)?[\\/]([a-zA-Z0-9][a-zA-Z0-9._-]{0,63})[\\/]([a-zA-Z0-9._\-\\/]+\.(?:md|py|mjs|cjs|js|ts|ps1|sh|json|ya?ml|toml|txt|html|css)))(?=$|[\s"'`<>|*?,;)\]])/gi;

export function extractSkillFromSinglePath(rawPath = '') {
  const s = String(rawPath || '').trim();
  if (!s || (!s.includes('skills') && !s.includes('SKILL'))) return null;
  SKILL_FILE_PATH_RE.lastIndex = 0;
  const m = SKILL_FILE_PATH_RE.exec(s);
  if (!m) return null;
  return {
    fullPath: m[1],
    skillName: m[2],
    relFile: m[3].replace(/\\/g, '/'),
  };
}

function classifySkillOrigin(fullPath = '') {
  const norm = String(fullPath || '').replace(/\\/g, '/').toLowerCase();
  const builtinPlugin = norm.match(/\/antigravity\/builtin\/plugins\/([^/]+)\/skills\//);
  if (builtinPlugin) {
    return { sourceType: 'builtin-plugin', sourceLabel: `内置插件 · ${builtinPlugin[1]}` };
  }
  if (norm.includes('/antigravity/builtin/skills/')) {
    return { sourceType: 'builtin', sourceLabel: '官方内置' };
  }
  if (norm.includes('/plugins/migrated-settings/skills')) {
    return { sourceType: 'migrated', sourceLabel: '扩展技能库' };
  }
  const userPlugin = norm.match(/\/config\/plugins\/([^/]+)\/skills\//);
  if (userPlugin) {
    return { sourceType: 'plugin', sourceLabel: `插件 · ${userPlugin[1]}` };
  }
  if (norm.includes('/.gemini/config/skills/')) {
    return { sourceType: 'global', sourceLabel: '全局自定义' };
  }
  if (/\/[._]agents?\/skills\//.test(norm)) {
    return { sourceType: 'workspace', sourceLabel: '工作区技能' };
  }
  return { sourceType: 'other', sourceLabel: '本地技能' };
}

function parseYamlSkillDescription(rawHead = '') {
  const fm = String(rawHead || '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fm) return '';
  const body = fm[1];
  const blockMatch = body.match(/^description\s*:\s*[>|][-+]?\s*\r?\n((?:[ \t]+.*(?:\r?\n|$))+)/m);
  if (blockMatch && blockMatch[1]) {
    return blockMatch[1].replace(/\s+/g, ' ').trim().slice(0, 110);
  }
  const inlineMatch = body.match(/^description\s*:\s*(.+)$/m);
  if (inlineMatch && inlineMatch[1]) {
    const val = inlineMatch[1].trim().replace(/^["']|["']$/g, '').trim();
    if (val && !/^[>|][-+]?$/.test(val)) {
      return val.replace(/\s+/g, ' ').slice(0, 110);
    }
  }
  return '';
}

function resolveSkillDirAndMeta(fullPath = '', skillName = '') {
  const cacheKey = `${skillName.toLowerCase()}::${fullPath.toLowerCase()}`;
  if (_skillMetaCache.has(cacheKey)) return _skillMetaCache.get(cacheKey);

  const origin = classifySkillOrigin(fullPath);
  const norm = String(fullPath || '').replace(/\//g, '\\');
  const marker = `\\${skillName}\\`;
  const idx = norm.toLowerCase().lastIndexOf(marker.toLowerCase());
  const candidateDirs = [];
  if (idx >= 0) {
    const dir = norm.slice(0, idx + marker.length - 1);
    candidateDirs.push(dir);
    if (dir.includes('\\skills\\')) {
      candidateDirs.push(dir.replace('\\skills\\', '\\skills.archived-by-panel\\'));
    } else if (dir.includes('\\skills.archived-by-panel\\')) {
      candidateDirs.push(dir.replace('\\skills.archived-by-panel\\', '\\skills\\'));
    }
  }

  let description = '';
  for (const d of candidateDirs) {
    for (const fn of ['SKILL.md', 'skill.md']) {
      const mdPath = path.join(d, fn);
      try {
        if (fs.existsSync(mdPath)) {
          const fd = fs.openSync(mdPath, 'r');
          try {
            const buf = Buffer.alloc(3072);
            const n = fs.readSync(fd, buf, 0, buf.length, 0);
            description = parseYamlSkillDescription(buf.toString('utf8', 0, n));
          } finally {
            fs.closeSync(fd);
          }
          if (description) break;
        }
      } catch {}
    }
    if (description) break;
  }

  const meta = { ...origin, description };
  if (_skillMetaCache.size >= 256) {
    const first = _skillMetaCache.keys().next().value;
    if (first) _skillMetaCache.delete(first);
  }
  _skillMetaCache.set(cacheKey, meta);
  return meta;
}

function getInstalledSkillsIndex() {
  const now = Date.now();
  if (_installedSkillsIndexCache.map.size > 0 && now - _installedSkillsIndexCache.at < 30000) {
    return _installedSkillsIndexCache.map;
  }
  const map = new Map();
  const home = os.homedir();
  const roots = [
    path.join(home, '.gemini', 'antigravity', 'builtin', 'skills'),
    path.join(home, '.gemini', 'config', 'skills'),
  ];
  const pluginsRoot = path.join(home, '.gemini', 'config', 'plugins');
  try {
    if (fs.existsSync(pluginsRoot)) {
      for (const pName of fs.readdirSync(pluginsRoot)) {
        roots.push(path.join(pluginsRoot, pName, 'skills'));
      }
    }
  } catch {}
  const builtinPluginsRoot = path.join(home, '.gemini', 'antigravity', 'builtin', 'plugins');
  try {
    if (fs.existsSync(builtinPluginsRoot)) {
      for (const pName of fs.readdirSync(builtinPluginsRoot)) {
        roots.push(path.join(builtinPluginsRoot, pName, 'skills'));
      }
    }
  } catch {}

  for (const r of roots) {
    try {
      if (!fs.existsSync(r)) continue;
      for (const sName of fs.readdirSync(r)) {
        const md = fs.existsSync(path.join(r, sName, 'SKILL.md'))
          ? path.join(r, sName, 'SKILL.md')
          : fs.existsSync(path.join(r, sName, 'skill.md'))
          ? path.join(r, sName, 'skill.md')
          : '';
        if (md && !map.has(sName.toLowerCase())) {
          map.set(sName.toLowerCase(), { skillName: sName, mdPath: md });
        }
      }
    } catch {}
  }
  _installedSkillsIndexCache = { at: now, map };
  return map;
}

const AUTHORING_WRITE_TOOLS = new Set([
  'write_file',
  'edit_file',
  'replace_file_content',
  'multi_replace_file_content',
  'write_to_file',
  'delete_file',
]);

function unwrapArgValueToString(rawVal) {
  if (typeof rawVal === 'string') {
    if (rawVal.startsWith('"') || rawVal.startsWith('{') || rawVal.startsWith('[')) {
      try {
        const parsed = JSON.parse(rawVal);
        return typeof parsed === 'string' ? parsed : JSON.stringify(parsed);
      } catch {
        return rawVal;
      }
    }
    return rawVal;
  }
  return JSON.stringify(rawVal ?? '');
}

function extractSkillHitsFromToolCalls(toolCalls, stepMeta) {
  if (!Array.isArray(toolCalls)) return [];
  const hits = [];
  const seenInStep = new Set();

  for (const tc of toolCalls) {
    if (!tc || typeof tc !== 'object') continue;
    const rawTool = String(tc.name || '');
    if (AUTHORING_WRITE_TOOLS.has(rawTool)) continue;
    const argsObj = tc.args || tc.arguments;
    if (!argsObj || typeof argsObj !== 'object') continue;

    let effectiveTool = rawTool;
    if (rawTool === 'call_mcp_tool') {
      const inner = unwrapArgValueToString(argsObj.ToolName || '');
      if (inner) effectiveTool = inner;
      if (AUTHORING_WRITE_TOOLS.has(effectiveTool) || effectiveTool === 'apply_edits') continue;
    }

    const startL = unwrapArgValueToString(argsObj.StartLine ?? argsObj.start_line ?? '').replace(/\D/g, '');
    const endL = unwrapArgValueToString(argsObj.EndLine ?? argsObj.end_line ?? '').replace(/\D/g, '');

    for (const val of Object.values(argsObj)) {
      const str = unwrapArgValueToString(val);
      if (!str.includes('skills') && !str.includes('SKILL')) continue;
      SKILL_FILE_PATH_RE.lastIndex = 0;
      let m;
      while ((m = SKILL_FILE_PATH_RE.exec(str)) !== null) {
        const fullPath = m[1];
        const skillName = m[2];
        const relFile = m[3].replace(/\\/g, '/');
        const dedupKey = `${skillName.toLowerCase()}::${relFile.toLowerCase()}::${effectiveTool}`;
        if (seenInStep.has(dedupKey)) continue;
        seenInStep.add(dedupKey);

        const lowerRel = relFile.toLowerCase();
        const actionKind =
          lowerRel === 'skill.md'
            ? 'main'
            : /\.(?:py|mjs|cjs|js|ts|ps1|sh)$/.test(lowerRel)
            ? 'script'
            : 'ref';

        let rangeLabel = '';
        if (startL || endL) {
          rangeLabel = `L${startL || '1'}-${endL || '末'}`;
        } else {
          try {
            if (fs.existsSync(fullPath)) {
              rangeLabel = formatBytesExact(fs.statSync(fullPath).size);
            }
          } catch {}
        }

        const meta = resolveSkillDirAndMeta(fullPath, skillName);
        hits.push({
          stepIndex: stepMeta.stepIndex,
          tsMs: stepMeta.tsMs,
          timeLabel: stepMeta.timeLabel,
          model: stepMeta.model,
          actor: stepMeta.actor,
          isSubagent: stepMeta.isSubagent,
          toolName: effectiveTool,
          skillName,
          relFile,
          actionKind,
          rangeLabel,
          sourceType: meta.sourceType,
          sourceLabel: meta.sourceLabel,
          description: meta.description,
        });
      }
    }
  }
  return hits;
}

function scanSingleTranscriptSkillEvents(transcriptPath, actor, isSubagent) {
  const effectivePath = resolveCompactTranscriptPath(transcriptPath);
  if (!effectivePath || !fs.existsSync(effectivePath)) return [];
  let st;
  try {
    st = fs.statSync(effectivePath);
  } catch {
    return [];
  }
  if (st.size <= 0) return [];
  const cacheKey = `${effectivePath}::${actor}`;
  const cached = _skillFileTranscriptCache.get(cacheKey);
  if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) {
    return cached.events;
  }

  let raw;
  try {
    raw = fs.readFileSync(effectivePath, 'utf8');
  } catch {
    return [];
  }

  const hasSkillPathFast = raw.includes('skills') || raw.includes('SKILL');
  const hasSlashFast = !isSubagent && raw.includes('"/');
  if (!hasSkillPathFast && !hasSlashFast) {
    _skillFileTranscriptCache.set(cacheKey, { mtimeMs: st.mtimeMs, size: st.size, events: [] });
    return [];
  }

  const installedIndex = getInstalledSkillsIndex();
  const events = [];
  let currentModel = '';
  const lines = raw.split(/\r?\n/);

  for (const l of lines) {
    if (!l) continue;
    const lineMayHaveSkill = l.includes('skills') || l.includes('SKILL');
    const lineMayHaveUser = !isSubagent && l.includes('"USER_INPUT"');
    if (!lineMayHaveSkill && !lineMayHaveUser && !l.includes('"model"')) continue;

    let o;
    try {
      o = JSON.parse(l);
    } catch {
      continue;
    }
    if (o.type === 'PLANNER_RESPONSE' && o.model) {
      currentModel = String(o.model);
    }

    if (lineMayHaveUser && o.type === 'USER_INPUT' && typeof o.content === 'string') {
      const clean = o.content
        .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, '')
        .replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/gi, '')
        .replace(/<USER_REQUEST>|<\/USER_REQUEST>/gi, '')
        .trim();
      const sm = clean.match(/^\/([a-zA-Z0-9][a-zA-Z0-9._-]{1,63})(?:\s|$)/);
      if (sm) {
        const hitInfo = installedIndex.get(sm[1].toLowerCase());
        if (hitInfo) {
          const tsMs = o.created_at ? Date.parse(o.created_at) : 0;
          const meta = resolveSkillDirAndMeta(hitInfo.mdPath, hitInfo.skillName);
          events.push({
            stepIndex: Number.isFinite(Number(o.step_index)) ? Number(o.step_index) : 0,
            tsMs,
            timeLabel: formatTimeHMS(tsMs),
            model: currentModel,
            actor,
            isSubagent: false,
            toolName: 'user_slash',
            skillName: hitInfo.skillName,
            relFile: `/${hitInfo.skillName}`,
            actionKind: 'slash',
            rangeLabel: '用户指令',
            sourceType: meta.sourceType,
            sourceLabel: meta.sourceLabel,
            description: meta.description,
          });
        }
      }
      continue;
    }

    if (lineMayHaveSkill && o.type === 'PLANNER_RESPONSE' && Array.isArray(o.tool_calls)) {
      const tsMs = o.created_at ? Date.parse(o.created_at) : 0;
      const stepHits = extractSkillHitsFromToolCalls(o.tool_calls, {
        stepIndex: Number.isFinite(Number(o.step_index)) ? Number(o.step_index) : 0,
        tsMs,
        timeLabel: formatTimeHMS(tsMs),
        model: String(o.model || currentModel || ''),
        actor,
        isSubagent,
      });
      if (stepHits.length > 0) {
        events.push(...stepHits);
      }
    }
  }

  if (_skillFileTranscriptCache.size >= 160) {
    const oldest = _skillFileTranscriptCache.keys().next().value;
    if (oldest) _skillFileTranscriptCache.delete(oldest);
  }
  _skillFileTranscriptCache.set(cacheKey, { mtimeMs: st.mtimeMs, size: st.size, events });
  return events;
}

export function analyzeConversationSkillInvocations(conversationId = '', transcriptPath = '', activeHookSkill = '') {
  const allEvents = [];
  if (transcriptPath) {
    allEvents.push(...scanSingleTranscriptSkillEvents(transcriptPath, '主对话', false));
  }

  // Also scan ALL real descendant subagents (including nested subagents) via shared cached lookup
  if (conversationId) {
    const descendants = getConversationDescendantEntries(conversationId);
    const brainDir = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
    for (const ch of descendants) {
      const cid = ch.id;
      if (!cid) continue;
      const ctp = path.join(brainDir, cid, '.system_generated', 'logs', 'transcript.jsonl');
      const label = `子代理 ${ch.agentName} #${cid.slice(0, 6)}`;
      const chEvents = scanSingleTranscriptSkillEvents(ctp, label, true);
      if (chEvents.length > 0) {
        allEvents.push(...chEvents);
      }
    }
  }

  allEvents.sort((a, b) => {
    if (a.tsMs && b.tsMs && a.tsMs !== b.tsMs) return a.tsMs - b.tsMs;
    return a.stepIndex - b.stepIndex;
  });

  const bySkill = new Map();
  let mainCalls = 0;
  let subagentCalls = 0;

  for (const ev of allEvents) {
    if (ev.isSubagent) subagentCalls += 1;
    else mainCalls += 1;

    const key = ev.skillName.toLowerCase();
    let rec = bySkill.get(key);
    if (!rec) {
      rec = {
        skillName: ev.skillName,
        sourceType: ev.sourceType,
        sourceLabel: ev.sourceLabel,
        description: ev.description,
        callCount: 0,
        mainCount: 0,
        subagentCount: 0,
        filesSet: new Set(),
        actorsSet: new Set(),
        actionKindsSet: new Set(),
        firstStep: ev.stepIndex,
        lastStep: ev.stepIndex,
        lastTsMs: ev.tsMs,
        lastTimeLabel: ev.timeLabel,
        lastModel: ev.model,
      };
      bySkill.set(key, rec);
    }
    rec.callCount += 1;
    if (ev.isSubagent) rec.subagentCount += 1;
    else rec.mainCount += 1;
    rec.filesSet.add(ev.relFile);
    rec.actorsSet.add(ev.actor);
    rec.actionKindsSet.add(ev.actionKind);
    if (!rec.description && ev.description) rec.description = ev.description;
    if (ev.tsMs >= rec.lastTsMs) {
      rec.lastTsMs = ev.tsMs;
      rec.lastStep = ev.stepIndex;
      rec.lastTimeLabel = ev.timeLabel || rec.lastTimeLabel;
      rec.lastModel = ev.model || rec.lastModel;
    }
  }

  const totalCalls = allEvents.length;
  const rawList = [...bySkill.values()].sort((a, b) => {
    if (b.callCount !== a.callCount) return b.callCount - a.callCount;
    return b.lastTsMs - a.lastTsMs;
  });
  const maxCalls = rawList.length > 0 ? Math.max(1, rawList[0].callCount) : 1;

  const skills = rawList.map((r) => ({
    skillName: r.skillName,
    sourceType: r.sourceType,
    sourceLabel: r.sourceLabel,
    description: r.description,
    callCount: r.callCount,
    mainCount: r.mainCount,
    subagentCount: r.subagentCount,
    barWidthPct: Math.max(10, Math.round((r.callCount / maxCalls) * 100)),
    shareOfTotalPct: totalCalls > 0 ? Math.round((r.callCount / totalCalls) * 1000) / 10 : 0,
    filesRead: [...r.filesSet],
    actors: [...r.actorsSet],
    actionKinds: [...r.actionKindsSet],
    firstStep: r.firstStep,
    lastStep: r.lastStep,
    lastTimeLabel: r.lastTimeLabel,
    lastModel: r.lastModel,
    isCurrentlyActive:
      Boolean(activeHookSkill) && activeHookSkill.toLowerCase() === r.skillName.toLowerCase(),
  }));

  return {
    uniqueCount: skills.length,
    totalCalls,
    mainCalls,
    subagentCalls,
    activeSkillName: activeHookSkill || '',
    skills,
    timeline: allEvents.slice(-10).reverse(),
  };
}

function extractRealToolNamesFromCalls(toolCalls) {
  if (!Array.isArray(toolCalls)) return [];
  const out = [];
  for (const c of toolCalls) {
    if (!c || typeof c !== 'object' || !c.name) continue;
    const n = String(c.name);
    if (n === 'call_mcp_tool') {
      const argObj = c.args || c.arguments || {};
      const inner = typeof argObj?.ToolName === 'string' && argObj.ToolName.trim() ? argObj.ToolName.trim() : 'call_mcp_tool';
      out.push(inner);
    } else {
      out.push(n);
    }
  }
  return out;
}

function cleanUserPromptPreview(raw = '') {
  const clean = String(raw || '')
    .replace(/<ADDITIONAL_METADATA>[\s\S]*?<\/ADDITIONAL_METADATA>/gi, '')
    .replace(/<USER_SETTINGS_CHANGE>[\s\S]*?<\/USER_SETTINGS_CHANGE>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  return clean.length > 36 ? `${clean.slice(0, 36)}...` : clean;
}

export function analyzeRealConversationTranscript(transcriptPath = '') {
  const effectivePath = resolveCompactTranscriptPath(transcriptPath);
  if (!effectivePath || !fs.existsSync(effectivePath)) return null;
  let st;
  try {
    st = fs.statSync(effectivePath);
  } catch {
    return null;
  }
  const hit = _realTranscriptCache.get(effectivePath);
  if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) {
    return hit.data;
  }

  let lines;
  try {
    lines = fs.readFileSync(effectivePath, 'utf8').split(/\r?\n/);
  } catch {
    return null;
  }

  let userTurns = 0;
  let llmCalls = 0;
  let keepalivePings = 0;
  let keepaliveFailedPings = 0;
  let turnOpen = false;
  let inKeepalivePing = false;
  let hadCheckpoint = false;
  let currentModel = '';
  let lastRealTool = '';
  let rawCachedTokens = 0;
  let rawUncachedInputTokens = 0;
  let rawOutputTokens = 0;
  let spentCachedTokens = 0;
  let spentUncachedInputTokens = 0;
  let spentOutputTokens = 0;
  let spentStepCount = 0;
  let keepaliveSpentTokens = 0;
  let keepaliveSpentNetNew = 0;
  let refillWasteTokens = 0;
  let reworkWasteTokens = 0;
  let fluffWasteTokens = 0;
  let wastedTotalTokens = 0;
  let wastedNetNewTokens = 0;
  let prevGenericHadError = false;
  let prevStepHadDupRead = false;
  let checkpointSpentTokens = 0;
  let checkpointCount = 0;
  let curTurn = {
    turnIndex: 0,
    startStepIndex: 0,
    startTsMs: 0,
    startTimeLabel: '',
    promptPreview: '',
    steps: 0,
    cacheReadTokens: 0,
    uncachedInputTokens: 0,
    outputTokens: 0,
    totalAllTokens: 0,
    netNewTokens: 0,
    effectiveTotalTokens: 0,
    effectiveNetNewTokens: 0,
    wastedTotalTokens: 0,
    wastedNetNewTokens: 0,
    checkpointTokens: 0,
  };
  let warmTotal = 0;
  let warmCached = 0;
  let warmSteadyCalls = 0;
  let ge95Count = 0;
  let ge98Count = 0;
  let ge99Count = 0;
  let coldDrops = 0;
  let replicaDrops = 0;
  let modelSwitchCount = 0;
  let prev = null;
  const steadyDeltas = [];
  const lossBuckets = createLossBuckets();
  const modelsMap = new Map();
  const spentModelsMap = new Map();
  const curTurnModelsMap = new Map();
  const turnHistory = [];
  const allSteps = [];
  const switchEvents = [];
  const coldEvents = [];
  const replicaEvents = [];
  let toolErrorCount = 0;
  let turnToolErrorCount = 0;
  let duplicateReadCount = 0;
  let turnDuplicateReadCount = 0;
  let fluffMatches = 0;
  let turnFluffMatches = 0;
  let estFluffTokens = 0;
  const seenFileReads = new Set();
  const toolTokenAttr = new Map();
  let prevToolsForAttr = [];
  const checkpointHistory = [];
  let pendingCheckpointRec = null;
  let stepsSinceLastCheckpoint = 0;
  const recentGoals = [];
  const editedFilesOrder = [];
  const readFilesOrder = [];
  const convSkillsSet = new Set();
  let lastVerifyCmd = '';
  let lastTurnErrorHint = '';

  const FLUFF_PHRASE_RE =
    /(好的[，,！!。]?\s*(?:我明白了|我这就|没问题|我马上|我来帮你|下面我来|非常乐意)?|没问题[，,！!。]?\s*(?:我来|马上|我这就|现在)?|当然可以[，,！!。]?|非常乐意(?:为您|帮你)|很高兴为您|感谢您的(?:信任|提问|耐心)|接下来我将为您|为您总结如下|以下是详细(?:说明|介绍)|希望这?(?:个回答)?对[您你]有所?帮助|如果(?:您|你)?还有(?:任何)?其他问题[，,]?请?随时(?:告诉我|联系|问我)|还有什么我可以帮|Sure,\s*I(?:'d| would) be happy to|Certainly!|Of course!|Great question!|Happy to help|I hope this helps|Let me know if you need anything else)/gi;

  function addSpentModel(modelKey, { cached, inp, outTok, stepIndex, includeInTurn }) {
    const key = modelKey || '__unknown__';
    const allTok = cached + inp + outTok;
    const netTok = inp + outTok;
    let rec = spentModelsMap.get(key);
    if (!rec) {
      rec = {
        model: key,
        mainSteps: 0,
        cacheReadTokens: 0,
        uncachedInputTokens: 0,
        outputTokens: 0,
        totalAllTokens: 0,
        netNewTokens: 0,
        wastedTotalTokens: 0,
        lastStepIndex: stepIndex,
      };
      spentModelsMap.set(key, rec);
    }
    rec.mainSteps += 1;
    rec.cacheReadTokens += cached;
    rec.uncachedInputTokens += inp;
    rec.outputTokens += outTok;
    rec.totalAllTokens += allTok;
    rec.netNewTokens += netTok;
    rec.lastStepIndex = stepIndex;

    if (includeInTurn) {
      let tRec = curTurnModelsMap.get(key);
      if (!tRec) {
        tRec = { steps: 0, totalAllTokens: 0, netNewTokens: 0 };
        curTurnModelsMap.set(key, tRec);
      }
      tRec.steps += 1;
      tRec.totalAllTokens += allTok;
      tRec.netNewTokens += netTok;
    }
  }

  function addModelWaste(modelKey, wasteTok) {
    if (!wasteTok || wasteTok <= 0) return;
    const rec = spentModelsMap.get(modelKey || '__unknown__');
    if (rec) rec.wastedTotalTokens += wasteTok;
  }

  for (const l of lines) {
    if (!l) continue;
    if (l.includes('CHECKPOINT') || l.includes('CONTEXT_SUMMARY')) {
      hadCheckpoint = true;
    }
    // Fast-path: skip JSON.parse on huge non-error GENERIC tool-output lines (saves ~60% parse time on 20MB+ logs!)
    if (l.includes('"type":"GENERIC"') && !l.includes('"type":"PLANNER_RESPONSE"')) {
      if (!inKeepalivePing) {
        turnOpen = true;
        if (
          /Command exited with code [1-9]\d*|\b(?:SyntaxError|TypeError|ReferenceError|ENOENT):|Edit failed|target not found|failed with exit code [1-9]\d*/i.test(
            l,
          )
        ) {
          try {
            const go = JSON.parse(l);
            if (go.type === 'GENERIC') {
              const gc = typeof go.content === 'string' ? go.content : '';
              if (
                gc &&
                /Command exited with code [1-9]\d*|\b(?:SyntaxError|TypeError|ReferenceError|ENOENT):|Edit failed|target not found|failed with exit code [1-9]\d*/i.test(
                  gc,
                )
              ) {
                toolErrorCount += 1;
                turnToolErrorCount += 1;
                prevGenericHadError = true;
                const errLine = gc
                  .split(/\r?\n/)
                  .find(
                    (ln) =>
                      !/Command exited with code 0\b/i.test(ln) &&
                      /Command exited with code [1-9]\d*|\b(?:SyntaxError|TypeError|ReferenceError|ENOENT):|Edit failed|target not found|failed with exit code [1-9]\d*/i.test(
                        ln,
                      ),
                  );
                if (errLine) lastTurnErrorHint = errLine.trim().slice(0, 80);
              }
            }
          } catch {}
        }
      }
      continue;
    }
    let o;
    try {
      o = JSON.parse(l);
    } catch {
      continue;
    }
    const t = o.type;
    if (t === 'USER_INPUT') {
      const content = typeof o.content === 'string' ? o.content : '';
      if (content.includes('agy-dart TTL')) {
        inKeepalivePing = true;
      } else {
        if (curTurn.steps > 0 || curTurn.totalAllTokens > 0) {
          turnHistory.push({
            turnIndex: curTurn.turnIndex,
            startTimeLabel: curTurn.startTimeLabel,
            promptPreview: curTurn.promptPreview,
            steps: curTurn.steps,
            totalAllTokens: curTurn.totalAllTokens,
            netNewTokens: curTurn.netNewTokens,
            effectiveTotalTokens: curTurn.effectiveTotalTokens,
            wastedTotalTokens: curTurn.wastedTotalTokens,
            effectiveRatePct:
              curTurn.totalAllTokens > 0
                ? Math.round((curTurn.effectiveTotalTokens / curTurn.totalAllTokens) * 1000) / 10
                : 0,
          });
          if (turnHistory.length > 20) turnHistory.shift();
        }
        inKeepalivePing = false;
        userTurns += 1;
        turnOpen = true;
        turnToolErrorCount = 0;
        turnDuplicateReadCount = 0;
        turnFluffMatches = 0;
        lastTurnErrorHint = '';
        prevGenericHadError = false;
        prevStepHadDupRead = false;
        curTurnModelsMap.clear();
        prevToolsForAttr = [];
        const cleanGoal = stripLosslessCompactWrapper(content);
        if (cleanGoal && !/^(继续|继续完成|ok|yes|好)$/i.test(cleanGoal)) {
          const clipped = cleanGoal.slice(0, 90) + (cleanGoal.length > 90 ? '...' : '');
          if (recentGoals[recentGoals.length - 1] !== clipped) {
            recentGoals.push(clipped);
            if (recentGoals.length > 3) recentGoals.shift();
          }
        }
        const uTsMs = o.created_at ? Date.parse(o.created_at) : 0;
        const uStep = Number.isFinite(Number(o.step_index)) ? Number(o.step_index) : allSteps.length;
        curTurn = {
          turnIndex: userTurns,
          startStepIndex: uStep,
          startTsMs: uTsMs,
          startTimeLabel: formatTimeHMS(uTsMs),
          promptPreview: cleanUserPromptPreview(content),
          steps: 0,
          cacheReadTokens: 0,
          uncachedInputTokens: 0,
          outputTokens: 0,
          totalAllTokens: 0,
          netNewTokens: 0,
          effectiveTotalTokens: 0,
          effectiveNetNewTokens: 0,
          wastedTotalTokens: 0,
          wastedNetNewTokens: 0,
          checkpointTokens: 0,
        };
      }
      continue;
    }
    if (t === 'CHECKPOINT') {
      hadCheckpoint = true;
      const cInp = Math.max(0, Number(o.input_tokens) || 0);
      const cCached = Math.max(0, Number(o.cache_read_tokens) || 0);
      const cOut = Math.max(0, Number(o.output_tokens) || 0);
      const cAll = cInp + cCached + cOut;
      if (cAll > 0) {
        spentCachedTokens += cCached;
        spentUncachedInputTokens += cInp;
        spentOutputTokens += cOut;
        spentStepCount += 1;
        checkpointSpentTokens += cAll;
        checkpointCount += 1;
        curTurn.cacheReadTokens += cCached;
        curTurn.uncachedInputTokens += cInp;
        curTurn.outputTokens += cOut;
        curTurn.totalAllTokens += cAll;
        curTurn.netNewTokens += cInp + cOut;
        curTurn.effectiveTotalTokens += cAll;
        curTurn.effectiveNetNewTokens += cInp + cOut;
        curTurn.checkpointTokens += cAll;
        const cpModelKey = String(o.model || '').trim() || '__checkpoint__';
        const cpStep = Number.isFinite(Number(o.step_index)) ? Number(o.step_index) : allSteps.length;
        const cpTsMs = o.created_at ? Date.parse(o.created_at) : 0;
        const cpTimeLabel = formatTimeHMS(cpTsMs);
        addSpentModel(cpModelKey, {
          cached: cCached,
          inp: cInp,
          outTok: cOut,
          stepIndex: cpStep,
          includeInTurn: true,
        });
        pendingCheckpointRec = {
          stepIndex: cpStep,
          timeLabel: cpTimeLabel,
          beforeTokens: Math.max(prev?.total || 0, cInp + cCached),
          checkpointBurnTokens: cAll,
          afterTokens: 0,
          savedContextTokens: 0,
          shrinkRatioPct: 0,
        };
        checkpointHistory.push(pendingCheckpointRec);
        stepsSinceLastCheckpoint = 0;
      }
      continue;
    }
    if (t === 'SYSTEM_MESSAGE') {
      const content = typeof o.content === 'string' ? o.content : '';
      if (content.includes('agy-dart TTL')) {
        inKeepalivePing = true;
      }
      continue;
    }
    if (t === 'GENERIC') {
      if (!inKeepalivePing) {
        turnOpen = true;
        const gc = typeof o.content === 'string' ? o.content : '';
        if (
          gc &&
          /Command exited with code [1-9]\d*|\b(?:SyntaxError|TypeError|ReferenceError|ENOENT):|Edit failed|target not found|failed with exit code [1-9]\d*/i.test(
            gc,
          )
        ) {
          toolErrorCount += 1;
          turnToolErrorCount += 1;
          prevGenericHadError = true;
          const errLine = gc
            .split(/\r?\n/)
            .find(
              (ln) =>
                !/Command exited with code 0\b/i.test(ln) &&
                /Command exited with code [1-9]\d*|\b(?:SyntaxError|TypeError|ReferenceError|ENOENT):|Edit failed|target not found|failed with exit code [1-9]\d*/i.test(
                  ln,
                ),
            );
          if (errLine) lastTurnErrorHint = errLine.trim().slice(0, 80);
        }
      }
      continue;
    }
    if (t === 'ERROR_MESSAGE') {
      if (!inKeepalivePing) {
        toolErrorCount += 1;
        turnToolErrorCount += 1;
        prevGenericHadError = true;
      }
      continue;
    }
    if (t !== 'PLANNER_RESPONSE') continue;

    const tools = extractRealToolNamesFromCalls(o.tool_calls);
    if (o.error && !inKeepalivePing) {
      toolErrorCount += 1;
      turnToolErrorCount += 1;
      prevGenericHadError = true;
    }
    let thisStepTriggeredDupRead = false;
    if (!inKeepalivePing && Array.isArray(o.tool_calls)) {
      for (const tc of o.tool_calls) {
        if (!tc || typeof tc !== 'object') continue;
        const tn = String(tc.name || '');
        const a = tc.args || tc.arguments || {};
        const normTrackPath = (rawP) => {
          let pStr = String(rawP || '').trim();
          if (pStr.startsWith('"') && pStr.endsWith('"')) {
            try {
              pStr = JSON.parse(pStr);
            } catch {
              pStr = pStr.slice(1, -1);
            }
          }
          pStr = String(pStr || '').replace(/\\\\/g, '\\').replace(/^["']+|["']+$/g, '').trim();
          if (!pStr || /brain[\\/][^\\/]+[\\/](?:\.system_generated|scratch)[\\/]/i.test(pStr)) return '';
          return pStr;
        };
        const normPathKey = (rawP) => {
          let pStr = String(rawP || '').trim();
          if (pStr.startsWith('"') && pStr.endsWith('"')) {
            try {
              pStr = JSON.parse(pStr);
            } catch {
              pStr = pStr.slice(1, -1);
            }
          }
          return String(pStr || '').replace(/\\\\/g, '\\').replace(/^["']+|["']+$/g, '').replace(/\\/g, '/').trim().toLowerCase();
        };
        if (tn === 'read_file' && typeof a.Path === 'string' && a.Path.trim()) {
          const tpClean = normTrackPath(a.Path);
          if (tpClean && !/SKILL\.md$/i.test(tpClean)) {
            const idx = readFilesOrder.indexOf(tpClean);
            if (idx >= 0) readFilesOrder.splice(idx, 1);
            readFilesOrder.push(tpClean);
            if (readFilesOrder.length > 8) readFilesOrder.shift();
          }
          const readKey = `${normPathKey(a.Path)}|${a.StartLine ?? ''}|${a.EndLine ?? ''}`;
          if (seenFileReads.has(readKey)) {
            duplicateReadCount += 1;
            turnDuplicateReadCount += 1;
            thisStepTriggeredDupRead = true;
          } else {
            seenFileReads.add(readKey);
          }
        } else if (
          (tn === 'edit_file' || tn === 'write_file') &&
          typeof a.Path === 'string' &&
          a.Path.trim()
        ) {
          const tpClean = normTrackPath(a.Path);
          if (tpClean) {
            const idx = editedFilesOrder.indexOf(tpClean);
            if (idx >= 0) editedFilesOrder.splice(idx, 1);
            editedFilesOrder.push(tpClean);
            if (editedFilesOrder.length > 6) editedFilesOrder.shift();
          }
          const prefix = `${normPathKey(a.Path)}|`;
          for (const k of [...seenFileReads]) {
            if (k.startsWith(prefix)) seenFileReads.delete(k);
          }
        } else if (tn === 'run_command' && typeof a.CommandLine === 'string') {
          const cl = a.CommandLine.trim();
          if (/\b(build|test|check|validate|lint|tsc|pytest|cargo|go test|npm run)\b/i.test(cl)) {
            lastVerifyCmd = cl.replace(/\s+/g, ' ').slice(0, 72);
          }
        }
      }
    }
    const stepIndex = Number.isFinite(Number(o.step_index)) ? Number(o.step_index) : allSteps.length;
    const tsMs = o.created_at ? Date.parse(o.created_at) : 0;
    const timeLabel = formatTimeHMS(tsMs);
    const stepSkillHits =
      l.includes('skills') || l.includes('SKILL')
        ? extractSkillHitsFromToolCalls(o.tool_calls, {
            stepIndex,
            tsMs,
            timeLabel,
            model: String(o.model || currentModel || ''),
            actor: '主对话',
            isSubagent: false,
          })
        : [];
    const skillsTouched = [...new Set(stepSkillHits.map((h) => h.skillName))];
    for (const skName of skillsTouched) convSkillsSet.add(skName);
    const inp = Math.max(0, Number(o.input_tokens) || 0);
    const cached = Math.max(0, Number(o.cache_read_tokens) || 0);
    const outTok = Math.max(0, Number(o.output_tokens) || 0);
    const tot = inp + cached;
    const stepAll = cached + inp + outTok;
    const model = String(o.model || currentModel || '').trim();

    const wasKeepalive = inKeepalivePing;
    if (stepAll > 0) {
      spentCachedTokens += cached;
      spentUncachedInputTokens += inp;
      spentOutputTokens += outTok;
      spentStepCount += 1;
      addSpentModel(model || '__unknown__', {
        cached,
        inp,
        outTok,
        stepIndex,
        includeInTurn: !wasKeepalive,
      });
    }

    let stepFluffTok = 0;
    if (!wasKeepalive && typeof o.content === 'string' && o.content.length > 0) {
      const stripped = o.content.replace(/```[\s\S]*?```/g, '');
      FLUFF_PHRASE_RE.lastIndex = 0;
      let fm;
      while ((fm = FLUFF_PHRASE_RE.exec(stripped)) !== null) {
        fluffMatches += 1;
        turnFluffMatches += 1;
        const fTok = Math.max(2, Math.round(Buffer.byteLength(fm[0], 'utf8') / 3.2));
        estFluffTokens += fTok;
        stepFluffTok += fTok;
      }
      stepFluffTok = Math.min(outTok, stepFluffTok);
    }

    if (inKeepalivePing) {
      keepalivePings += 1;
      keepaliveSpentTokens += stepAll;
      keepaliveSpentNetNew += inp + outTok;
      wastedTotalTokens += stepAll;
      wastedNetNewTokens += inp + outTok;
      addModelWaste(model || '__unknown__', stepAll);
      if (tot > 0 && cached / tot < 0.5) {
        keepaliveFailedPings += 1;
        inKeepalivePing = false;
        continue;
      }
      inKeepalivePing = false;
    }

    if (!wasKeepalive && stepAll > 0) {
      curTurn.steps += 1;
      curTurn.cacheReadTokens += cached;
      curTurn.uncachedInputTokens += inp;
      curTurn.outputTokens += outTok;
      curTurn.totalAllTokens += stepAll;
      curTurn.netNewTokens += inp + outTok;
    }

    turnOpen = tools.length > 0 || (Array.isArray(o.truncated_fields) && o.truncated_fields.includes('tool_calls'));
    if (tools.length > 0) {
      lastRealTool = tools[tools.length - 1];
    }
    if (model) currentModel = model;
    if (tot <= 0) {
      if (!wasKeepalive && stepAll > 0) {
        const sw = Math.min(stepAll, stepFluffTok);
        fluffWasteTokens += sw;
        wastedTotalTokens += sw;
        wastedNetNewTokens += sw;
        addModelWaste(model || '__unknown__', sw);
        curTurn.wastedTotalTokens += sw;
        curTurn.wastedNetNewTokens += sw;
        curTurn.effectiveTotalTokens += stepAll - sw;
        curTurn.effectiveNetNewTokens += (inp + outTok) - sw;
      }
      prevGenericHadError = false;
      prevStepHadDupRead = thisStepTriggeredDupRead;
      continue;
    }

    const rate = cached / tot;
    const ratePct = Math.round(rate * 1000) / 10;
    const cat = classifyCacheTurn({
      prev,
      turnIdx: llmCalls,
      hadCheckpoint,
      ts: tsMs || NaN,
      model,
      inp,
      cached,
      total: tot,
    });

    if (!wasKeepalive && stepAll > 0) {
      let stepRefillWaste = 0;
      let stepReworkWaste = 0;
      if (cat === 'coldTtl' || cat === 'modelSwitch' || cat === 'replicaJitter') {
        stepRefillWaste = inp;
      } else if (cat === 'steadyDelta' && (prevGenericHadError || prevStepHadDupRead)) {
        stepReworkWaste = inp;
      }
      const stepWasteNet = Math.min(inp + outTok, stepRefillWaste + stepReworkWaste + stepFluffTok);
      const stepFluffActual = Math.max(0, stepWasteNet - stepRefillWaste - stepReworkWaste);
      refillWasteTokens += stepRefillWaste;
      reworkWasteTokens += stepReworkWaste;
      fluffWasteTokens += stepFluffActual;
      wastedTotalTokens += stepWasteNet;
      wastedNetNewTokens += stepWasteNet;
      addModelWaste(model || '__unknown__', stepWasteNet);
      curTurn.wastedTotalTokens += stepWasteNet;
      curTurn.wastedNetNewTokens += stepWasteNet;
      curTurn.effectiveTotalTokens += stepAll - stepWasteNet;
      curTurn.effectiveNetNewTokens += (inp + outTok) - stepWasteNet;
    }
    prevGenericHadError = false;
    prevStepHadDupRead = thisStepTriggeredDupRead;

    llmCalls += 1;
    stepsSinceLastCheckpoint += 1;
    if (pendingCheckpointRec) {
      pendingCheckpointRec.afterTokens = tot;
      pendingCheckpointRec.savedContextTokens = Math.max(0, pendingCheckpointRec.beforeTokens - tot);
      pendingCheckpointRec.shrinkRatioPct =
        pendingCheckpointRec.beforeTokens > 0
          ? Math.round(((pendingCheckpointRec.beforeTokens - tot) / pendingCheckpointRec.beforeTokens) * 1000) / 10
          : 0;
      pendingCheckpointRec = null;
    }
    rawCachedTokens += cached;
    rawUncachedInputTokens += inp;
    rawOutputTokens += outTok;
    if (rate >= 0.95) ge95Count += 1;
    if (rate >= 0.98) ge98Count += 1;
    if (rate >= 0.99) ge99Count += 1;

    if (cat === 'modelSwitch') {
      modelSwitchCount += 1;
      switchEvents.push({ stepIndex, timeLabel, from: prev?.model || '', to: model, uncached: inp });
    } else if (cat === 'coldTtl') {
      coldDrops += 1;
      const gapSec = prev?.ts && tsMs ? Math.round((tsMs - prev.ts) / 1000) : 0;
      coldEvents.push({ stepIndex, timeLabel, gapSec, uncached: inp });
    } else if (cat === 'replicaJitter') {
      replicaDrops += 1;
      const gapSec = prev?.ts && tsMs ? Math.round((tsMs - prev.ts) / 1000) : 0;
      replicaEvents.push({ stepIndex, timeLabel, gapSec, ratePct, uncached: inp });
    } else if (cat === 'steadyDelta') {
      warmTotal += tot;
      warmCached += cached;
      warmSteadyCalls += 1;
      steadyDeltas.push(inp);
      if (inp > 0) {
        const attrTools = prevToolsForAttr.length > 0 ? prevToolsForAttr : ['用户提问/文本回复'];
        const uniqueTools = [...new Set(attrTools)];
        const share = Math.round(inp / uniqueTools.length);
        for (const tn of uniqueTools) {
          const rec = toolTokenAttr.get(tn) || { tool: tn, calls: 0, uncachedTokens: 0 };
          rec.calls += 1;
          rec.uncachedTokens += share;
          toolTokenAttr.set(tn, rec);
        }
      }
    }
    prevToolsForAttr = tools;

    lossBuckets[cat].turns += 1;
    lossBuckets[cat].uncachedTokens += inp;

    if (model) {
      const mRec = modelsMap.get(model) || {
        model,
        calls: 0,
        cachedTokens: 0,
        uncachedInputTokens: 0,
        outputTokens: 0,
        lastStepIndex: stepIndex,
      };
      mRec.calls += 1;
      mRec.cachedTokens += cached;
      mRec.uncachedInputTokens += inp;
      mRec.outputTokens += outTok;
      mRec.lastStepIndex = stepIndex;
      modelsMap.set(model, mRec);
    }

    allSteps.push({
      stepIndex,
      tsMs,
      timeLabel,
      model,
      tools,
      skillsTouched,
      inputTokens: inp,
      cacheReadTokens: cached,
      outputTokens: outTok,
      totalPromptTokens: tot,
      ratePct,
      cat,
      coldDrop: cat === 'coldTtl',
      replicaDrop: cat === 'replicaJitter',
      modelSwitch: cat === 'modelSwitch',
    });

    prev = { ts: tsMs, model, total: tot, cached, inp };
    hadCheckpoint = false;
  }

  const rawTotalPromptTokens = rawCachedTokens + rawUncachedInputTokens;
  const overallHitRatePct =
    rawTotalPromptTokens > 0 ? Math.round((rawCachedTokens / rawTotalPromptTokens) * 1000) / 10 : 0;
  const warmSteadyHitRatePct =
    warmTotal > 0 ? Math.round((warmCached / warmTotal) * 1000) / 10 : overallHitRatePct;

  const last10 = allSteps.slice(-10);
  const recent10AvgHitRatePct =
    last10.length > 0
      ? Math.round((last10.reduce((acc, s) => acc + s.ratePct, 0) / last10.length) * 10) / 10
      : 0;

  const latest = allSteps.length > 0 ? allSteps[allSteps.length - 1] : null;
  const prevStep = allSteps.length >= 2 ? allSteps[allSteps.length - 2] : null;
  const latestStep = latest
    ? {
        stepIndex: latest.stepIndex,
        tsMs: latest.tsMs,
        timeLabel: latest.timeLabel,
        model: latest.model,
        tools: latest.tools,
        inputTokens: latest.inputTokens,
        cacheReadTokens: latest.cacheReadTokens,
        outputTokens: latest.outputTokens,
        totalPromptTokens: latest.totalPromptTokens,
        hitRatePct: latest.ratePct,
        prevHitRatePct: prevStep ? prevStep.ratePct : null,
        deltaVsPrevPct:
          prevStep !== null ? Math.round((latest.ratePct - prevStep.ratePct) * 10) / 10 : null,
        isColdWakeup: (latest.cat === 'coldTtl' || latest.cat === 'startupCompact') && latest.ratePct < 20,
      }
    : null;

  // 100% Real measured findings for THIS conversation ONLY (exact steps & exact token integers)
  const realFindings = [];
  if (llmCalls === 0) {
    realFindings.push({
      severity: 'info',
      title: '本对话尚无模型 Token 记录',
      detail: '发送第一条消息后将实时采集每一步的真实 cache_read_tokens 与 input_tokens。',
    });
  } else {
    if (llmCalls === 1) {
      realFindings.push({
        severity: 'info',
        title: `本对话第 1 次调用 (#${latest?.stepIndex ?? 0})`,
        detail: `首轮写入上下文 ${formatTokensExact(rawUncachedInputTokens)} tokens（缓存读 ${formatTokensExact(rawCachedTokens)}），从第 2 轮起将直接复用前缀缓存。`,
      });
    }
    if (switchEvents.length > 0) {
      const lastSw = switchEvents[switchEvents.length - 1];
      const totalSwTok = switchEvents.reduce((a, x) => a + x.uncached, 0);
      realFindings.push({
        severity: 'warn',
        title: `本对话实测发生 ${switchEvents.length} 次切模型重填（累计未命中输入 ${formatTokensExact(totalSwTok)}）`,
        detail: `最近一次在步 #${lastSw.stepIndex} (${lastSw.timeLabel})：${lastSw.from} → ${lastSw.to}，单步重填 ${formatTokensExact(lastSw.uncached)} tokens。`,
      });
    }
    if (coldEvents.length > 0) {
      const lastCold = coldEvents[coldEvents.length - 1];
      const totalColdTok = coldEvents.reduce((a, x) => a + x.uncached, 0);
      realFindings.push({
        severity: 'warn',
        title: `本对话实测发生 ${coldEvents.length} 次超 5m TTL 冷过期重填（累计未命中输入 ${formatTokensExact(totalColdTok)}）`,
        detail: `最近一次在步 #${lastCold.stepIndex} (${lastCold.timeLabel}，静置 ${Math.round(lastCold.gapSec / 60)} 分钟后重填 ${formatTokensExact(lastCold.uncached)} tokens)。`,
      });
    }
    if (replicaEvents.length > 0) {
      const lastRep = replicaEvents[replicaEvents.length - 1];
      const totalRepTok = replicaEvents.reduce((a, x) => a + x.uncached, 0);
      realFindings.push({
        severity: 'info',
        title: `本对话实测发生 ${replicaEvents.length} 次短间隔服务端副本掉缓存（累计未命中 ${formatTokensExact(totalRepTok)}）`,
        detail: `最近一次在步 #${lastRep.stepIndex} (${lastRep.timeLabel}，距上步仅 ${lastRep.gapSec}s 命中突降至 ${lastRep.ratePct}%，属模型后端多副本路由所致)。`,
      });
    }
    if (keepaliveFailedPings > 0) {
      realFindings.push({
        severity: 'info',
        title: `已自动剔除 ${keepaliveFailedPings} 次后台离线失败保活心跳（共发过 ${keepalivePings} 次保活）`,
        detail: '离线失效的后台 OK 心跳不计入命中率曲线，但其历史消耗已如实计入本对话总耗费 Token。',
      });
    }
    if (realFindings.length === 0) {
      realFindings.push({
        severity: 'ok',
        title: `本对话连续 ${llmCalls} 步零切模型、零超时掉缓存`,
        detail: `实测累计缓存命中读取 ${formatTokensExact(rawCachedTokens)} tokens，未命中新增输入仅 ${formatTokensExact(rawUncachedInputTokens)} tokens（热态命中 ${warmSteadyHitRatePct}%）。`,
      });
    }
  }

  const totalAttrUncached = [...toolTokenAttr.values()].reduce((a, x) => a + x.uncachedTokens, 0);
  const topToolsByTokens = [...toolTokenAttr.values()]
    .sort((a, b) => b.uncachedTokens - a.uncachedTokens)
    .slice(0, 5)
    .map((x) => ({
      tool: x.tool,
      calls: x.calls,
      uncachedTokens: x.uncachedTokens,
      avgPerCall: x.calls > 0 ? Math.round(x.uncachedTokens / x.calls) : 0,
      sharePct: totalAttrUncached > 0 ? Math.round((x.uncachedTokens / totalAttrUncached) * 1000) / 10 : 0,
    }));

  const curContextTok = latestStep?.totalPromptTokens || 0;
  const medianDelta = computeMedian(steadyDeltas);
  const turnAvgNetNew = curTurn.steps > 0 ? Math.round(curTurn.netNewTokens / curTurn.steps) : 0;

  const reworkLevel = turnToolErrorCount >= 3 ? 'alert' : turnToolErrorCount > 0 ? 'warn' : 'ok';
  const dupLevel = turnDuplicateReadCount >= 2 ? 'warn' : duplicateReadCount >= 5 ? 'warn' : 'ok';
  const ctxLevel = curContextTok >= 350000 ? 'alert' : curContextTok >= 200000 ? 'warn' : 'ok';
  const effLevel =
    medianDelta > 12000 || turnAvgNetNew > 25000
      ? 'alert'
      : medianDelta > 4500 || turnAvgNetNew > 10000
      ? 'warn'
      : 'ok';

  const levels = [reworkLevel, dupLevel, ctxLevel, effLevel];
  const overallStatus = levels.includes('alert') ? 'alert' : levels.includes('warn') ? 'warn' : 'ok';
  const overallLabel =
    overallStatus === 'ok'
      ? '高质量 · 省流健康'
      : overallStatus === 'warn'
      ? '质量稳定 · 有省流优化空间'
      : '检测到高耗或返工风险';

  let recommendation = `当前对话高质量运行：本轮 0 报错返工、热态命中 ${warmSteadyHitRatePct}%、稳态单步中位新增仅 ${formatTokensExact(medianDelta)} tokens。`;
  if (ctxLevel === 'alert') {
    recommendation = `当前上下文已达 ${formatTokensExact(curContextTok)} tokens（接近自动压缩红线），建议立即 /compact 或换新对话，既保高质量又能直接省掉后续每步数十万缓存读开销。`;
  } else if (reworkLevel !== 'ok') {
    recommendation = `本轮检测到 ${turnToolErrorCount} 次工具报错/返工（全对话累计 ${toolErrorCount} 次），请检查是否因大文件截断导致漏读，避免反复重试反而更费 Token。`;
  } else if (ctxLevel === 'warn') {
    recommendation = `当前上下文已达 ${formatTokensExact(curContextTok)} tokens，建议在完成当前小任务后执行 /compact 或开新对话，保持高命中与高回复质量。`;
  } else if (dupLevel !== 'ok') {
    recommendation = `检测到重复读取同一文件区域 ${duplicateReadCount} 次（本轮 ${turnDuplicateReadCount} 次），开启「重复读去重」与「增量 Diff 读取」可直接减少无意义输入。`;
  } else if (effLevel !== 'ok') {
    recommendation = `当前稳态单步中位新增 ${formatTokensExact(medianDelta)} tokens 偏高${topToolsByTokens[0] ? `（主要来源：${topToolsByTokens[0].tool}，累计 ${formatTokensExact(topToolsByTokens[0].uncachedTokens)} tokens）` : ''}，建议保持大日志截断与分段读取。`;
  }

  const qualityCheck = {
    overallStatus,
    overallLabel,
    toolErrorCount,
    turnToolErrorCount,
    duplicateReadCount,
    turnDuplicateReadCount,
    turnAvgNetNewTokens: turnAvgNetNew,
    medianSteadyDeltaTokens: medianDelta,
    curContextTokens: curContextTok,
    checks: [
      {
        key: 'rework',
        label: '工具返工/报错检测',
        level: reworkLevel,
        value: `本轮 ${turnToolErrorCount} 次 · 全对话 ${toolErrorCount} 次`,
        hint: reworkLevel === 'ok' ? '零返工，省流配置未损伤质量' : '存在报错重试，留意是否截断过度',
      },
      {
        key: 'dupRead',
        label: '重复读浪费检测',
        level: dupLevel,
        value: `本轮 ${turnDuplicateReadCount} 次 · 全对话 ${duplicateReadCount} 次`,
        hint: dupLevel === 'ok' ? '无重复读同一文件区域' : '存在重复读同一片段，可继续减噪',
      },
      {
        key: 'contextSize',
        label: '上下文膨胀/压缩线',
        level: ctxLevel,
        value: `${formatTokensExact(curContextTok)} tokens`,
        hint:
          ctxLevel === 'ok'
            ? '处于 200000 以内黄金甜点区'
            : ctxLevel === 'warn'
            ? '超过 200000，建议适时 /compact'
            : '超过 350000，逼近自动压缩线',
      },
      {
        key: 'stepEfficiency',
        label: '单步净新增效率',
        level: effLevel,
        value: `中位 ${formatTokensExact(medianDelta)} · 本轮均 ${formatTokensExact(turnAvgNetNew)}`,
        hint: effLevel === 'ok' ? '每步增量克制，高省流' : '单步新增偏大，注意下方高耗工具',
      },
    ],
    topToolsByTokens,
    recommendation,
  };

  const measuredCheckpoints = checkpointHistory.filter((c) => c.beforeTokens > 0 && c.afterTokens > 0);
  const lastCheckpoint = measuredCheckpoints.length > 0 ? measuredCheckpoints[measuredCheckpoints.length - 1] : null;
  const avgShrinkRatioPct =
    measuredCheckpoints.length > 0
      ? Math.round(
          (measuredCheckpoints.reduce((a, c) => a + c.shrinkRatioPct, 0) / measuredCheckpoints.length) * 10,
        ) / 10
      : 78;

  const keyFilesMerged = [];
  for (const fp of [...editedFilesOrder].reverse()) {
    if (!keyFilesMerged.includes(fp)) keyFilesMerged.push(fp);
  }
  for (const fp of [...readFilesOrder].reverse()) {
    if (keyFilesMerged.length >= 5) break;
    if (!keyFilesMerged.includes(fp)) keyFilesMerged.push(fp);
  }
  const keyFileLabels = keyFilesMerged.slice(0, 5).map((fp) => {
    const parts = fp.replace(/\\/g, '/').split('/').filter(Boolean);
    return parts.length >= 2 ? `${parts[parts.length - 2]}/${parts[parts.length - 1]}` : parts[0] || fp;
  });
  const touchedSkillsArr = [...convSkillsSet].slice(0, 5);
  const latestGoalsArr = recentGoals.slice(-2);

  const keepParts = [];
  if (latestGoalsArr.length > 0) {
    keepParts.push(`1)核心目标与约束：${latestGoalsArr.join('；')}`);
  } else {
    keepParts.push('1)当前用户核心目标、全部硬性约束与偏好');
  }
  if (keyFileLabels.length > 0) {
    keepParts.push(`2)关键文件精确路径与已改状态：${keyFileLabels.join(', ')}`);
  }
  if (touchedSkillsArr.length > 0) {
    keepParts.push(`3)已读Skill约束(${touchedSkillsArr.join(',')})免重复读`);
  }
  if (lastTurnErrorHint) {
    keepParts.push(`4)未闭环报错：${lastTurnErrorHint}`);
  } else if (lastVerifyCmd) {
    keepParts.push(`4)最近验证命令与未完成收尾步骤`);
  }
  const losslessCompactCmd = `/compact 【无损压缩·不降质】必须精确保留：${keepParts.join('；')}。直接丢弃：历史工具大段原始输出、已被替换的旧代码全文、已解决的中间试错日志。压缩后无需重读已确认文件，直接高质量继续当前任务。`;

  const effectiveRatio = Math.max(30, Math.min(92, avgShrinkRatioPct)) / 100;
  const projectedAfterTokens =
    curContextTok > 45000 ? Math.max(25000, Math.round(curContextTok * (1 - effectiveRatio))) : curContextTok;
  const projectedSavePerStepTokens = Math.max(0, curContextTok - projectedAfterTokens);
  const compactionAdvisor = {
    checkpointCount: checkpointHistory.length,
    measuredCount: measuredCheckpoints.length,
    totalCheckpointBurnTokens: checkpointSpentTokens,
    stepsSinceLastCheckpoint,
    currentContextTokens: curContextTok,
    avgShrinkRatioPct,
    hasMeasuredHistory: measuredCheckpoints.length > 0,
    lastCheckpoint,
    recentCheckpoints: measuredCheckpoints.slice(-3).reverse(),
    projectedAfterTokens,
    projectedSavePerStepTokens,
    projectedSave10StepsTokens: projectedSavePerStepTokens * 10,
    anchors: {
      recentGoals: latestGoalsArr,
      keyFiles: keyFileLabels,
      keyFilePaths: keyFilesMerged.slice(0, 8),
      touchedSkills: touchedSkillsArr,
      lastVerifyCmd,
      lastTurnErrorHint,
    },
    losslessCompactCmd,
  };

  const result = {
    userTurns,
    llmCalls,
    keepalivePings,
    keepaliveFailedPings,
    turnOpen,
    currentModel,
    lastRealTool,
    modelsUsed: [...modelsMap.values()],
    spentModels: [...spentModelsMap.values()].map((m) => {
      const tm = curTurnModelsMap.get(m.model);
      return {
        ...m,
        turnSteps: tm ? tm.steps : 0,
        turnTotalAllTokens: tm ? tm.totalAllTokens : 0,
        turnNetNewTokens: tm ? tm.netNewTokens : 0,
      };
    }),
    fluffTelemetry: {
      totalMatches: fluffMatches,
      turnMatches: turnFluffMatches,
      estFluffTokens,
    },
    modelSwitchCount,
    rawCachedTokens,
    rawUncachedInputTokens,
    rawOutputTokens,
    rawTotalPromptTokens,
    spentCachedTokens,
    spentUncachedInputTokens,
    spentOutputTokens,
    spentTotalAllTokens: spentCachedTokens + spentUncachedInputTokens + spentOutputTokens,
    spentNetNewTokens: spentUncachedInputTokens + spentOutputTokens,
    spentEffectiveTotalTokens: Math.max(0, spentCachedTokens + spentUncachedInputTokens + spentOutputTokens - wastedTotalTokens),
    spentEffectiveNetNewTokens: Math.max(0, spentUncachedInputTokens + spentOutputTokens - wastedNetNewTokens),
    wastedTotalTokens,
    wastedNetNewTokens,
    refillWasteTokens,
    reworkWasteTokens,
    fluffWasteTokens,
    spentStepCount,
    keepaliveSpentTokens,
    keepaliveSpentNetNew,
    checkpointSpentTokens,
    checkpointCount,
    currentTurn: curTurn,
    overallHitRatePct,
    warmSteadyHitRatePct,
    warmSteadyCalls,
    recent10AvgHitRatePct,
    ge95RatioPct: llmCalls > 0 ? Math.round((ge95Count / llmCalls) * 1000) / 10 : 0,
    ge98RatioPct: llmCalls > 0 ? Math.round((ge98Count / llmCalls) * 1000) / 10 : 0,
    ge99RatioPct: llmCalls > 0 ? Math.round((ge99Count / llmCalls) * 1000) / 10 : 0,
    coldDrops,
    replicaDrops,
    medianSteadyDeltaTokens: computeMedian(steadyDeltas),
    totalLossPp:
      rawTotalPromptTokens > 0
        ? Math.round((rawUncachedInputTokens / rawTotalPromptTokens) * 1000) / 10
        : 0,
    lossBreakdown: finalizeLossBreakdown(lossBuckets, rawTotalPromptTokens, rawUncachedInputTokens),
    latestStep,
    recentBars: allSteps.slice(-20).map((s) => ({
      stepIndex: s.stepIndex,
      timeLabel: s.timeLabel,
      ratePct: s.ratePct,
      cacheReadTokens: s.cacheReadTokens,
      inputTokens: s.inputTokens,
      outputTokens: s.outputTokens,
      totalTokens: s.totalPromptTokens,
      model: s.model,
      tools: s.tools,
      coldDrop: s.coldDrop,
      replicaDrop: s.replicaDrop,
      modelSwitch: s.modelSwitch,
    })),
    recentSteps: allSteps.slice(-6).reverse().map((s) => ({
      stepIndex: s.stepIndex,
      timeLabel: s.timeLabel,
      model: s.model,
      tools: s.tools,
      skillsTouched: s.skillsTouched || [],
      cacheReadTokens: s.cacheReadTokens,
      inputTokens: s.inputTokens,
      outputTokens: s.outputTokens,
      totalPromptTokens: s.totalPromptTokens,
      hitRatePct: s.ratePct,
      cat: s.cat,
    })),
    recentTurns: [
      ...turnHistory,
      ...(curTurn.steps > 0 || curTurn.totalAllTokens > 0
        ? [
            {
              turnIndex: curTurn.turnIndex,
              startTimeLabel: curTurn.startTimeLabel,
              promptPreview: curTurn.promptPreview,
              steps: curTurn.steps,
              totalAllTokens: curTurn.totalAllTokens,
              netNewTokens: curTurn.netNewTokens,
              effectiveTotalTokens: curTurn.effectiveTotalTokens,
              wastedTotalTokens: curTurn.wastedTotalTokens,
              effectiveRatePct:
                curTurn.totalAllTokens > 0
                  ? Math.round((curTurn.effectiveTotalTokens / curTurn.totalAllTokens) * 1000) / 10
                  : 0,
              isCurrent: true,
            },
          ]
        : []),
    ]
      .slice(-6)
      .reverse(),
    qualityCheck,
    compactionAdvisor,
    realFindings,
  };

  if (_realTranscriptCache.size >= 32) {
    const firstKey = _realTranscriptCache.keys().next().value;
    if (firstKey) _realTranscriptCache.delete(firstKey);
  }
  _realTranscriptCache.set(effectivePath, { mtimeMs: st.mtimeMs, size: st.size, data: result });
  return result;
}

function scanSingleSubagentTokens(transcriptPath) {
  const effectivePath = resolveCompactTranscriptPath(transcriptPath);
  if (!effectivePath || !fs.existsSync(effectivePath)) return null;
  let st;
  try {
    st = fs.statSync(effectivePath);
  } catch {
    return null;
  }
  if (st.size <= 0) return null;
  const cached = _subagentTokenCache.get(effectivePath);
  if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) {
    return cached.data;
  }

  let raw;
  try {
    raw = fs.readFileSync(effectivePath, 'utf8');
  } catch {
    return null;
  }

  let steps = 0;
  let cacheReadTokens = 0;
  let uncachedInputTokens = 0;
  let outputTokens = 0;
  let refillWasteTokens = 0;
  let currentSubModel = '';
  let prevSub = null;
  let subHadCp = false;
  const byModelMap = new Map();
  const perStep = [];
  const lines = raw.split(/\r?\n/);

  for (const l of lines) {
    if (!l) continue;
    if (l.includes('CHECKPOINT') || l.includes('CONTEXT_SUMMARY')) subHadCp = true;
    if (!l.includes('input_tokens') && !l.includes('cache_read_tokens') && !l.includes('output_tokens')) {
      continue;
    }
    let o;
    try {
      o = JSON.parse(l);
    } catch {
      continue;
    }
    if (o.type !== 'PLANNER_RESPONSE' && o.type !== 'CHECKPOINT') continue;
    const rawM = String(o.model || '').trim();
    if (rawM) currentSubModel = rawM;
    const inp = Math.max(0, Number(o.input_tokens) || 0);
    const cr = Math.max(0, Number(o.cache_read_tokens) || 0);
    const outTok = Math.max(0, Number(o.output_tokens) || 0);
    if (inp + cr + outTok <= 0) continue;
    const modelKey = rawM || (o.type === 'CHECKPOINT' ? '__checkpoint__' : currentSubModel || '__unknown__');
    const tsMs = o.created_at ? Date.parse(o.created_at) : 0;
    let stepWaste = 0;
    if (o.type === 'PLANNER_RESPONSE' && inp + cr > 0) {
      const cat = classifyCacheTurn({
        prev: prevSub,
        turnIdx: steps,
        hadCheckpoint: subHadCp,
        ts: tsMs || NaN,
        model: modelKey,
        inp,
        cached: cr,
        total: inp + cr,
      });
      if (cat === 'coldTtl' || cat === 'modelSwitch' || cat === 'replicaJitter') {
        stepWaste = inp;
        refillWasteTokens += stepWaste;
      }
      prevSub = { ts: tsMs, model: modelKey, total: inp + cr, cached: cr, inp };
      subHadCp = false;
    } else if (o.type === 'CHECKPOINT') {
      subHadCp = true;
    }
    steps += 1;
    cacheReadTokens += cr;
    uncachedInputTokens += inp;
    outputTokens += outTok;
    let mRec = byModelMap.get(modelKey);
    if (!mRec) {
      mRec = {
        model: modelKey,
        subagentSteps: 0,
        cacheReadTokens: 0,
        uncachedInputTokens: 0,
        outputTokens: 0,
        totalAllTokens: 0,
        netNewTokens: 0,
        wastedTotalTokens: 0,
      };
      byModelMap.set(modelKey, mRec);
    }
    mRec.subagentSteps += 1;
    mRec.cacheReadTokens += cr;
    mRec.uncachedInputTokens += inp;
    mRec.outputTokens += outTok;
    mRec.totalAllTokens += cr + inp + outTok;
    mRec.netNewTokens += inp + outTok;
    mRec.wastedTotalTokens += stepWaste;
    perStep.push({ tsMs, model: modelKey, cached: cr, inp, outTok, waste: stepWaste });
  }

  const data = {
    steps,
    cacheReadTokens,
    uncachedInputTokens,
    outputTokens,
    totalAllTokens: cacheReadTokens + uncachedInputTokens + outputTokens,
    netNewTokens: uncachedInputTokens + outputTokens,
    refillWasteTokens,
    wastedTotalTokens: refillWasteTokens,
    byModel: [...byModelMap.values()],
    perStep,
  };

  if (_subagentTokenCache.size >= 400) {
    const oldest = _subagentTokenCache.keys().next().value;
    if (oldest) _subagentTokenCache.delete(oldest);
  }
  _subagentTokenCache.set(effectivePath, { mtimeMs: st.mtimeMs, size: st.size, data });
  return data;
}

export function sumConversationSubagentTokens(conversationId = '', turnStartTsMs = 0) {
  const empty = {
    subagentCount: 0,
    subagentSteps: 0,
    cacheReadTokens: 0,
    uncachedInputTokens: 0,
    outputTokens: 0,
    totalAllTokens: 0,
    netNewTokens: 0,
    refillWasteTokens: 0,
    wastedTotalTokens: 0,
    turnSubagentCount: 0,
    turnSubagentSteps: 0,
    turnCacheReadTokens: 0,
    turnUncachedInputTokens: 0,
    turnOutputTokens: 0,
    turnTotalAllTokens: 0,
    turnNetNewTokens: 0,
    turnWastedTotalTokens: 0,
    byModel: [],
  };
  if (!conversationId) return empty;
  const descendantIds = getConversationDescendantIds(conversationId);
  if (descendantIds.length === 0) return empty;

  const brainDir = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
  const out = { ...empty, byModel: [] };
  const mergedSubModels = new Map();
  for (const cid of descendantIds) {
    const ctp = path.join(brainDir, cid, '.system_generated', 'logs', 'transcript.jsonl');
    const rec = scanSingleSubagentTokens(ctp);
    if (!rec || rec.totalAllTokens <= 0) continue;
    out.subagentCount += 1;
    out.subagentSteps += rec.steps;
    out.cacheReadTokens += rec.cacheReadTokens;
    out.uncachedInputTokens += rec.uncachedInputTokens;
    out.outputTokens += rec.outputTokens;
    out.totalAllTokens += rec.totalAllTokens;
    out.netNewTokens += rec.netNewTokens;
    out.refillWasteTokens += rec.refillWasteTokens || 0;
    out.wastedTotalTokens += rec.wastedTotalTokens || 0;

    for (const bm of rec.byModel || []) {
      let acc = mergedSubModels.get(bm.model);
      if (!acc) {
        acc = {
          model: bm.model,
          subagentSteps: 0,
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
        mergedSubModels.set(bm.model, acc);
      }
      acc.subagentSteps += bm.subagentSteps;
      acc.cacheReadTokens += bm.cacheReadTokens;
      acc.uncachedInputTokens += bm.uncachedInputTokens;
      acc.outputTokens += bm.outputTokens;
      acc.totalAllTokens += bm.totalAllTokens;
      acc.netNewTokens += bm.netNewTokens;
      acc.wastedTotalTokens += bm.wastedTotalTokens || 0;
    }

    if (turnStartTsMs > 0 && rec.perStep.length > 0) {
      let childTurnHit = false;
      for (const s of rec.perStep) {
        if (s.tsMs >= turnStartTsMs) {
          childTurnHit = true;
          out.turnSubagentSteps += 1;
          out.turnCacheReadTokens += s.cached;
          out.turnUncachedInputTokens += s.inp;
          out.turnOutputTokens += s.outTok;
          out.turnTotalAllTokens += s.cached + s.inp + s.outTok;
          out.turnNetNewTokens += s.inp + s.outTok;
          out.turnWastedTotalTokens += s.waste || 0;
          const acc = mergedSubModels.get(s.model || '__unknown__');
          if (acc) {
            acc.turnSteps += 1;
            acc.turnTotalAllTokens += s.cached + s.inp + s.outTok;
            acc.turnNetNewTokens += s.inp + s.outTok;
          }
        }
      }
      if (childTurnHit) out.turnSubagentCount += 1;
    }
  }

  out.byModel = [...mergedSubModels.values()];
  return out;
}

function isIdlePackSkillName(name) {
  return (
    name.startsWith('scenario') ||
    name.startsWith('image-blast-') ||
    /^(ponytail|plannotator)/.test(name) ||
    /(horror|mood|-style|-worlds|^genre-|console-eras|archetypes|retro-8bit|retro-16bit|frutiger-aero|neon-retrofuturism|liminal|weirdcore|chibi|manga|anime-style|cartoon-style|comic-book|noir-style|painterly|pixel-art|voxel|vector-style|minimalist-style|hand-painted|lowpoly-style|hd-2d|stop-motion|realistic-style|stylized-style)$/i.test(
      name,
    )
  );
}

export function getSkillsSlimmerStatus() {
  const baseDir = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'migrated-settings');
  const activeDir = path.join(baseDir, 'skills');
  const archiveDir = path.join(baseDir, 'skills.archived-by-panel');

  let activeCount = 0;
  let archivableCount = 0;
  let archivedCount = 0;

  try {
    if (fs.existsSync(activeDir)) {
      for (const name of fs.readdirSync(activeDir)) {
        if (!fs.existsSync(path.join(activeDir, name, 'SKILL.md'))) continue;
        activeCount += 1;
        if (isIdlePackSkillName(name)) archivableCount += 1;
      }
    }
  } catch {}

  try {
    if (fs.existsSync(archiveDir)) {
      for (const name of fs.readdirSync(archiveDir)) {
        if (fs.existsSync(path.join(archiveDir, name, 'SKILL.md'))) {
          archivedCount += 1;
        }
      }
    }
  } catch {}

  const estSavedPerSessionTokens = Math.round((archivedCount > 0 ? archivedCount : archivableCount) * 85);
  return {
    activeCount,
    archivableCount,
    archivedCount,
    slimmed: archivedCount > 0 && archivableCount === 0,
    estSavedPerSessionTokens,
  };
}

function moveDirWindowsSafe(src, dst) {
  try {
    fs.renameSync(src, dst);
    return true;
  } catch {
    try {
      fs.cpSync(src, dst, { recursive: true });
      fs.rmSync(src, { recursive: true, force: true });
      return !fs.existsSync(src) && fs.existsSync(dst);
    } catch {
      return false;
    }
  }
}

export function slimIdleSkills() {
  const baseDir = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'migrated-settings');
  const activeDir = path.join(baseDir, 'skills');
  const archiveDir = path.join(baseDir, 'skills.archived-by-panel');
  if (!fs.existsSync(activeDir)) return { moved: 0, ...getSkillsSlimmerStatus() };

  fs.mkdirSync(archiveDir, { recursive: true });
  let moved = 0;
  for (const name of fs.readdirSync(activeDir)) {
    if (!isIdlePackSkillName(name)) continue;
    const src = path.join(activeDir, name);
    const dst = path.join(archiveDir, name);
    if (!fs.existsSync(path.join(src, 'SKILL.md'))) continue;
    if (!fs.existsSync(dst) && moveDirWindowsSafe(src, dst)) {
      moved += 1;
    }
  }
  return { moved, ...getSkillsSlimmerStatus() };
}

export function restoreArchivedSkills() {
  const baseDir = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'migrated-settings');
  const activeDir = path.join(baseDir, 'skills');
  const archiveDir = path.join(baseDir, 'skills.archived-by-panel');
  if (!fs.existsSync(archiveDir)) return { restored: 0, ...getSkillsSlimmerStatus() };

  fs.mkdirSync(activeDir, { recursive: true });
  let restored = 0;
  for (const name of fs.readdirSync(archiveDir)) {
    const src = path.join(archiveDir, name);
    const dst = path.join(activeDir, name);
    if (!fs.existsSync(dst) && moveDirWindowsSafe(src, dst)) {
      restored += 1;
    }
  }
  return { restored, ...getSkillsSlimmerStatus() };
}

let cachedProjectsScan = { at: 0, dirs: [] };

function discoverRecentProjectDirs() {
  const now = Date.now();
  if (cachedProjectsScan.dirs.length > 0 && now - cachedProjectsScan.at < 30000) {
    return cachedProjectsScan.dirs;
  }
  const found = new Set();
  const brain = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
  try {
    if (fs.existsSync(brain)) {
      const ents = fs
        .readdirSync(brain, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => {
          const tp = path.join(brain, e.name, '.system_generated', 'logs', 'transcript.jsonl');
          try {
            return { tp, mtimeMs: fs.statSync(tp).mtimeMs };
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .sort((a, b) => b.mtimeMs - a.mtimeMs)
        .slice(0, 120);

      const pathRe =
        process.platform === 'win32'
          ? /\b([D-Z]:\\[^\s"'<>|*?,\r\n]{2,80})/gi
          : /(?:^|[\s"'(=])(\/(?:Users|home)\/[^\s"'<>|*?,\r\n]{3,90})/g;
      for (const item of ents) {
        try {
          const fd = fs.openSync(item.tp, 'r');
          try {
            const buf = Buffer.alloc(6144);
            const n = fs.readSync(fd, buf, 0, buf.length, 0);
            const head = buf.toString('utf8', 0, n);
            let m;
            while ((m = pathRe.exec(head)) !== null) {
              const rawCand =
                process.platform === 'win32'
                  ? path.normalize(m[1].replace(/\\+/g, '\\')).replace(/[\\/.]+$/, '')
                  : path.normalize(m[1]).replace(/\/+$/, '');
              const cand = rawCand;
              if (
                /AntigravityData|\.gemini|Windows|Program Files|AppData|[\\/](?:Library|Applications|Python\d*|anaconda\d*|miniconda\d*|nodejs|node_modules|tools|jdk|jre|go|rust|cargo|msys\d*|mingw\d*|git|vscode|cursor|orca)(?:[\\/]|$)/i.test(
                  cand,
                )
              ) {
                continue;
              }
              try {
                if (fs.existsSync(cand) && fs.statSync(cand).isDirectory()) {
                  if (process.platform === 'win32') {
                    // Keep top-level project dir (e.g. D:\projects\foo or D:\foo, max 3 segments) to avoid sub-folder noise
                    const parts = cand.split('\\').filter(Boolean);
                    if (parts.length >= 2) {
                      const rootCand = parts.slice(0, Math.min(parts.length, 3)).join('\\');
                      if (fs.existsSync(rootCand) && fs.statSync(rootCand).isDirectory()) {
                        found.add(rootCand);
                      }
                    }
                  } else {
                    const parts = cand.split('/').filter(Boolean);
                    if (parts.length >= 3) {
                      const rootCand = `/${parts.slice(0, Math.min(parts.length, 4)).join('/')}`;
                      if (fs.existsSync(rootCand) && fs.statSync(rootCand).isDirectory()) {
                        found.add(rootCand);
                      }
                    }
                  }
                }
              } catch {}
            }
          } finally {
            fs.closeSync(fd);
          }
        } catch {}
      }
    }
  } catch {}

  cachedProjectsScan = { at: now, dirs: [...found].slice(0, 8) };
  return cachedProjectsScan.dirs;
}

export function getWorkspaceIgnoreStatus() {
  const dirs = discoverRecentProjectDirs();
  const missing = [];
  const protectedDirs = [];
  for (const d of dirs) {
    if (fs.existsSync(path.join(d, '.antigravityignore'))) {
      protectedDirs.push(d);
    } else {
      missing.push(d);
    }
  }
  return {
    totalProjects: dirs.length,
    protectedCount: protectedDirs.length,
    missingCount: missing.length,
    missingDirs: missing,
    protectedDirs,
  };
}

const STANDARD_ANTIGRAVITY_IGNORE = [
  '# Auto-generated by model-roles-panel Token Slimmer (safe noise & binary exclusions)',
  '.git/',
  'node_modules/',
  '.venv/',
  'venv/',
  '__pycache__/',
  '.pytest_cache/',
  '.mypy_cache/',
  'dist/',
  'build/',
  '.next/',
  '.nuxt/',
  'target/',
  'coverage/',
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  '*.min.js',
  '*.min.css',
  '*.map',
  '*.har',
  '*.log',
  '*.tmp',
  '*.bak',
  '*.mp4',
  '*.mkv',
  '*.mov',
  '*.avi',
  '*.flv',
  '*.wav',
  '*.mp3',
  '*.flac',
  '*.zip',
  '*.7z',
  '*.rar',
  '*.tar.gz',
  '*.sqlite-wal',
  '*.db-wal',
  '',
].join('\n');

export function deployWorkspaceIgnores() {
  const status = getWorkspaceIgnoreStatus();
  let created = 0;
  for (const dir of status.missingDirs) {
    const target = path.join(dir, '.antigravityignore');
    try {
      if (!fs.existsSync(target)) {
        fs.writeFileSync(target, STANDARD_ANTIGRAVITY_IGNORE, 'utf8');
        created += 1;
      }
    } catch {
      // ignore
    }
  }
  cachedProjectsScan = { at: 0, dirs: [] };
  return { created, ...getWorkspaceIgnoreStatus() };
}

function cleanPendingPromptText(promptText) {
  const unwrapped = stripLosslessCompactWrapper(promptText);
  if (!unwrapped) return '';
  return unwrapped
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tryBuildFastLosslessCompactCmd(transcriptPath, pendingPrompt = '') {
  const effectivePath = resolveCompactTranscriptPath(transcriptPath);
  const cleanPrompt = cleanPendingPromptText(pendingPrompt);
  let baseCmd = '';
  let checkpointCount = 0;
  try {
    if (effectivePath && fs.existsSync(effectivePath)) {
      const st = fs.statSync(effectivePath);
      if (st.isFile() && st.size > 0 && st.size <= 16 * 1024 * 1024) {
        const tx = analyzeRealConversationTranscript(effectivePath);
        baseCmd = tx?.compactionAdvisor?.losslessCompactCmd || '';
        checkpointCount = Number(tx?.compactionAdvisor?.checkpointCount || 0);
      }
    }
  } catch {
    baseCmd = '';
  }
  if (!baseCmd) {
    return { cmd: buildCompactCommand(cleanPrompt), lossless: false, checkpointCount };
  }
  if (!cleanPrompt || baseCmd.includes(cleanPrompt.slice(0, 48))) {
    return { cmd: baseCmd.slice(0, 3500), lossless: true, checkpointCount };
  }
  const merged = `${baseCmd} 当前待办：${cleanPrompt}`;
  return { cmd: merged.length > 3500 ? merged.slice(0, 3500).trim() : merged, lossless: true, checkpointCount };
}
