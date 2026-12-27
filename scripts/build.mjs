import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
fs.mkdirSync(distDir, { recursive: true });

const result = await esbuild.build({
  entryPoints: [path.join(rootDir, 'src', 'ui.ts')],
  bundle: true,
  minify: true,
  charset: 'utf8',
  format: 'iife',
  write: false,
  target: ['es2020'],
});

const jsCode = result.outputFiles[0].text;

const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>强化命中</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 8px;
      background: var(--color-background-primary, #0b0d12);
      color: var(--color-text-primary, #f4f4f5);
      font-family: var(--font-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif);
      font-size: 12px;
      line-height: 1.42;
      overflow-x: hidden;
      -webkit-font-smoothing: antialiased;
    }
    .shell {
      max-width: 760px;
      width: 100%;
      min-width: 0;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    /* Top Header */
    .top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px 8px;
      padding: 8px 11px;
      border-radius: 11px;
      background: var(--color-background-secondary, #14171f);
      border: 1px solid var(--color-border-primary, rgba(255, 255, 255, 0.08));
    }
    .title-group {
      display: flex;
      align-items: center;
      gap: 7px;
      flex-wrap: wrap;
      min-width: 0;
    }
    h1 {
      margin: 0;
      font-size: 14px;
      font-weight: 700;
      letter-spacing: -0.01em;
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      flex-shrink: 0;
    }
    @keyframes pulseGlow {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.55; transform: scale(0.88); }
    }
    .dot.pill-plan { background: #38bdf8; box-shadow: 0 0 0 4px rgba(56, 189, 248, 0.22); animation: pulseGlow 1.4s infinite ease-in-out; }
    .dot.pill-exec { background: #34d399; box-shadow: 0 0 0 4px rgba(52, 211, 153, 0.22); animation: pulseGlow 1.4s infinite ease-in-out; }
    .dot.pill-ready { background: #10b981; }
    .dot.pill-idle { background: #71717a; }

    .phase-pill, .state-chip {
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 600;
      white-space: nowrap;
    }
    .phase-pill.pill-plan { background: rgba(56, 189, 248, 0.16); color: #7dd3fc; border: 1px solid rgba(56, 189, 248, 0.36); }
    .phase-pill.pill-exec { background: rgba(52, 211, 153, 0.16); color: #6ee7b7; border: 1px solid rgba(52, 211, 153, 0.36); }
    .phase-pill.pill-ready { background: rgba(16, 185, 129, 0.12); color: #a7f3d0; border: 1px solid rgba(16, 185, 129, 0.28); }
    .phase-pill.pill-idle { background: rgba(113, 113, 122, 0.16); color: var(--color-text-secondary, #a1a1aa); border: 1px solid rgba(255, 255, 255, 0.08); }
    .sync-clock {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 10px;
      color: var(--color-text-tertiary, #71717a);
      white-space: nowrap;
    }

    .state-chip.is-warm { background: rgba(16, 185, 129, 0.14); color: #6ee7b7; border: 1px solid rgba(16, 185, 129, 0.32); }
    .state-chip.is-warn { background: rgba(245, 158, 11, 0.14); color: #fcd34d; border: 1px solid rgba(245, 158, 11, 0.35); }
    .state-chip.is-cold { background: rgba(239, 68, 68, 0.16); color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.38); }
    .state-chip.is-idle { background: rgba(113, 113, 122, 0.16); color: var(--color-text-secondary, #a1a1aa); border: 1px solid rgba(255, 255, 255, 0.08); }

    /* Buttons */
    .btn-group { display: flex; align-items: center; gap: 6px; }
    .btn {
      padding: 5px 10px;
      border-radius: 8px;
      border: 1px solid var(--color-border-primary, rgba(255, 255, 255, 0.12));
      background: var(--color-background-tertiary, #1f2430);
      color: var(--color-text-primary, #f4f4f5);
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      transition: filter 0.15s ease, transform 0.1s ease;
    }
    .btn:hover:not(:disabled) { filter: brightness(1.12); }
    .btn:active:not(:disabled) { transform: scale(0.98); }
    .btn:disabled { opacity: 0.55; cursor: default; }
    .btn-green { background: rgba(16, 185, 129, 0.18); border-color: rgba(16, 185, 129, 0.42); color: #6ee7b7; }
    .btn-amber { background: rgba(245, 158, 11, 0.22); border-color: rgba(245, 158, 11, 0.55); color: #fde68a; }
    .btn-blue { background: rgba(56, 189, 248, 0.18); border-color: rgba(56, 189, 248, 0.42); color: #7dd3fc; }
    .btn-99 { background: rgba(168, 85, 247, 0.16); border-color: rgba(168, 85, 247, 0.45); color: #d8b4fe; }
    .btn-99-on {
      background: linear-gradient(135deg, rgba(16, 185, 129, 0.28), rgba(168, 85, 247, 0.28));
      border-color: rgba(52, 211, 153, 0.6);
      color: #a7f3d0;
      box-shadow: 0 0 12px rgba(16, 185, 129, 0.2);
    }

    /* Model Role Cards */
    .cards {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    @media (max-width: 440px) {
      .cards { grid-template-columns: 1fr; }
    }
    .role-card {
      padding: 9px 12px;
      border-radius: 11px;
      background: var(--color-background-secondary, #14171f);
      border: 1px solid var(--color-border-primary, rgba(255, 255, 255, 0.08));
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .role-card.plan-ring {
      border-color: rgba(56, 189, 248, 0.55);
      background: linear-gradient(155deg, rgba(56, 189, 248, 0.12), var(--color-background-secondary, #14171f) 65%);
    }
    .role-card.exec-ring {
      border-color: rgba(52, 211, 153, 0.55);
      background: linear-gradient(155deg, rgba(52, 211, 153, 0.12), var(--color-background-secondary, #14171f) 65%);
    }
    .card-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
    .role-label { font-size: 11px; font-weight: 600; color: var(--color-text-secondary, #9ca3af); }
    .live-tag { padding: 1px 7px; border-radius: 999px; font-size: 10px; font-weight: 700; }
    .exec-tag { background: rgba(52, 211, 153, 0.22); color: #6ee7b7; }
    .step-tag { font-size: 10.5px; color: var(--color-text-tertiary, #71717a); }
    .model-name { font-size: 14px; font-weight: 700; letter-spacing: -0.01em; word-break: break-word; }
    .model-raw { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 10px; color: var(--color-text-secondary, #8b949e); word-break: break-all; }

    /* Unified Section Panel */
    .panel {
      padding: 10px 11px;
      border-radius: 11px;
      background: var(--color-background-secondary, #14171f);
      border: 1px solid var(--color-border-primary, rgba(255, 255, 255, 0.08));
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
      max-width: 100%;
      overflow: hidden;
    }
    .panel-tight {
      padding: 7px 9px;
    }

    /* Compact agy-dart Linkage Strip */
    .link-strip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px;
      padding: 6px 9px;
      border-radius: 8px;
    }
    .link-inline-text { font-size: 11px; color: var(--color-text-secondary, #d4d4d8); }
    .link-inline-text b { color: var(--color-text-primary, #f4f4f5); }
    .link-ok {
      background: linear-gradient(135deg, rgba(16, 185, 129, 0.13), rgba(56, 189, 248, 0.08));
      border: 1px solid rgba(16, 185, 129, 0.34);
    }
    .link-left { display: flex; align-items: center; gap: 9px; }
    .link-dot {
      width: 9px;
      height: 9px;
      border-radius: 999px;
      background: #34d399;
      box-shadow: 0 0 0 4px rgba(52, 211, 153, 0.22);
      flex-shrink: 0;
    }
    .link-pills { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
    .lp {
      padding: 2px 7px;
      border-radius: 6px;
      font-size: 10px;
      font-weight: 600;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.08);
      color: var(--color-text-tertiary, #71717a);
    }
    .lp-ok {
      background: rgba(16, 185, 129, 0.14);
      border-color: rgba(16, 185, 129, 0.3);
      color: #6ee7b7;
    }
    .lp-99 {
      background: rgba(168, 85, 247, 0.18);
      border-color: rgba(168, 85, 247, 0.42);
      color: #d8b4fe;
    }

    .sec-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .sec-title-group { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
    .sec-title { font-size: 12px; font-weight: 700; color: var(--color-text-primary, #e4e4e7); }

    /* Impact & 95%+ Target Card */
    .impact-box {
      padding: 10px 12px;
      border-radius: 10px;
      background: var(--color-background-primary, #0b0d12);
      border: 1px solid rgba(255, 255, 255, 0.07);
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .impact-compare-3 {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 7px;
    }
    @media (max-width: 480px) {
      .impact-compare-3 { grid-template-columns: 1fr; }
    }
    .imp-card {
      padding: 8px 10px;
      border-radius: 9px;
      background: rgba(255, 255, 255, 0.025);
      border: 1px solid rgba(255, 255, 255, 0.06);
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .imp-card-warm {
      border-color: rgba(16, 185, 129, 0.38);
      background: linear-gradient(145deg, rgba(16, 185, 129, 0.11), rgba(56, 189, 248, 0.04));
    }
    .imp-lbl { font-size: 10px; color: var(--color-text-secondary, #8b949e); }
    .imp-num { font-size: 18px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.2; font-variant-numeric: tabular-nums; }
    .imp-base { color: var(--color-text-secondary, #a1a1aa); }
    .c-blue { color: #38bdf8; }
    .c-emerald { color: #6ee7b7; }
    .imp-sub { font-size: 10px; color: var(--color-text-tertiary, #71717a); word-break: break-all; }
    .mono-num {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-variant-numeric: tabular-nums;
    }

    /* Live Pure-Integer Current Turn & Conversation Total Hero Counters */
    .tok-hero-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(295px, 1fr));
      gap: 8px;
      min-width: 0;
    }
    .tok-hero-card {
      padding: 10px 11px;
      border-radius: 11px;
      background: linear-gradient(155deg, rgba(16, 185, 129, 0.09), var(--color-background-secondary, #14171f) 70%);
      border: 1px solid rgba(16, 185, 129, 0.3);
      display: flex;
      flex-direction: column;
      gap: 6px;
      min-width: 0;
      overflow: hidden;
    }
    .tok-hero-card.tok-hero-active {
      border-color: rgba(52, 211, 153, 0.68);
      box-shadow: 0 0 14px rgba(16, 185, 129, 0.18);
    }
    .tok-hero-card.tok-hero-total {
      background: linear-gradient(155deg, rgba(56, 189, 248, 0.1), var(--color-background-secondary, #14171f) 70%);
      border-color: rgba(56, 189, 248, 0.34);
    }
    .tok-hero-title {
      font-size: 11px;
      font-weight: 700;
      color: var(--color-text-primary, #e4e4e7);
    }
    .tok-hero-val {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-variant-numeric: tabular-nums;
      font-size: clamp(17px, 4.4vw, 22px);
      font-weight: 800;
      letter-spacing: -0.02em;
      line-height: 1.15;
      word-break: break-all;
      display: flex;
      align-items: baseline;
      gap: 5px;
      flex-wrap: wrap;
    }
    .tok-unit {
      font-size: 11px;
      font-weight: 600;
      color: var(--color-text-tertiary, #8b949e);
      letter-spacing: 0;
    }
    .tok-mini-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
      gap: 4px 8px;
      padding: 6px 8px;
      border-radius: 8px;
      background: rgba(0, 0, 0, 0.24);
      border: 1px solid rgba(255, 255, 255, 0.05);
      min-width: 0;
    }
    .tok-mini-cell {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 4px;
      min-width: 0;
    }
    .tok-mini-k {
      font-size: 9.5px;
      color: var(--color-text-tertiary, #8b949e);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .tok-mini-v {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-variant-numeric: tabular-nums;
      font-size: 10.5px;
      font-weight: 700;
      color: var(--color-text-primary, #f4f4f5);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .tok-hero-foot {
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: 10px;
      color: var(--color-text-secondary, #8b949e);
      font-variant-numeric: tabular-nums;
      min-width: 0;
    }
    .tok-prompt {
      color: var(--color-text-tertiary, #71717a);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* Effective Used Tokens Strip */
    .eff-strip {
      border-color: rgba(16, 185, 129, 0.34);
      background: linear-gradient(150deg, rgba(16, 185, 129, 0.08), var(--color-background-secondary, #14171f) 72%);
      gap: 6px;
    }
    .eff-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(165px, 1fr));
      gap: 6px;
      min-width: 0;
    }
    .eff-cell {
      padding: 6px 9px;
      border-radius: 8px;
      background: rgba(0, 0, 0, 0.24);
      border: 1px solid rgba(255, 255, 255, 0.06);
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .eff-val {
      font-size: 16px;
      font-weight: 800;
      line-height: 1.15;
      word-break: break-all;
    }
    .eff-val small { font-size: 10px; font-weight: 500; color: var(--color-text-tertiary, #8b949e); }
    .eff-breakdown {
      font-size: 10px;
      color: var(--color-text-secondary, #8b949e);
      line-height: 1.4;
    }
    .eff-breakdown b { color: var(--color-text-primary, #e4e4e7); }

    /* Real-Time Quality Check & Tool Token Attribution */
    .qc-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 7px;
    }
    @media (max-width: 460px) {
      .qc-grid { grid-template-columns: 1fr; }
    }
    .qc-card {
      padding: 8px 10px;
      border-radius: 9px;
      background: var(--color-background-primary, #0b0d12);
      border: 1px solid rgba(255, 255, 255, 0.07);
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .qc-card.qc-ok { border-color: rgba(16, 185, 129, 0.28); }
    .qc-card.qc-warn { border-color: rgba(245, 158, 11, 0.38); background: rgba(245, 158, 11, 0.04); }
    .qc-card.qc-alert { border-color: rgba(239, 68, 68, 0.42); background: rgba(239, 68, 68, 0.05); }
    .qc-head { display: flex; align-items: center; gap: 5px; }
    .qc-dot { width: 6px; height: 6px; border-radius: 999px; flex-shrink: 0; }
    .qc-dot.qc-ok { background: #10b981; }
    .qc-dot.qc-warn { background: #f59e0b; }
    .qc-dot.qc-alert { background: #ef4444; }
    .qc-lbl { font-size: 10.5px; font-weight: 600; color: var(--color-text-secondary, #a1a1aa); }
    .qc-val { font-size: 12px; font-weight: 700; color: var(--color-text-primary, #f4f4f5); }
    .qc-hint { font-size: 10px; color: var(--color-text-tertiary, #71717a); }
    .qc-tools { display: flex; flex-direction: column; gap: 4px; }
    .qc-tool-list { display: flex; flex-direction: column; gap: 4px; }
    .qc-tool-row {
      display: grid;
      grid-template-columns: 118px minmax(40px, 1fr) auto;
      align-items: center;
      gap: 8px;
      font-size: 10.5px;
    }
    .qc-tool-name {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      color: var(--color-text-primary, #e4e4e7);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .qc-tool-bar-wrap {
      height: 6px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.06);
      overflow: hidden;
    }
    .qc-tool-bar {
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #38bdf8, #a855f7);
    }
    .qc-tool-stat {
      color: var(--color-text-primary, #f4f4f5);
      white-space: nowrap;
      font-size: 10.5px;
    }
    .qc-tool-stat small { color: var(--color-text-tertiary, #8b949e); }

    /* Per-Model Exact Token Breakdown */
    .mb-list { display: flex; flex-direction: column; gap: 6px; }
    .mb-card {
      padding: 8px 10px;
      border-radius: 9px;
      background: var(--color-background-primary, #0b0d12);
      border: 1px solid rgba(255, 255, 255, 0.07);
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .mb-card.mb-card-active {
      border-color: rgba(16, 185, 129, 0.42);
      background: linear-gradient(145deg, rgba(16, 185, 129, 0.08), var(--color-background-primary, #0b0d12) 70%);
    }
    .mb-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .mb-name-group { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .mb-name { font-size: 12px; font-weight: 700; color: var(--color-text-primary, #f4f4f5); }
    .mb-total { font-size: 13px; font-weight: 800; }
    .mb-total small { font-size: 10px; font-weight: 500; color: var(--color-text-tertiary, #8b949e); margin-left: 2px; }
    .mb-stats {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 10px;
      font-size: 10.5px;
      color: var(--color-text-secondary, #a1a1aa);
    }
    .mb-stats b { color: var(--color-text-primary, #f4f4f5); }
    .mb-stats small { color: var(--color-text-tertiary, #8b949e); }

    /* Recent 6 Turns Comparison */
    .turn-row {
      display: grid;
      grid-template-columns: 44px minmax(88px, 1fr) 64px 76px 76px 46px;
      min-width: 440px;
      align-items: center;
      gap: 6px;
      padding: 4px 8px;
      font-size: 10.5px;
      border-top: 1px solid rgba(255, 255, 255, 0.04);
    }
    .turn-row.stream-head {
      border-top: none;
      background: rgba(255, 255, 255, 0.03);
      font-size: 10px;
      font-weight: 600;
      color: var(--color-text-secondary, #8b949e);
    }
    .turn-row-cur { background: rgba(16, 185, 129, 0.06); }
    .turn-bar {
      height: 6px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.06);
      overflow: hidden;
      display: flex;
    }
    .turn-bar-eff { height: 100%; background: #10b981; }
    .turn-bar-waste { height: 100%; background: #ef4444; }

    /* Blocked Invalid Tokens / Fluff & Defenses */
    .wb-hero-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 7px;
      min-width: 0;
    }
    .wb-hero-card {
      padding: 9px 11px;
      border-radius: 9px;
      background: var(--color-background-primary, #0b0d12);
      border: 1px solid rgba(255, 255, 255, 0.08);
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .wb-hero-block { border-color: rgba(16, 185, 129, 0.36); background: linear-gradient(150deg, rgba(16, 185, 129, 0.1), var(--color-background-primary, #0b0d12) 70%); }
    .wb-hero-cache { border-color: rgba(56, 189, 248, 0.34); background: linear-gradient(150deg, rgba(56, 189, 248, 0.09), var(--color-background-primary, #0b0d12) 70%); }
    .wb-hero-val { font-size: 19px; font-weight: 800; line-height: 1.15; word-break: break-all; }
    .wb-sources {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 5px 8px;
      padding: 7px 9px;
      border-radius: 8px;
      background: rgba(0, 0, 0, 0.22);
      border: 1px solid rgba(255, 255, 255, 0.05);
    }
    @media (max-width: 440px) {
      .wb-sources { grid-template-columns: 1fr; }
    }
    .wb-src-cell { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; }
    .wb-src-cell small { color: var(--color-text-tertiary, #8b949e); font-weight: 500; }
    .wb-recent { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; }
    .wb-def-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 5px;
    }
    @media (max-width: 480px) {
      .wb-def-grid { grid-template-columns: 1fr; }
    }
    .wb-def-pill {
      display: flex;
      align-items: center;
      gap: 5px;
      padding: 5px 8px;
      border-radius: 7px;
      font-size: 10px;
      border: 1px solid rgba(255, 255, 255, 0.07);
      background: var(--color-background-primary, #0b0d12);
      min-width: 0;
    }
    .wb-def-pill.wb-def-on { border-color: rgba(16, 185, 129, 0.28); }
    .wb-def-pill.wb-def-off { border-color: rgba(245, 158, 11, 0.35); opacity: 0.85; }
    .wb-def-pill b { color: var(--color-text-primary, #f4f4f5); white-space: nowrap; }
    .wb-def-sub { color: var(--color-text-tertiary, #8b949e); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    /* Lossless Context Compaction Engine */
    .cp-panel-hot {
      border-color: rgba(245, 158, 11, 0.45);
      box-shadow: 0 0 12px rgba(245, 158, 11, 0.1);
    }
    .cp-meter-wrap { display: flex; flex-direction: column; gap: 5px; }
    .cp-stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 7px;
      min-width: 0;
    }
    .cp-stat-cell {
      padding: 8px 10px;
      border-radius: 9px;
      background: var(--color-background-primary, #0b0d12);
      border: 1px solid rgba(255, 255, 255, 0.07);
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .cp-stat-val { font-size: 15px; font-weight: 800; line-height: 1.2; word-break: break-all; }
    .cp-stat-val small { font-size: 10px; font-weight: 500; color: var(--color-text-tertiary, #8b949e); }
    .cp-anchor-box {
      padding: 8px 10px;
      border-radius: 8px;
      background: rgba(16, 185, 129, 0.06);
      border: 1px solid rgba(16, 185, 129, 0.25);
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .cp-anchor-head { font-size: 10.5px; font-weight: 700; color: #a7f3d0; }
    .cp-goal-line {
      font-size: 10px;
      color: var(--color-text-secondary, #a1a1aa);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .delta-up { background: rgba(16, 185, 129, 0.18); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.4); }
    .delta-down { background: rgba(239, 68, 68, 0.16); color: #fca5a5; border: 1px solid rgba(239, 68, 68, 0.35); }
    .delta-flat { background: rgba(113, 113, 122, 0.18); color: #a1a1aa; border: 1px solid rgba(255, 255, 255, 0.1); }
    .cid-badge {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 10px;
      padding: 1px 6px;
      border-radius: 5px;
      background: rgba(255, 255, 255, 0.05);
      color: var(--color-text-tertiary, #8b949e);
      flex-shrink: 0;
    }
    .mini-tag-row {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: 2px;
    }
    .stream-wrap {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-top: 2px;
    }
    .stream-table {
      display: flex;
      flex-direction: column;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.06);
      background: rgba(255, 255, 255, 0.015);
      overflow-x: auto;
      max-width: 100%;
    }
    .stream-row {
      display: grid;
      grid-template-columns: 44px 56px minmax(96px, 1fr) 74px 66px 56px 48px;
      min-width: 470px;
      align-items: center;
      gap: 6px;
      padding: 4px 8px;
      font-size: 10.5px;
      border-top: 1px solid rgba(255, 255, 255, 0.04);
    }
    .stream-row.stream-head {
      border-top: none;
      background: rgba(255, 255, 255, 0.03);
      font-size: 10px;
      font-weight: 600;
      color: var(--color-text-secondary, #8b949e);
    }
    .stream-tool {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 10px;
    }
    .num-col {
      text-align: right;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .mono-dim {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      color: var(--color-text-tertiary, #8b949e);
      font-size: 10px;
      white-space: nowrap;
    }

    /* Skill Invocation Visualization */
    .sk-builtin { background: #38bdf8; }
    .sk-plugin { background: #10b981; }
    .sk-migrated { background: #a855f7; }
    .sk-custom { background: #f59e0b; }
    .sk-other { background: #64748b; }

    .sk-share-wrap { margin-top: -2px; }
    .sk-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    @media (max-width: 500px) {
      .sk-grid { grid-template-columns: 1fr; }
    }
    .sk-card {
      padding: 9px 11px;
      border-radius: 9px;
      background: var(--color-background-primary, #0b0d12);
      border: 1px solid rgba(255, 255, 255, 0.08);
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .sk-card-active {
      border-color: rgba(52, 211, 153, 0.55);
      box-shadow: 0 0 12px rgba(16, 185, 129, 0.16);
    }
    .sk-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .sk-name-row {
      display: flex;
      align-items: center;
      gap: 5px;
      min-width: 0;
      flex-wrap: wrap;
    }
    .sk-dot {
      display: inline-block;
      width: 7px;
      height: 7px;
      border-radius: 999px;
      flex-shrink: 0;
    }
    .sk-name {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12.5px;
      font-weight: 700;
      color: var(--color-text-primary, #f4f4f5);
      word-break: break-all;
    }
    .sk-badge {
      padding: 1px 6px;
      border-radius: 999px;
      font-size: 9.5px;
      font-weight: 600;
      color: #f8fafc;
    }
    .sk-badge.sk-builtin { background: rgba(56, 189, 248, 0.18); color: #7dd3fc; border: 1px solid rgba(56, 189, 248, 0.35); }
    .sk-badge.sk-plugin { background: rgba(16, 185, 129, 0.18); color: #6ee7b7; border: 1px solid rgba(16, 185, 129, 0.35); }
    .sk-badge.sk-migrated { background: rgba(168, 85, 247, 0.18); color: #d8b4fe; border: 1px solid rgba(168, 85, 247, 0.38); }
    .sk-badge.sk-custom { background: rgba(245, 158, 11, 0.18); color: #fcd34d; border: 1px solid rgba(245, 158, 11, 0.38); }
    .sk-badge.sk-other { background: rgba(100, 116, 139, 0.2); color: #cbd5e1; border: 1px solid rgba(100, 116, 139, 0.35); }

    .sk-count {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12px;
      font-weight: 800;
      color: #6ee7b7;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .sk-count small {
      font-size: 10px;
      font-weight: 500;
      color: var(--color-text-tertiary, #8b949e);
    }
    .sk-meter {
      height: 5px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.06);
      overflow: hidden;
    }
    .sk-meter-fill {
      height: 100%;
      border-radius: 999px;
      transition: width 0.3s ease;
    }
    .sk-desc {
      font-size: 10.5px;
      color: var(--color-text-secondary, #9ca3af);
      line-height: 1.38;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .sk-files {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .sk-file-chip {
      padding: 1px 5px;
      border-radius: 4px;
      font-size: 9.5px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.08);
      color: #cbd5e1;
      word-break: break-all;
    }
    .sk-meta {
      font-size: 10px;
      color: var(--color-text-tertiary, #71717a);
      margin-top: auto;
    }
    .sk-tl-row {
      display: grid;
      grid-template-columns: 44px 56px 84px 124px minmax(120px, 1fr);
      min-width: 460px;
      align-items: center;
      gap: 6px;
      padding: 4px 8px;
      font-size: 10.5px;
      border-top: 1px solid rgba(255, 255, 255, 0.04);
    }
    .sk-tl-row.stream-head {
      border-top: none;
      background: rgba(255, 255, 255, 0.03);
      font-size: 10px;
      font-weight: 600;
      color: var(--color-text-secondary, #8b949e);
    }
    .sk-tl-name {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 10.5px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .sk-act-tag {
      display: inline-block;
      padding: 0 4px;
      border-radius: 3px;
      font-size: 9.5px;
      background: rgba(168, 85, 247, 0.16);
      color: #d8b4fe;
      border: 1px solid rgba(168, 85, 247, 0.3);
      margin-right: 3px;
    }
    .sk-inline-pill {
      display: inline-block;
      padding: 0 5px;
      border-radius: 4px;
      font-size: 9.5px;
      font-weight: 600;
      background: rgba(168, 85, 247, 0.2);
      color: #e9d5ff;
      border: 1px solid rgba(168, 85, 247, 0.4);
    }

    .target-meter {
      position: relative;
      height: 7px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.06);
      overflow: visible;
    }
    .target-mark {
      position: absolute;
      top: -3px;
      bottom: -3px;
      width: 2px;
      background: rgba(244, 244, 245, 0.85);
      border-radius: 2px;
      box-shadow: 0 0 5px rgba(255, 255, 255, 0.45);
    }
    .target-mark-99 {
      background: #c084fc;
      box-shadow: 0 0 6px rgba(192, 132, 252, 0.75);
    }

    /* Loss Attribution Stacked Bar */
    .loss-wrap {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 8px 10px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.02);
      border: 1px solid rgba(255, 255, 255, 0.05);
    }
    .loss-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px;
    }
    .loss-head b { color: var(--color-text-primary, #e4e4e7); }
    .loss-track {
      display: flex;
      height: 8px;
      border-radius: 999px;
      overflow: hidden;
      background: rgba(255, 255, 255, 0.06);
      gap: 1px;
    }
    .loss-seg { height: 100%; transition: width 0.3s ease; }
    .lb-coldTtl { background: #ef4444; }
    .lb-replicaJitter { background: #a855f7; }
    .lb-steadyDelta { background: #38bdf8; }
    .lb-modelSwitch { background: #f59e0b; }
    .lb-startupCompact { background: #64748b; }
    .loss-legend {
      display: flex;
      flex-wrap: wrap;
      gap: 5px 10px;
      font-size: 10px;
      color: var(--color-text-secondary, #a1a1aa);
    }
    .loss-item { display: inline-flex; align-items: center; gap: 3px; }
    .loss-item b { color: var(--color-text-primary, #f4f4f5); font-weight: 700; }
    .loss-sub { color: var(--color-text-tertiary, #71717a); }
    .loss-zero { opacity: 0.45; }

    .spark-wrap { display: flex; flex-direction: column; gap: 5px; }
    .spark-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; }
    .spark-title { font-size: 10px; color: var(--color-text-secondary, #8b949e); }
    .spark-legend { display: flex; align-items: center; gap: 6px; font-size: 10px; color: var(--color-text-tertiary, #71717a); flex-wrap: wrap; }
    .lg-dot { display: inline-block; width: 6px; height: 6px; border-radius: 2px; margin-right: 2px; flex-shrink: 0; }
    .lg-99 { background: #6ee7b7; }
    .lg-95 { background: #10b981; }
    .lg-mid { background: #38bdf8; }
    .lg-jitter { background: #a855f7; }
    .lg-low { background: #ef4444; }
    .spark-chart {
      position: relative;
      height: 44px;
      display: flex;
      align-items: flex-end;
      gap: 3px;
      padding: 4px 2px 0;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }
    .spark-target-line {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 95%;
      border-top: 1px dashed rgba(244, 244, 245, 0.35);
      pointer-events: none;
    }
    .spark-target-99 {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 99%;
      border-top: 1px dashed rgba(192, 132, 252, 0.55);
      pointer-events: none;
    }
    .spark-col {
      flex: 1;
      height: 100%;
      display: flex;
      align-items: flex-end;
    }
    .spark-bar { width: 100%; border-radius: 3px 3px 0 0; min-height: 3px; transition: height 0.25s ease; }
    .sb-99 { background: linear-gradient(180deg, #a7f3d0, #10b981); }
    .sb-95 { background: linear-gradient(180deg, #34d399, #059669); }
    .sb-mid { background: linear-gradient(180deg, #38bdf8, #0284c7); }
    .sb-jitter { background: linear-gradient(180deg, #c084fc, #7e22ce); }
    .sb-low { background: linear-gradient(180deg, #f87171, #dc2626); }
    .c-red { color: #f87171; }

    /* Live Active Conversation Banner */
    .sess-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 10px;
      border-radius: 9px;
      background: var(--color-background-primary, #0b0d12);
      border: 1px solid rgba(255, 255, 255, 0.07);
      color: var(--color-text-primary, #f4f4f5);
      text-align: left;
      cursor: pointer;
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .sess-row:hover { border-color: rgba(255, 255, 255, 0.18); }
    .sess-row.sess-active {
      border-color: rgba(56, 189, 248, 0.5);
      background: linear-gradient(135deg, rgba(56, 189, 248, 0.09), var(--color-background-primary, #0b0d12) 70%);
    }
    .sess-left { min-width: 0; flex: 1; }
    .sess-top { display: flex; align-items: center; gap: 6px; }
    .sess-title {
      font-size: 12px;
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .sess-meta {
      margin-top: 3px;
      font-size: 10px;
      color: var(--color-text-secondary, #8b949e);
      line-height: 1.45;
      white-space: normal;
      word-break: break-word;
    }
    .run-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
      background: rgba(16, 185, 129, 0.18);
      color: #34d399;
      border: 1px solid rgba(16, 185, 129, 0.4);
      flex-shrink: 0;
    }
    .run-dot {
      width: 6px;
      height: 6px;
      border-radius: 999px;
      background: #34d399;
      box-shadow: 0 0 6px #34d399;
    }
    .sess-right {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      flex-shrink: 0;
      gap: 2px;
    }
    .sess-rate { font-size: 14px; font-weight: 800; line-height: 1.1; }
    .delta-mini {
      padding: 1px 6px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
    }

    /* Cache Thermometer */
    .temp-wrap { width: 100%; }
    .temp-track {
      height: 6px;
      border-radius: 999px;
      background: var(--color-background-primary, #0b0d12);
      overflow: hidden;
    }
    .temp-fill { height: 100%; border-radius: 999px; transition: width 0.35s ease; }
    .temp-fill.is-warm { background: linear-gradient(90deg, #10b981, #38bdf8); }
    .temp-fill.is-warn { background: linear-gradient(90deg, #f59e0b, #fbbf24); }
    .temp-fill.is-cold { background: #ef4444; }
    .temp-fill.is-idle { background: #3f3f46; }

    /* KPI Strip */
    .kpi-strip {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 7px;
    }
    .kpi-strip.kpi-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    @media (max-width: 460px) {
      .kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    .kpi {
      padding: 8px 10px;
      border-radius: 9px;
      background: var(--color-background-primary, #0b0d12);
      border: 1px solid rgba(255, 255, 255, 0.06);
    }
    .kpi-v { font-size: 14px; font-weight: 700; letter-spacing: -0.01em; }
    .kpi-v.c-green { color: #34d399; }
    .kpi-k { font-size: 10.5px; color: var(--color-text-secondary, #8b949e); margin-top: 1px; }

    /* iOS-style Switch Grid */
    .sw-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 7px;
    }
    @media (max-width: 440px) {
      .sw-grid { grid-template-columns: 1fr; }
    }
    .sw-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 10px;
      border-radius: 9px;
      background: var(--color-background-primary, #0b0d12);
      border: 1px solid rgba(255, 255, 255, 0.07);
      color: var(--color-text-primary, #f4f4f5);
      text-align: left;
      cursor: pointer;
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .sw-row:hover:not(:disabled) { border-color: rgba(255, 255, 255, 0.18); }
    .sw-row.sw-on { border-color: rgba(16, 185, 129, 0.35); background: rgba(16, 185, 129, 0.05); }
    .sw-text { min-width: 0; }
    .sw-title { font-size: 11.5px; font-weight: 600; }
    .sw-sub { font-size: 10px; color: var(--color-text-secondary, #8b949e); margin-top: 1px; }
    .sw-track {
      position: relative;
      width: 32px;
      height: 18px;
      border-radius: 999px;
      background: #2e3440;
      flex-shrink: 0;
      transition: background 0.18s ease;
    }
    .sw-thumb {
      position: absolute;
      top: 2px;
      left: 2px;
      width: 14px;
      height: 14px;
      border-radius: 999px;
      background: #d4d4d8;
      transition: transform 0.18s ease, background 0.18s ease;
    }
    .sw-row.sw-on .sw-track { background: #10b981; }
    .sw-row.sw-on .sw-thumb { transform: translateX(14px); background: #ffffff; }

    /* Compact Segmented Config Bar */
    .cfg-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      padding-top: 2px;
    }
    .cfg-group { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
    .cfg-lbl { font-size: 10.5px; color: var(--color-text-secondary, #8b949e); margin-right: 2px; }
    .seg-btn {
      padding: 3px 8px;
      border-radius: 6px;
      border: 1px solid rgba(255, 255, 255, 0.1);
      background: var(--color-background-primary, #0b0d12);
      color: var(--color-text-secondary, #9ca3af);
      font-size: 10.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .seg-btn.seg-on {
      border-color: rgba(56, 189, 248, 0.55);
      background: rgba(56, 189, 248, 0.16);
      color: #7dd3fc;
    }

    /* Banners & Events */
    .banner-ok {
      padding: 7px 10px;
      border-radius: 8px;
      background: rgba(16, 185, 129, 0.12);
      border: 1px solid rgba(16, 185, 129, 0.35);
      color: #6ee7b7;
      font-size: 11px;
    }
    .banner-warn {
      padding: 7px 10px;
      border-radius: 8px;
      background: rgba(245, 158, 11, 0.1);
      border: 1px solid rgba(245, 158, 11, 0.3);
      color: #fcd34d;
      font-size: 11px;
      word-break: break-all;
    }
    .banner-danger {
      padding: 7px 10px;
      border-radius: 8px;
      background: rgba(239, 68, 68, 0.12);
      border: 1px solid rgba(239, 68, 68, 0.34);
      color: #fca5a5;
      font-size: 11px;
    }
    .banner-golden {
      padding: 7px 10px;
      border-radius: 8px;
      background: rgba(16, 185, 129, 0.08);
      border: 1px solid rgba(16, 185, 129, 0.26);
      color: #a7f3d0;
      font-size: 11px;
    }
    .diag-info {
      padding: 7px 10px;
      border-radius: 8px;
      background: rgba(56, 189, 248, 0.09);
      border: 1px solid rgba(56, 189, 248, 0.28);
      color: #bae6fd;
      font-size: 11px;
    }
    .diag-conv-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .slim-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 9px 11px;
      border-radius: 9px;
      background: var(--color-background-primary, #0b0d12);
      border: 1px solid rgba(255, 255, 255, 0.07);
      flex-wrap: wrap;
    }
    .slim-info { flex: 1; min-width: 200px; }
    .slim-title { font-size: 11.5px; font-weight: 700; color: var(--color-text-primary, #f4f4f5); }
    .slim-desc { font-size: 10.5px; color: var(--color-text-secondary, #9ca3af); margin-top: 2px; line-height: 1.4; }
    .slim-desc b { color: var(--color-text-primary, #e4e4e7); }
    .subtle-note { font-size: 11px; color: var(--color-text-secondary, #8b949e); }

    /* Footer */
    .foot-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .time-text { font-size: 11px; color: var(--color-text-tertiary, #71717a); white-space: nowrap; }
    .empty-card {
      padding: 20px;
      border-radius: 12px;
      border: 1px dashed rgba(255, 255, 255, 0.14);
      color: var(--color-text-secondary, #9ca3af);
      text-align: center;
    }

    /* Seven-Step Engineering Workflow Card */
    .wf-card {
      display: flex;
      flex-direction: column;
      gap: 8px;
      transition: border-color 0.16s ease;
    }
    .wf-card.wf-on {
      border-color: rgba(16, 185, 129, 0.42);
    }
    .wf-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .wf-title-wrap {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .wf-toggle {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 5px 10px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: var(--color-background-primary, #0b0d12);
      color: var(--color-text-secondary, #a1a1aa);
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .wf-toggle.is-on {
      background: rgba(16, 185, 129, 0.16);
      border-color: rgba(16, 185, 129, 0.52);
      color: #6ee7b7;
    }
    .wf-toggle:disabled { opacity: 0.55; cursor: wait; }
    .wf-track {
      width: 28px;
      height: 15px;
      border-radius: 999px;
      background: rgba(113, 113, 122, 0.45);
      position: relative;
      display: inline-block;
      transition: background 0.16s ease;
    }
    .wf-toggle.is-on .wf-track { background: #10b981; }
    .wf-thumb {
      width: 11px;
      height: 11px;
      border-radius: 999px;
      background: #ffffff;
      position: absolute;
      top: 2px;
      left: 2px;
      transition: transform 0.16s ease;
    }
    .wf-toggle.is-on .wf-thumb { transform: translateX(13px); }
    .wf-actions {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .wf-quick-btn {
      padding: 4px 8px;
      border-radius: 7px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: var(--color-background-primary, #0b0d12);
      color: var(--color-text-secondary, #a1a1aa);
      font-size: 10.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .wf-quick-btn.unlock {
      border-color: rgba(16, 185, 129, 0.48);
      background: rgba(16, 185, 129, 0.14);
      color: #6ee7b7;
    }
    .wf-quick-btn:disabled { opacity: 0.55; cursor: wait; }
    .wf-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .wf-row {
      display: flex;
      align-items: flex-start;
      gap: 7px;
      padding: 5px 7px;
      border-radius: 7px;
      font-size: 11px;
      line-height: 1.38;
      background: rgba(16, 185, 129, 0.06);
    }
    .wf-num {
      width: 18px;
      height: 18px;
      border-radius: 5px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      font-weight: 700;
      flex-shrink: 0;
      background: rgba(16, 185, 129, 0.18);
      color: #6ee7b7;
    }
    .wf-txt { color: var(--color-text-secondary, #cbd5e1); }
    .wf-txt b { color: var(--color-text-primary, #f4f4f5); }
    .wf-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 10.5px;
      color: var(--color-text-secondary, #9ca3af);
    }
    .wf-default-chk {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      cursor: pointer;
      user-select: none;
    }

    /* Auto-Iterate Compact Launch Bar & Per-Subagent Model View */
    .ai-bar {
      padding: 8px 10px;
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .ai-bar.ai-off {
      opacity: 0.78;
    }
    .ai-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .ai-title-wrap {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .ai-controls {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .ai-launch-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .ai-rounds {
      display: inline-flex;
      align-items: center;
      gap: 3px;
    }
    .ai-start-btn {
      padding: 4px 10px;
      border-radius: 7px;
      border: 1px solid var(--color-border-info, rgba(56, 189, 248, 0.52));
      background: var(--color-background-info, rgba(56, 189, 248, 0.16));
      color: var(--color-text-info, #38bdf8);
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
    }
    .ai-start-btn:hover:not(:disabled) {
      filter: brightness(1.08);
    }
    .ai-start-btn:disabled {
      opacity: 0.55;
      cursor: wait;
    }
    .ai-stop-btn {
      padding: 4px 8px;
      border-radius: 7px;
      border: 1px solid rgba(239, 68, 68, 0.5);
      background: rgba(239, 68, 68, 0.14);
      color: #fca5a5;
      font-size: 10.5px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
    }
    .ai-closed-note {
      font-size: 10.5px;
      color: var(--color-text-secondary, #9ca3af);
    }
    .ai-slot-list, .sub-model-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-top: 2px;
    }
    .ai-slot-row, .sub-model-row {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 4px 7px;
      border-radius: 7px;
      font-size: 10.5px;
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid rgba(255, 255, 255, 0.06);
    }
    .ai-slot-row.slot-run, .sub-model-row.is-running {
      border-color: rgba(16, 185, 129, 0.42);
      background: rgba(16, 185, 129, 0.09);
    }
    .ai-slot-badge {
      padding: 1px 5px;
      border-radius: 5px;
      font-size: 10px;
      font-weight: 700;
      background: rgba(56, 189, 248, 0.16);
      color: #7dd3fc;
      flex-shrink: 0;
    }
    .ai-slot-name, .sub-m-name {
      font-weight: 600;
      color: var(--color-text-primary, #f4f4f5);
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .ai-slot-state, .sub-m-meta {
      font-size: 10px;
      color: var(--color-text-tertiary, #71717a);
      white-space: nowrap;
      margin-left: auto;
    }
    .ai-slot-model, .sub-m-pill {
      padding: 1px 6px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 600;
      background: rgba(255, 255, 255, 0.07);
      color: var(--color-text-secondary, #cbd5e1);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .ai-slot-model.is-real, .sub-m-pill {
      background: rgba(16, 185, 129, 0.14);
      color: #6ee7b7;
      border: 1px solid rgba(16, 185, 129, 0.3);
    }
  </style>
</head>
<body>
  <div id="root"></div>
  <script>${jsCode}</script>
</body>
</html>
`;

fs.writeFileSync(path.join(distDir, 'app.html'), html, 'utf8');
console.log(`Built ${path.join(distDir, 'app.html')} (${Buffer.byteLength(html, 'utf8')} bytes)`);
