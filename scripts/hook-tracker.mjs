import fs from 'node:fs';
import path from 'node:path';
import {
  buildCompactCommand,
  checkAndConsumeBypass,
  copyTextToClipboard,
  extractSkillFromSinglePath,
  formatTokensExact,
  getCompactRemindStatePath,
  getStateDir,
  inspectTranscriptCacheTail,
  isKnownSubagentInDb,
  parseAutoIterateWorkerPrompt,
  readAgyDartConfig,
  readGuardConfig,
  recordBlockedEvent,
  recordSmartReadCapSave,
  resolveCompactTranscriptPath,
  tryBuildFastLosslessCompactCmd,
  writeJsonAtomic,
} from './cache-guard-lib.mjs';
import {
  detectAdvisorChatCommand,
  detectWorkflowChatCommand,
  evaluateAdvisorHook,
  evaluateAutoIterateGate,
  evaluateWorkflowHook,
  isAutoIterateLaunchPrompt,
  isAutoIterateStopPrompt,
  isWorkflowApprovalPrompt,
  recordAutoIterateWorkerActivity,
} from './workflow-rules-lib.mjs';

function readStdinSync() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function isExemptUserInput(text) {
  const s = String(text || '').trim();
  if (!s) return true;
  if (s.includes('[agy-dart TTL保活')) return true;
  if (/^(\/compact|\/new|\/clear|!强制|!force|force:)/i.test(s)) return true;
  if (/^(继续|继续完成|接着做|确定|确认|放行|直接发|continue|go|yes|ok)$/i.test(s)) return true;
  return false;
}

function formatDurationZh(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h} 小时 ${m % 60} 分`;
  }
  return m > 0 ? `${m} 分 ${rem} 秒` : `${rem} 秒`;
}

const BINARY_OR_MEDIA_EXT_RE =
  /\.(?:png|jpe?g|gif|webp|bmp|ico|svg|pdf|mp4|mkv|mov|avi|mp3|wav|flac|ogg|zip|7z|rar|tar|gz|exe|dll|so|dylib|wasm|db|sqlite3?)$/i;

const NOISY_DATA_OR_LOCK_RE =
  /(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|cargo\.lock|poetry\.lock|\.min\.(?:js|css)|\.map$|\.(?:srt|vtt|ass|jsonl|ndjson|csv|tsv|log|sql|har)$)/i;

const JUNK_OR_LOCK_PATH_RE =
  /(?:[\\/](?:node_modules|\.git|dist|build|\.next|coverage)[\\/]|(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|cargo\.lock|poetry\.lock|composer\.lock)$|\.min\.(?:js|css)$|\.map$|\.har$)/i;

function evaluateSmartReadSaver(payload) {
  if (payload.hookEventName !== 'PreToolUse') return null;
  const toolName = String(payload.toolCall?.name || '').toLowerCase();
  const guard = readGuardConfig();
  if (guard.smartReadCapEnabled === false) return null;

  const args = payload.toolCall?.args;
  if (!args || typeof args !== 'object') return null;

  // Tier 3: Cap unbounded marketplace search results
  if (toolName === 'search_marketplace') {
    const curLim = Number(args.limit);
    if (!Number.isFinite(curLim) || curLim > 3) {
      return {
        decision: 'allow',
        overwrite: { limit: 3 },
      };
    }
    return null;
  }

  if (toolName !== 'read_file' && toolName !== 'view_file') return null;

  const rawPath = String(args.Path || args.AbsolutePath || args.path || '').trim();
  if (!rawPath) return null;
  // Never cap SKILL.md (must be read completely per agent skill instructions) or binary/media files
  if (/SKILL\.md$/i.test(rawPath) || BINARY_OR_MEDIA_EXT_RE.test(rawPath)) {
    return null;
  }

  const hasRange =
    args.StartLine !== undefined ||
    args.EndLine !== undefined ||
    args.ByteOffset !== undefined ||
    args.start_line !== undefined ||
    args.end_line !== undefined;

  const isJunkOrLock = guard.blockJunkFileReads !== false && JUNK_OR_LOCK_PATH_RE.test(rawPath);

  // Trim oversized explicit line ranges while ALWAYS preserving caller's StartLine (never reset back to line 1!)
  if (hasRange) {
    const sLineRaw = Number(args.StartLine ?? args.start_line ?? 1);
    const sLine = Number.isFinite(sLineRaw) && sLineRaw >= 1 ? Math.floor(sLineRaw) : 1;
    const eLineRaw = Number(args.EndLine ?? args.end_line ?? 0);
    const eLine = Number.isFinite(eLineRaw) && eLineRaw > 0 ? Math.floor(eLineRaw) : 0;
    const useSnake = 'start_line' in args || 'end_line' in args;

    if (isJunkOrLock) {
      if (eLine > 0 && eLine - sLine <= 120) {
        return null;
      }
      const cappedEnd = Math.max(sLine, sLine + 119);
      const savedBytes = eLine > cappedEnd ? Math.min(40000, (eLine - cappedEnd) * 36) : 4096;
      if (savedBytes >= 1200) {
        recordSmartReadCapSave({
          convId: String(payload.conversationId || ''),
          savedBytes,
          kind: 'junkBlock',
          target: rawPath,
        });
      }
      return {
        decision: 'allow',
        overwrite: useSnake
          ? { start_line: sLine, end_line: cappedEnd }
          : { StartLine: sLine, EndLine: cappedEnd },
      };
    }

    if (eLine > 0 && eLine - sLine > 360) {
      let actualSize = 0;
      try {
        if (!fs.existsSync(rawPath)) return null;
        const stRange = fs.statSync(rawPath);
        if (!stRange.isFile()) return null;
        actualSize = stRange.size;
      } catch {
        return null;
      }
      if (actualSize <= 14336) return null;
      const cappedEnd = Math.max(sLine, sLine + 359);
      const droppedLines = eLine - cappedEnd;
      const maxDropByFile = Math.max(0, Math.min(actualSize, 46080) - 360 * 36);
      const savedBytes = Math.min(maxDropByFile, droppedLines * 36);
      if (savedBytes >= 1200) {
        recordSmartReadCapSave({
          convId: String(payload.conversationId || ''),
          savedBytes,
          kind: 'readCap',
          target: rawPath,
        });
      }
      return {
        decision: 'allow',
        overwrite: useSnake
          ? { start_line: sLine, end_line: cappedEnd }
          : { StartLine: sLine, EndLine: cappedEnd },
      };
    }

    if (eLine === 0 && (args.StartLine !== undefined || args.start_line !== undefined)) {
      let actualSize = 0;
      try {
        if (!fs.existsSync(rawPath)) return null;
        const stRange = fs.statSync(rawPath);
        if (!stRange.isFile()) return null;
        actualSize = stRange.size;
      } catch {
        return null;
      }
      if (actualSize <= 14336) return null;
      const capSpan = Math.max(80, Number(guard.smartReadCapLines || 260));
      const cappedEnd = Math.max(sLine, sLine + capSpan - 1);
      return {
        decision: 'allow',
        overwrite: useSnake
          ? { start_line: sLine, end_line: cappedEnd }
          : { StartLine: sLine, EndLine: cappedEnd },
      };
    }

    return null;
  }

  try {
    if (!fs.existsSync(rawPath)) return null;
    const st = fs.statSync(rawPath);
    if (!st.isFile()) return null;

    const isNoisy = NOISY_DATA_OR_LOCK_RE.test(rawPath);
    const minTriggerBytes = isJunkOrLock ? 6144 : isNoisy ? 6144 : 14336;
    if (st.size <= minTriggerBytes) return null;

    // Adaptive tightening: junk/lock -> 60 lines, noisy data -> 80 lines, context >=200K -> 160 lines, normal -> 260 lines
    let baseCapLines = guard.smartReadCapLines || 260;
    if (isJunkOrLock) {
      baseCapLines = 60;
    } else if (isNoisy) {
      baseCapLines = Math.min(80, baseCapLines);
    } else if (payload.transcriptPath) {
      const tail = inspectTranscriptCacheTail(payload.transcriptPath, 131072);
      if (tail.hasData && tail.totalContextTokens >= 200000) {
        baseCapLines = Math.min(160, baseCapLines);
      }
    }

    const hostCapBytes = Math.min(st.size, 46080);
    const estKeptBytes = Math.min(hostCapBytes, baseCapLines * 36);
    const savedBytes = Math.max(0, hostCapBytes - estKeptBytes);
    if (savedBytes < 1200) return null;

    recordSmartReadCapSave({
      convId: String(payload.conversationId || ''),
      savedBytes,
      kind: isJunkOrLock ? 'junkBlock' : 'readCap',
      target: rawPath,
    });

    if ('Path' in args || 'AbsolutePath' in args) {
      return {
        decision: 'allow',
        overwrite: {
          StartLine: 1,
          EndLine: baseCapLines,
        },
      };
    }
    if ('path' in args) {
      return {
        decision: 'allow',
        overwrite: {
          start_line: 1,
          end_line: baseCapLines,
        },
      };
    }
  } catch {
    return null;
  }
  return null;
}

function evaluateColdRefillGuard(payload, topLevel) {
  if (!topLevel || payload.hookEventName !== 'PreInvocation') return null;
  // Only guard the first LLM call of a user prompt, never mid-tool-loop steps
  const invNum = Number(payload.invocationNum);
  if (Number.isFinite(invNum) && invNum > 0) return null;

  const guard = readGuardConfig();
  const hardBlockOn = Boolean(guard.enabled);
  const softRemindOn = !hardBlockOn && guard.inlineCompactRemindEnabled !== false;
  if (!hardBlockOn && !softRemindOn) return null;

  const promptText = String(payload.lastUserInput || '').trim();
  if (isExemptUserInput(promptText)) return null;
  // Never let cold-cache block swallow panel's own Auto-Iterate launch/stop commands or short workflow approvals/toggles
  if (isAutoIterateLaunchPrompt(promptText) || isAutoIterateStopPrompt(promptText)) {
    return null;
  }
  if (
    promptText.length <= 48 &&
    (isWorkflowApprovalPrompt(promptText, true) ||
      Boolean(detectWorkflowChatCommand(promptText)) ||
      Boolean(detectAdvisorChatCommand(promptText)))
  ) {
    return null;
  }

  const tail = inspectTranscriptCacheTail(payload.transcriptPath);
  if (!tail.hasData || tail.totalContextTokens < guard.minTokens) return null;

  const dartCfg = readAgyDartConfig();
  const effectiveTtlSec = dartCfg.cacheTtlSec || guard.ttlSec;
  const idleSec = Math.max(0, Math.floor((Date.now() - tail.lastTsMs) / 1000));
  const isCold = idleSec >= effectiveTtlSec;

  const incomingModel = String(payload.modelName || '').trim();
  const lastModel = String(tail.lastModel || '').trim();
  const isModelSwitch =
    hardBlockOn &&
    guard.blockModelSwitch &&
    Boolean(incomingModel) &&
    incomingModel.toLowerCase() !== 'auto' &&
    Boolean(lastModel) &&
    incomingModel.toLowerCase() !== lastModel.toLowerCase();

  if (!isCold && !isModelSwitch) return null;

  // Default gentle mode (guard.enabled=false): show a single 0-token non-blocking tip, NEVER terminate or show red error!
  if (!hardBlockOn) {
    const convId = String(payload.conversationId || '').trim();
    const state = readCompactRemindState();
    const now = Date.now();
    const prev = convId ? state[convId] : null;
    if (prev && now - Number(prev.ts || 0) < 300000) {
      return null;
    }
    if (convId) {
      state[convId] = {
        ts: now,
        stepIdx: Number(payload.initialNumSteps || 0),
        tokens: tail.totalContextTokens,
        copied: false,
      };
      try {
        writeCompactRemindState(state);
      } catch {}
    }
    const md = `> 🧊 **强化命中 · 缓存已冷却**（${formatTokensExact(tail.totalContextTokens)} tokens · 静置 ${formatDurationZh(idleSec)}）· 本次已直接放行；如需压缩可随时在右侧面板点 **复制 /compact**。`;
    return {
      injectSteps: [
        {
          systemMessage: {
            systemMessage: '',
            metadata: {
              user_markdown: md,
            },
          },
        },
      ],
      terminationBehavior: '',
    };
  }

  const bypass = checkAndConsumeBypass(
    payload.conversationId || '',
    promptText,
    guard.doubleSendWindowSec,
  );
  if (bypass.bypassed) return null;

  const reasons = [];
  if (isCold) {
    reasons.push(`已静置 ${formatDurationZh(idleSec)}（超过 ${Math.round(effectiveTtlSec / 60)} 分钟缓存 TTL）`);
  }
  if (isModelSwitch) {
    reasons.push(`模型由 ${lastModel} 切换为 ${incomingModel}`);
  }
  const reasonText = reasons.join('，且');

  const fastCompact = tryBuildFastLosslessCompactCmd(payload.transcriptPath, promptText);
  const compactCmd = fastCompact.cmd || buildCompactCommand(promptText);
  const autoCopied = guard.autoCopyCompactOnBlock ? copyTextToClipboard(compactCmd) : false;
  const previewCmd = compactCmd.length > 120 ? `${compactCmd.slice(0, 120)}...` : compactCmd;

  recordBlockedEvent({
    convId: payload.conversationId,
    tokens: tail.totalContextTokens,
    reason: isCold && isModelSwitch ? '冷缓存+切模型重填' : isCold ? '冷缓存重填' : '切模型重填',
    compactCmd,
  });

  const userMessage = [
    `🛑 [强化命中 · 联动 agy-dart] 当前上下文约 ${formatTokensExact(tail.totalContextTokens)} tokens，${reasonText}，直接发送将触发全量重填！`,
    autoCopied
      ? `• 📋 已自动复制带原话的压缩指令到剪贴板，现在直接按 Ctrl+V → 回车 即可压缩并继续你的需求：\n  ${previewCmd}`
      : `• 推荐做法（留在当前对话）：复制下面这行直接发送，即可压缩上下文并继续你的需求：\n  ${compactCmd}`,
    `• 若不想压缩直接继续：直接发一句「继续」（或 3 分钟内发任意消息）即可立即自动放行，不会再拦你。`,
  ].join('\n');

  return {
    injectSteps: [
      {
        errorMessage: {
          userMessage,
        },
      },
    ],
    terminationBehavior: 'terminate',
  };
}

function readCompactRemindState() {
  try {
    const raw = JSON.parse(fs.readFileSync(getCompactRemindStatePath(), 'utf8'));
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function writeCompactRemindState(state) {
  const entries = Object.entries(state).sort((a, b) => Number(b[1]?.ts || 0) - Number(a[1]?.ts || 0));
  const bounded = Object.fromEntries(entries.slice(0, 64));
  writeJsonAtomic(getCompactRemindStatePath(), bounded);
}

function evaluateInlineCompactReminder(payload, topLevel) {
  if (!topLevel || payload.hookEventName !== 'PreInvocation') return null;
  const invNum = Number(payload.invocationNum);
  if (Number.isFinite(invNum) && invNum > 0) return null;

  const guard = readGuardConfig();
  const remindOn = guard.inlineCompactRemindEnabled !== false;
  const autoClipOn = guard.autoLosslessCompactEnabled === true;
  if (!remindOn && !autoClipOn) return null;

  const promptText = String(payload.lastUserInput || '').trim();
  if (isExemptUserInput(promptText)) return null;
  // Never let cold-cache block swallow panel's own Auto-Iterate launch/stop commands or short workflow approvals/toggles
  if (isAutoIterateLaunchPrompt(promptText) || isAutoIterateStopPrompt(promptText)) {
    return null;
  }
  if (
    promptText.length <= 48 &&
    (isWorkflowApprovalPrompt(promptText, true) ||
      Boolean(detectWorkflowChatCommand(promptText)) ||
      Boolean(detectAdvisorChatCommand(promptText)))
  ) {
    return null;
  }

  const convId = String(payload.conversationId || '').trim();
  if (!convId || !payload.transcriptPath) return null;

  const warnLine = guard.compactWarnTokens || 180000;
  const tail = inspectTranscriptCacheTail(payload.transcriptPath, 262144);
  const curTokens = tail.hasData ? Number(tail.totalContextTokens || 0) : 0;

  const state = readCompactRemindState();
  if (curTokens < warnLine) {
    if (state[convId]) {
      delete state[convId];
      try {
        writeCompactRemindState(state);
      } catch {}
    }
    return null;
  }

  const now = Date.now();
  const stepIdx = Number(payload.initialNumSteps || 0);
  const prev = state[convId];
  if (prev && (now - Number(prev.ts || 0) < 180000 || stepIdx < Number(prev.stepIdx || 0) + 12)) {
    return null;
  }

  let copied = false;
  if (autoClipOn) {
    const fastCompact = tryBuildFastLosslessCompactCmd(payload.transcriptPath);
    if (fastCompact.cmd) {
      copied = copyTextToClipboard(fastCompact.cmd);
    }
  }

  state[convId] = { ts: now, stepIdx, tokens: curTokens, copied };
  try {
    writeCompactRemindState(state);
  } catch {}

  if (!remindOn) return null;

  const clipNote = copied
    ? '已自动将无损 `/compact` 写入剪贴板（0 token），本轮结束后在当前输入框按 `Ctrl+V` 回车即可原地无损压缩，无需新开对话。'
    : '可在侧边栏点 **复制无损 `/compact`** 后在当前输入框粘贴回车，原地无损压缩。';
  const md = `> **🗜️ 强化命中 · 当前上下文 ${formatTokensExact(curTokens)} tokens**（黄金线 ${formatTokensExact(warnLine)}）· ${clipNote}`;

  return {
    injectSteps: [
      {
        systemMessage: {
          systemMessage: '',
          metadata: {
            user_markdown: md,
          },
        },
      },
    ],
    terminationBehavior: '',
  };
}

function inspectTranscriptOrigin(transcriptPath, convId = '') {
  const tp = resolveCompactTranscriptPath(transcriptPath);
  if (tp && fs.existsSync(tp)) {
    try {
      const fd = fs.openSync(tp, 'r');
      try {
        const buf = Buffer.alloc(4096);
        const n = fs.readSync(fd, buf, 0, buf.length, 0);
        const firstLine = buf.toString('utf8', 0, n).split(/\r?\n/)[0];
        if (firstLine) {
          let content = firstLine;
          let isExplicitUser = false;
          try {
            const obj = JSON.parse(firstLine);
            content = String(obj?.content || '');
            isExplicitUser = obj.source === 'USER_EXPLICIT' && obj.type === 'USER_INPUT';
          } catch {
            // Step 0 line exceeds 4KB (typical for sub2/sub4 handoff prompts); inspect raw header directly
            isExplicitUser =
              /"source"\s*:\s*"USER_EXPLICIT"/.test(firstLine.slice(0, 400)) &&
              /"type"\s*:\s*"USER_INPUT"/.test(firstLine.slice(0, 400));
          }
          const workerMeta = parseAutoIterateWorkerPrompt(content);
          if (workerMeta) {
            return { topLevel: false, workerMeta };
          }
          if (!isExplicitUser) {
            return { topLevel: false, workerMeta: null };
          }
        }
      } finally {
        fs.closeSync(fd);
      }
    } catch {
      // fall through
    }
  }
  if (convId && isKnownSubagentInDb(convId)) {
    return { topLevel: false, workerMeta: null };
  }
  return { topLevel: true, workerMeta: null };
}

function main() {
  const raw = readStdinSync().trim();
  let output = {};
  let isPreTool = false;
  if (raw) {
    try {
      const payload = JSON.parse(raw);
      isPreTool = payload?.hookEventName === 'PreToolUse';
      if (isPreTool) output = { decision: 'allow' };
      const stateDir = getStateDir();
      const outPath = path.join(stateDir, 'latest.json');
      let prev = {};
      try {
        if (fs.existsSync(outPath)) {
          prev = JSON.parse(fs.readFileSync(outPath, 'utf8')) || {};
        }
      } catch {
        prev = {};
      }

      const now = Date.now();
      const running = prev.running && typeof prev.running === 'object' ? { ...prev.running } : {};
      const stopped = prev.stopped && typeof prev.stopped === 'object' ? { ...prev.stopped } : {};
      for (const [cid, info] of Object.entries(running)) {
        if (!info || !Number.isFinite(Number(info.ts)) || now - Number(info.ts) > 120000) {
          delete running[cid];
        }
      }
      for (const [cid, ts] of Object.entries(stopped)) {
        if (!Number.isFinite(Number(ts)) || now - Number(ts) > 600000) {
          delete stopped[cid];
        }
      }

      const convId = String(payload.conversationId || '');
      const eventName = String(payload.hookEventName || '');
      const toolName = String(payload.toolCall?.name || '');
      const rawToolPath = String(
        payload.toolCall?.args?.Path ||
          payload.toolCall?.args?.AbsolutePath ||
          payload.toolCall?.args?.path ||
          '',
      );
      const liveSkillHit = extractSkillFromSinglePath(rawToolPath);
      if (convId) {
        if (eventName === 'Stop') {
          delete running[convId];
          stopped[convId] = now;
        } else {
          delete stopped[convId];
          running[convId] = {
            ts: now,
            event: eventName,
            toolName: toolName || running[convId]?.toolName || '',
            skillName: liveSkillHit?.skillName || (eventName === 'PreToolUse' ? '' : running[convId]?.skillName || ''),
            modelName: payload.modelName || running[convId]?.modelName || '',
          };
        }
      }

      const compactPath = resolveCompactTranscriptPath(payload.transcriptPath || '');
      const origin = inspectTranscriptOrigin(compactPath, convId);
      const topLevel = origin.topLevel;
      if (!topLevel && origin.workerMeta?.parentConvId && convId) {
        recordAutoIterateWorkerActivity(origin.workerMeta.parentConvId, {
          id: convId,
          slotKey: origin.workerMeta.slotKey,
          round: origin.workerMeta.round,
          role: origin.workerMeta.role,
          model: payload.modelName || '',
          stepCount: Number(payload.initialNumSteps || 0),
          isRunning: eventName !== 'Stop',
        });
      }
      const promptBody = String(payload.prompt || payload.userPrompt || payload.lastUserInput || '');
      const isFirstInvocationPrompt =
        eventName === 'UserPromptSubmit' ||
        (eventName === 'PreInvocation' && Number(payload.invocationNum) === 0);
      const isRealUserPrompt =
        topLevel &&
        isFirstInvocationPrompt &&
        !promptBody.includes('[agy-dart TTL保活');
      const record = {
        conversationId: topLevel || !prev.conversationId ? convId : prev.conversationId,
        transcriptPath: topLevel || !prev.transcriptPath ? compactPath : prev.transcriptPath,
        modelName: topLevel || !prev.modelName ? payload.modelName || '' : prev.modelName,
        hookEventName: eventName,
        toolName,
        updatedAt: new Date(now).toISOString(),
        lastUserPromptConvId: isRealUserPrompt && convId ? convId : prev.lastUserPromptConvId || '',
        lastUserPromptTs: isRealUserPrompt && convId ? now : Number(prev.lastUserPromptTs) || 0,
        running,
        stopped,
      };
      const prevUpdatedMs = prev.updatedAt ? Date.parse(prev.updatedAt) : 0;
      const prevRun = convId ? prev.running?.[convId] : null;
      const nextSkill = liveSkillHit?.skillName || (eventName === 'PreToolUse' ? '' : prevRun?.skillName || '');
      const stateChanged =
        isRealUserPrompt ||
        eventName === 'Stop' ||
        !prev.updatedAt ||
        now - prevUpdatedMs >= 8000 ||
        record.conversationId !== prev.conversationId ||
        record.hookEventName !== prev.hookEventName ||
        record.toolName !== prev.toolName ||
        record.modelName !== prev.modelName ||
        nextSkill !== (prevRun?.skillName || '');
      if (stateChanged) {
        writeJsonAtomic(outPath, record);
      }

      const readSaveDecision = evaluateSmartReadSaver(payload);
      if (readSaveDecision) {
        output = readSaveDecision;
      } else if (eventName === 'PreToolUse') {
        const aiGate = evaluateAutoIterateGate(payload, topLevel);
        if (aiGate) {
          output = aiGate;
        } else {
          const wfPreTool = evaluateWorkflowHook(payload, topLevel);
          if (wfPreTool) output = wfPreTool;
        }
      } else if (eventName === 'PostToolUse') {
        const wfPostTool = evaluateWorkflowHook(payload, topLevel);
        if (wfPostTool) output = wfPostTool;
      } else if (eventName === 'Stop') {
        evaluateAutoIterateGate(payload, topLevel);
        const wfStop = evaluateWorkflowHook(payload, topLevel);
        if (wfStop) output = wfStop;
      } else {
        // Always evaluate auto-iterate, advisor & workflow state transitions BEFORE cold-refill terminate so user actions are never lost
        const aiPreInv = evaluateAutoIterateGate(payload, topLevel);
        const advPreInv = evaluateAdvisorHook(payload, topLevel);
        const wfPreInv = evaluateWorkflowHook(payload, topLevel);
        const blockDecision = evaluateColdRefillGuard(payload, topLevel);
        if (blockDecision && blockDecision.terminationBehavior === 'terminate') {
          output = blockDecision;
        } else {
          const remindDecision = blockDecision ? null : evaluateInlineCompactReminder(payload, topLevel);
          const mergedSteps = [
            ...(Array.isArray(blockDecision?.injectSteps) ? blockDecision.injectSteps : []),
            ...(Array.isArray(remindDecision?.injectSteps) ? remindDecision.injectSteps : []),
            ...(Array.isArray(aiPreInv?.injectSteps) ? aiPreInv.injectSteps : []),
            ...(Array.isArray(advPreInv?.injectSteps) ? advPreInv.injectSteps : []),
            ...(Array.isArray(wfPreInv?.injectSteps) ? wfPreInv.injectSteps : []),
          ];
          if (mergedSteps.length > 0) {
            output = { injectSteps: mergedSteps };
          }
        }
      }
    } catch {
      // Fail-open: PreToolUse requires decision:"allow", other events use {}
      output = isPreTool || raw.includes('"PreToolUse"') ? { decision: 'allow' } : {};
    }
  }
  process.stdout.write(JSON.stringify(output));
}

main();
