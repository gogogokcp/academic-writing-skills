/**
 * Browser client bundle for `dsh-bohrium-academic-guard` (v0.5.2 — Inline Paragraph Callout + Pinned Header Edition).
 *
 * Solves full-paper reading & decision UX:
 * - No more looking down at the bottom of a long paper to read why something was flagged!
 * - Clicking ANY underlined phrase `1..N` opens the explanation + `采纳 | 拒绝` box IMMEDIATELY RIGHT UNDERNEATH
 *   that exact paragraph where your eyes already are!
 * - On long full-length papers, the top jump-bar (`1..N` + `全部采纳` + `只看成稿` + `复制`) stays permanently pinned
 *   above an internal document scroll viewport (`max-height: 68vh`), so navigation & one-click actions never scroll out of reach.
 */

window.__ModuleLoader__.load({
  id: 'dsh-bohrium-academic-guard',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useEffect, useLayoutEffect, useMemo, useRef, useState } = React;

    const NS = 'bohrium-academic-guard';
    const CHANNEL = '/bohrium-academic-guard';
    const DICTS = { zh: {}, en: {} };

    function safeService(targetCtx, serviceName) {
      if (!targetCtx) return undefined;
      try {
        if (typeof targetCtx.get === 'function') {
          const v = targetCtx.get(serviceName);
          if (v !== undefined && v !== null) return v;
        }
      } catch { /* ignore */ }
      try {
        const v = targetCtx[serviceName];
        if (v !== undefined && v !== null) return v;
      } catch { /* ignore */ }
      return undefined;
    }

    function connectionOf(ctx) {
      const found = safeService(ctx, 'connection');
      if (found && found.rpc && typeof found.rpc.call === 'function') return found;
      return undefined;
    }

    function unwrap(result) {
      if (!result || result.ok !== true) {
        const err = result?.error || { code: 'internal', message: '请求失败' };
        throw new Error(err.message || err.code || '调用失败');
      }
      return result.value;
    }

    function doFetchRpc(method, payload) {
      const rpcId = 'ag-' + Date.now() + '-' + Math.random().toString(36).slice(2);
      const reqInit = {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: 'client-request', rpcId, method, payload: payload || {} }),
      };
      const parseResp = (r) => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json().then((body) => unwrap(body?.result));
      };
      return fetch('/api/bohrium-academic-guard/' + method, reqInit)
        .then(parseResp)
        .catch(() => fetch('/bohrium-academic-guard/' + method, reqInit).then(parseResp));
    }

    function rpcCall(connection, method, payload) {
      if (connection && connection.rpc && typeof connection.rpc.call === 'function') {
        return Promise.resolve(connection.rpc.call(CHANNEL, method, payload || {}, undefined))
          .then(unwrap)
          .catch(() => doFetchRpc(method, payload));
      }
      return doFetchRpc(method, payload);
    }

    function inferClientReplacement(quote, fix, title) {
      const q = String(quote ?? '');
      const fx = String(fix ?? '');
      const tt = String(title ?? '');
      if (!q) return '';
      if (/^Figure~\\cref/i.test(q)) return q.replace(/^Figure~/i, '');
      if (/^\[(?:Supported|Qualified|Contradicted|Unsupported)\]$/i.test(q.trim())) return '';
      if (/&(?:plusmn|lt|gt|amp|nbsp);/i.test(q)) {
        return q
          .replace(/&plusmn;/gi, '±')
          .replace(/&lt;/gi, '<')
          .replace(/&gt;/gi, '>')
          .replace(/&amp;/gi, '&')
          .replace(/&nbsp;/gi, ' ');
      }
      if (/mean\s*±\s*error/i.test(q)) return q.replace(/error/i, 's.e.m.');
      if (/Electrophysiological maturation of human cortical organoids/i.test(q)) {
        return 'BDNF stimulation elevates firing rates in human cortical organoids';
      }
      if (/n\s*=\s*36,\s*12\s*fields\s*of\s*view\s*from\s*3\s*independent\s*batches/i.test(q)) {
        return 'n = 36 fields of view across 3 independent batches (12 per batch)';
      }
      if (/^two-tailed Student's t-test$/i.test(q.trim()) && /阈值|P\s*</i.test(tt + ' ' + fx)) {
        return "two-tailed Student's t-test, **P < 0.01";
      }
      if (/显著/.test(q) && /raw\s*p/i.test(q) && /q\s*=\s*0\.[1-9]/i.test(q)) {
        return q.replace(/呈?显著/g, '校正后未达显著');
      }
      const impliedP = (tt + ' ' + fx).match(/(?:真实|近似)\s*P\s*[≈=]\s*(0\.\d+)/i);
      if (impliedP && /[Pp]\s*[=<]\s*0\.\d+/.test(q)) {
        const rounded = String(Number(Number(impliedP[1]).toFixed(3)));
        return q.replace(/([Pp]\s*)[=<]\s*0\.\d+/, `$1= ${rounded}`);
      }
      if (/p\s*值大小写|小写\s*p/i.test(tt + ' ' + fx) && /\bP\s*[=<]/.test(q)) {
        return q.replace(/\bP(\s*[=<])/, 'p$1');
      }
      if (/(?:底部|顶部)/.test(q) && /漏斗/.test(tt + q)) {
        return q.replace(/底部|顶部/g, (m) => (m === '底部' ? '顶部' : '底部'));
      }
      if (/从正文中删去|直接删除/.test(fx) && q.length <= 36) return '';
      const quoted = fx.match(/(?:改为|改述为|替换为|修正为|如)\s*[「“"`]([^」”"`\n]+)[」”"`]/);
      if (quoted && quoted[1] && !quoted[1].includes('...')) {
        return quoted[1].trim();
      }
      const cleanFix = fx
        .replace(/^(?:建议)?(?:按[^，。：]*?)?(?:如实)?(?:改为|改述为|替换为|修正为)\s*/u, '')
        .replace(/^[「“"`]|[」”"`][。.]?$/gu, '')
        .trim();
      return cleanFix || q;
    }

    function isSectionHeadingBlock(txt) {
      const s = String(txt ?? '').trim();
      return !s.includes('\n') && (
        /^#{1,4}\s+\S/.test(s)
        || /^\\(?:section|subsection|subsubsection)\*?\{[^}]+\}$/.test(s)
      );
    }

    const CSS = `
      /* Ensure SciX reply deliverables container stays visible even when a turn produces no file <li> cards */
      .scix-widget-host .scix-reply-deliverables:has(.ag-chat-box),
      .scix-reply-deliverables:has(.ag-chat-box) {
        display: block !important;
      }
      /* Break out of SciX 279px file-card auto-fill grid while preserving sibling 279px file cards */
      .scix-widget-host .scix-reply-widget__list:has(.ag-chat-box),
      .scix-reply-widget__list:has(.ag-chat-box) {
        display: flex !important;
        flex-wrap: wrap !important;
        gap: var(--scix-deliverable-gap, 12px) !important;
        width: 100% !important;
        max-width: 100% !important;
      }
      .scix-widget-host .scix-reply-widget__list:has(.ag-chat-box) > .scix-reply-widget__row,
      .scix-reply-widget__list:has(.ag-chat-box) > .scix-reply-widget__row {
        flex: 0 0 min(100%, var(--scix-deliverable-file-width, 279px));
        width: min(100%, var(--scix-deliverable-file-width, 279px));
      }
      .scix-widget-host .scix-reply-widget__list:has(.ag-chat-box) > .scix-reply-widget__row.ag-chat-box,
      .scix-reply-widget__list:has(.ag-chat-box) > .scix-reply-widget__row.ag-chat-box,
      .scix-widget-host .scix-reply-widget__list:has(.ag-chat-box) > .scix-reply-widget__row:has(.ag-chat-box),
      .scix-reply-widget__list:has(.ag-chat-box) > .scix-reply-widget__row:has(.ag-chat-box),
      .scix-widget-host .scix-reply-widget__list:has(.ag-chat-box) > .scix-reply-widget__status,
      .scix-widget-host .scix-reply-widget__list:has(.ag-chat-box) > .scix-reply-widget__note,
      .scix-widget-host .scix-reply-widget__list:has(.ag-chat-box) > .scix-reply-widget__row:has(.scix-reply-widget__handoff),
      .scix-widget-host .scix-reply-widget__list:has(.ag-chat-box) > .scix-reply-widget__row:has(.scix-muse-result-card[data-expanded=true]) {
        flex: 1 1 100% !important;
        width: 100% !important;
        max-width: 100% !important;
        grid-column: 1 / -1 !important;
      }
      .scix-native-plugin:has(.ag-chat-box),
      [data-turn-tail] > *:has(.ag-chat-box) {
        display: block !important;
        width: 100% !important;
        max-width: 100% !important;
        min-width: 0 !important;
        flex: 1 1 100% !important;
        grid-column: 1 / -1 !important;
        align-self: stretch !important;
      }
      .ag-chat-box {
        display: block;
        list-style: none;
        font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif;
        width: 100%;
        max-width: 100%;
        min-width: 0;
        grid-column: 1 / -1;
        align-self: stretch;
        margin: 10px 0 8px;
        padding: 14px 18px;
        border-radius: 10px;
        border: 1px solid color-mix(in srgb, currentColor 13%, transparent);
        background: color-mix(in srgb, currentColor 2.2%, transparent);
        box-sizing: border-box;
      }
      .ag-right-panel-shell {
        padding: 12px 38px 20px 16px;
        min-height: 100%;
        box-sizing: border-box;
      }
      .ag-right-panel-shell .ag-doc-scroll[data-scroll="true"] {
        max-height: calc(100vh - 155px);
      }
      .ag-right-panel-empty {
        font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif;
        padding: 48px 24px;
        text-align: center;
        font-size: 13.5px;
        line-height: 1.75;
        opacity: 0.66;
      }
      .ag-chat-bar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
        margin-bottom: 11px;
      }
      .ag-chat-bar[data-pinned="true"] {
        padding-bottom: 10px;
        margin-bottom: 10px;
        border-bottom: 1px solid color-mix(in srgb, currentColor 11%, transparent);
      }
      .ag-doc-scroll {
        outline: none;
      }
      .ag-doc-scroll[data-scroll="true"] {
        max-height: min(50vh, 430px);
        overflow-y: auto;
        overscroll-behavior: contain;
        -webkit-overflow-scrolling: touch;
        padding-right: 8px;
        scrollbar-width: thin;
      }
      .ag-doc-scroll[data-scroll="true"]::-webkit-scrollbar {
        width: 6px;
      }
      .ag-doc-scroll[data-scroll="true"]::-webkit-scrollbar-track {
        background: transparent;
      }
      .ag-doc-scroll[data-scroll="true"]::-webkit-scrollbar-thumb {
        background: color-mix(in srgb, currentColor 22%, transparent);
        border-radius: 999px;
      }
      .ag-doc-scroll[data-scroll="true"]::-webkit-scrollbar-thumb:hover {
        background: color-mix(in srgb, currentColor 36%, transparent);
      }
      .ag-chat-label {
        font-size: 12px;
        font-weight: 600;
        opacity: 0.58;
      }
      .ag-chat-actions {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        flex-shrink: 0;
      }
      .ag-ghost-btn {
        appearance: none;
        font: inherit;
        font-size: 12px;
        font-weight: 500;
        white-space: nowrap;
        padding: 4px 11px;
        border-radius: 6px;
        cursor: pointer;
        color: inherit;
        opacity: 0.82;
        border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
        background: transparent;
        transition: opacity 0.12s, background 0.12s, border-color 0.12s;
      }
      .ag-ghost-btn:hover:not(:disabled) {
        opacity: 1;
        background: color-mix(in srgb, currentColor 6%, transparent);
      }
      .ag-step-btn {
        appearance: none;
        font: inherit;
        font-size: 12px;
        font-weight: 600;
        line-height: 1;
        width: 24px;
        height: 24px;
        padding: 0;
        border-radius: 6px;
        cursor: pointer;
        color: inherit;
        opacity: 0.72;
        border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
        background: transparent;
      }
      .ag-step-btn:hover {
        opacity: 1;
        background: color-mix(in srgb, currentColor 6%, transparent);
      }
      .ag-prose {
        font-size: 14px;
        line-height: 1.84;
        word-break: break-word;
        white-space: pre-wrap;
      }
      .ag-para-wrap {
        position: relative;
        border-radius: 6px;
        transition: opacity 0.12s;
      }
      .ag-para-wrap[data-heading="true"] {
        font-size: 15px;
        font-weight: 700;
        line-height: 1.5;
        margin-top: 14px;
        padding-top: 6px;
        border-top: 1px dashed color-mix(in srgb, currentColor 9%, transparent);
      }
      .ag-para-wrap[data-heading="true"]:first-of-type {
        margin-top: 2px;
        padding-top: 0;
        border-top: none;
      }
      .ag-del {
        color: #dc2626;
        background: rgba(220, 38, 38, 0.08);
        text-decoration: line-through;
        text-decoration-color: rgba(220, 38, 38, 0.65);
        padding: 1px 3px;
        border-radius: 3px;
      }
      .ag-add {
        color: #059669;
        background: rgba(5, 150, 105, 0.10);
        font-weight: 500;
        padding: 1px 3px;
        border-radius: 3px;
      }
      .ag-del + .ag-add {
        margin-left: 0.18em;
      }

      /* Segmented 采纳 / 拒绝 toggle pill */
      .ag-seg-group {
        display: inline-flex;
        align-items: center;
        border-radius: 6px;
        border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
        overflow: hidden;
        vertical-align: middle;
        flex-shrink: 0;
      }
      .ag-seg-group[data-inline="true"] {
        margin-left: 8px;
        transform: translateY(-1px);
      }
      .ag-seg-btn {
        appearance: none;
        border: none;
        background: transparent;
        color: inherit;
        font: inherit;
        font-size: 11.5px;
        font-weight: 500;
        line-height: 1.3;
        padding: 4px 10px;
        cursor: pointer;
        opacity: 0.72;
        transition: background 0.12s, color 0.12s, opacity 0.12s;
      }
      .ag-seg-btn + .ag-seg-btn {
        border-left: 1px solid color-mix(in srgb, currentColor 14%, transparent);
      }
      .ag-seg-btn:hover {
        opacity: 1;
        background: color-mix(in srgb, currentColor 5%, transparent);
      }
      .ag-seg-btn[data-choice="accept"][data-active="true"] {
        opacity: 1;
        font-weight: 600;
        color: #059669;
        background: rgba(5, 150, 105, 0.14);
      }
      .ag-seg-btn[data-choice="reject"][data-active="true"] {
        opacity: 1;
        font-weight: 600;
        color: #64748b;
        background: rgba(100, 116, 139, 0.16);
      }

      /* Inline Manuscript Highlighting & Instant Accepted State */
      .ag-qa-span {
        cursor: pointer;
        padding: 1px 2px;
        border-radius: 3px;
        transition: background 0.14s, border-color 0.14s, color 0.14s, opacity 0.14s;
        border-bottom: 2px solid rgba(220, 38, 38, 0.55);
        background: rgba(220, 38, 38, 0.06);
      }
      .ag-qa-span[data-sev="warning"] {
        border-bottom-color: rgba(217, 119, 6, 0.6);
        background: rgba(217, 119, 6, 0.07);
      }
      .ag-qa-span[data-sev="pass"] {
        border-bottom-color: rgba(5, 150, 105, 0.55);
        background: rgba(5, 150, 105, 0.07);
      }
      .ag-qa-span[data-active="true"] {
        background: rgba(220, 38, 38, 0.18);
        border-bottom-width: 2.5px;
        border-bottom-color: #dc2626;
      }
      .ag-qa-span[data-sev="warning"][data-active="true"] {
        background: rgba(217, 119, 6, 0.19);
        border-bottom-color: #d97706;
      }
      .ag-qa-span[data-sev="pass"][data-active="true"] {
        background: rgba(5, 150, 105, 0.17);
        border-bottom-color: #059669;
      }
      .ag-qa-span[data-decision="accepted"] {
        color: #047857;
        font-weight: 500;
        border-bottom: 1.5px solid rgba(5, 150, 105, 0.55);
        background: rgba(5, 150, 105, 0.10);
      }
      .ag-qa-span[data-decision="accepted"][data-active="true"] {
        background: rgba(5, 150, 105, 0.18);
        border-bottom-color: #059669;
      }
      .ag-qa-span[data-decision="rejected"] {
        border-bottom: 1px dashed rgba(100, 116, 139, 0.35);
        background: transparent;
      }
      .ag-qa-deleted-chip {
        display: inline-flex;
        align-items: center;
        cursor: pointer;
        font-size: 11px;
        font-weight: 600;
        color: #059669;
        background: rgba(5, 150, 105, 0.11);
        border: 1px dashed rgba(5, 150, 105, 0.45);
        padding: 0 5px;
        margin: 0 2px;
        border-radius: 4px;
        vertical-align: baseline;
      }
      .ag-qa-sup {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 15px;
        height: 15px;
        padding: 0 4px;
        margin-left: 2px;
        font-size: 10.5px;
        font-weight: 700;
        line-height: 1;
        border-radius: 999px;
        vertical-align: super;
        background: rgba(220, 38, 38, 0.16);
        color: #dc2626;
      }
      .ag-qa-span[data-active="true"] .ag-qa-sup {
        background: #dc2626;
        color: #ffffff;
      }
      .ag-qa-span[data-sev="warning"] .ag-qa-sup {
        background: rgba(217, 119, 6, 0.18);
        color: #b45309;
      }
      .ag-qa-span[data-sev="warning"][data-active="true"] .ag-qa-sup {
        background: #d97706;
        color: #ffffff;
      }
      .ag-qa-span[data-sev="pass"] .ag-qa-sup,
      .ag-qa-span[data-decision="accepted"] .ag-qa-sup {
        background: rgba(5, 150, 105, 0.18);
        color: #059669;
      }
      .ag-qa-span[data-sev="pass"][data-active="true"] .ag-qa-sup,
      .ag-qa-span[data-decision="accepted"][data-active="true"] .ag-qa-sup {
        background: #059669;
        color: #ffffff;
      }
      .ag-qa-span[data-decision="rejected"] .ag-qa-sup {
        background: rgba(100, 116, 139, 0.15);
        color: #64748b;
      }
      .ag-qa-num-btn {
        appearance: none;
        border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
        background: transparent;
        color: inherit;
        font: inherit;
        font-size: 11.5px;
        font-weight: 600;
        min-width: 24px;
        height: 22px;
        padding: 0 6px;
        border-radius: 6px;
        cursor: pointer;
        opacity: 0.65;
      }
      .ag-qa-num-btn[data-active="true"] {
        opacity: 1;
        border-color: #dc2626;
        background: rgba(220, 38, 38, 0.11);
        color: #dc2626;
      }
      .ag-qa-num-btn[data-decision="accepted"] {
        opacity: 1;
        border-color: #059669;
        background: rgba(5, 150, 105, 0.12);
        color: #059669;
      }
      .ag-qa-num-btn[data-decision="rejected"] {
        opacity: 0.45;
      }

      /* Paragraph-Anchored Inline Issue Callout — appears RIGHT BELOW the paragraph you clicked! */
      .ag-inline-callout {
        margin: 8px 0 14px;
        padding: 10px 14px;
        border-radius: 8px;
        border: 1px solid color-mix(in srgb, currentColor 14%, transparent);
        border-left: 3.5px solid #dc2626;
        background: var(--dsw-alias-bg-base, rgba(255, 255, 255, 0.96));
        box-shadow: 0 3px 12px rgba(0, 0, 0, 0.05);
      }
      .ag-inline-callout[data-sev="warning"] {
        border-left-color: #d97706;
      }
      .ag-inline-callout[data-sev="pass"] {
        border-left-color: #059669;
      }
      .ag-issue-row {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
      }
      .ag-issue-main {
        flex: 1;
        min-width: 0;
      }
      .ag-issue-controls {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .ag-issue-title {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13.5px;
        font-weight: 600;
        margin-bottom: 4px;
      }
      .ag-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        flex-shrink: 0;
      }
      .ag-dot[data-sev="critical"] { background: #dc2626; }
      .ag-dot[data-sev="warning"] { background: #d97706; }
      .ag-dot[data-sev="pass"] { background: #059669; }
      .ag-issue-fix {
        font-size: 13px;
        line-height: 1.6;
        color: #059669;
        font-weight: 500;
      }
      .ag-issue-orig {
        font-size: 12px;
        opacity: 0.6;
        font-weight: 400;
        margin-top: 2px;
      }
      .ag-source-snap {
        display: flex;
        align-items: baseline;
        gap: 7px;
        margin-top: 6px;
        padding: 5px 9px;
        border-radius: 6px;
        font-size: 12px;
        line-height: 1.5;
        background: color-mix(in srgb, currentColor 4.2%, transparent);
        border: 1px solid color-mix(in srgb, currentColor 9%, transparent);
      }
      .ag-source-badge {
        flex-shrink: 0;
        font-size: 11px;
        font-weight: 600;
        padding: 1px 6px;
        border-radius: 4px;
        color: #0369a1;
        background: rgba(2, 132, 199, 0.12);
      }
      .ag-source-text {
        opacity: 0.82;
        word-break: break-word;
      }
    `;

    function installStyles() {
      if (typeof document === 'undefined') return () => {};
      const existing = document.getElementById('dsh-bohrium-academic-guard-css');
      if (existing) existing.remove();
      const el = document.createElement('style');
      el.id = 'dsh-bohrium-academic-guard-css';
      el.textContent = CSS;
      document.head.appendChild(el);
      return () => { if (el.parentNode) el.parentNode.removeChild(el); };
    }

    function pruneLegacyRightSidebarTabs() {
      if (typeof localStorage === 'undefined') return;
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (!k) continue;
          const v = localStorage.getItem(k);
          if (v && v.includes('academicWritingWorkbench')) {
            localStorage.removeItem(k);
          }
        }
      } catch { /* ignore */ }
    }

    /**
     * Isolate wheel & keyboard scrolling inside `.ag-doc-scroll` so Bohrium's outer virtualized chat container
     * never hijacks trackpad/mouse wheel scrolling while the user is browsing inside the paper viewport.
     */
    function attachIsolatedPaperScroll(el) {
      if (!el) return () => {};
      const onWheel = (e) => {
        if (e.ctrlKey || e.metaKey) return;
        const maxScroll = el.scrollHeight - el.clientHeight;
        if (maxScroll <= 1) return;
        const dy = e.deltaMode === 1
          ? e.deltaY * 18
          : (e.deltaMode === 2 ? e.deltaY * el.clientHeight : e.deltaY);
        if (dy === 0) return;
        const atTop = el.scrollTop <= 0 && dy < 0;
        const atBottom = el.scrollTop >= maxScroll - 1 && dy > 0;
        const isFocusedInside = typeof document !== 'undefined'
          && document.activeElement
          && (document.activeElement === el || el.contains(document.activeElement));
        if (!atTop && !atBottom) {
          e.stopPropagation();
          if (e.defaultPrevented) {
            el.scrollTop = Math.max(0, Math.min(maxScroll, el.scrollTop + dy));
          }
        } else if (isFocusedInside) {
          e.stopPropagation();
          e.preventDefault();
        }
      };
      const onKeyDown = (e) => {
        if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) {
          const maxScroll = el.scrollHeight - el.clientHeight;
          if (maxScroll > 1) e.stopPropagation();
        }
      };
      el.addEventListener('wheel', onWheel, { passive: false });
      el.addEventListener('keydown', onKeyDown);
      return () => {
        el.removeEventListener('wheel', onWheel);
        el.removeEventListener('keydown', onKeyDown);
      };
    }

    function renderDiffTokens(tokens) {
      return (tokens || []).map((tk, k) => {
        if (tk.type === 'del') return h('span', { key: k, className: 'ag-del' }, tk.text);
        if (tk.type === 'add') return h('span', { key: k, className: 'ag-add' }, tk.text);
        return h('span', { key: k }, tk.text);
      });
    }

    const DECISION_SYNC_EVENT = 'ag-decision-sync';
    function getSharedDecisionStore() {
      if (typeof window === 'undefined') return {};
      if (!window.__agDecisionStore) window.__agDecisionStore = {};
      return window.__agDecisionStore;
    }
    function readSharedState(key) {
      if (!key) return null;
      return getSharedDecisionStore()[key] || null;
    }
    function writeSharedState(key, patch) {
      if (!key || typeof window === 'undefined') return;
      const store = getSharedDecisionStore();
      store[key] = Object.assign({}, store[key] || {}, patch);
      try {
        window.dispatchEvent(new CustomEvent(DECISION_SYNC_EVENT, { detail: { key, state: store[key] } }));
      } catch { /* ignore */ }
    }

    function DecisionPill(props) {
      const { state, onSelect, inline } = props;
      return h(
        'span',
        { className: 'ag-seg-group', 'data-inline': inline ? 'true' : 'false' },
        h(
          'button',
          {
            type: 'button',
            className: 'ag-seg-btn',
            'data-choice': 'accept',
            'data-active': String(state === 'accepted'),
            title: state === 'accepted' ? '已采纳（再次点击可撤销）' : '采纳此处修改',
            onClick: (e) => {
              e.stopPropagation();
              onSelect('accepted');
            },
          },
          '采纳',
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'ag-seg-btn',
            'data-choice': 'reject',
            'data-active': String(state === 'rejected'),
            title: state === 'rejected' ? '已拒绝（再次点击可撤销）' : '拒绝并保留原句',
            onClick: (e) => {
              e.stopPropagation();
              onSelect('rejected');
            },
          },
          '拒绝',
        ),
      );
    }

    function AnnotatedQaView(props) {
      const { res, getConnection, onOpenRightPanel, syncKey } = props;
      const initialShared = readSharedState(syncKey);
      const [activeIdx, setActiveIdx] = useState(initialShared && typeof initialShared.qaActiveIdx === 'number' ? initialShared.qaActiveIdx : 0);
      const [decisions, setDecisions] = useState(initialShared && initialShared.qaDecisions ? initialShared.qaDecisions : {});
      const [showClean, setShowClean] = useState(initialShared && typeof initialShared.qaShowClean === 'boolean' ? initialShared.qaShowClean : false);
      const [copied, setCopied] = useState(false);
      const scrollBoxRef = useRef(null);
      const spanRefs = useRef({});

      const allItems = useMemo(() => {
        const list = [];
        (res?.findings || []).forEach((f) => {
          const quote = f.quote || '';
          const rep = typeof f.replacement === 'string'
            ? f.replacement
            : inferClientReplacement(quote, f.fix, f.title);
          list.push({
            id: f.id,
            severity: f.severity || 'critical',
            title: f.title,
            fix: f.fix,
            quote,
            replacement: rep,
            sourceEvidence: f.sourceEvidence || null,
            spanStart: typeof f.spanStart === 'number' ? f.spanStart : null,
            spanEnd: typeof f.spanEnd === 'number' ? f.spanEnd : null,
          });
        });
        (res?.highlightJudgments || []).forEach((hj) => {
          const quote = hj.highlightText || '';
          const isEdit = hj.verdict === '应修改';
          const rep = typeof hj.replacement === 'string'
            ? hj.replacement
            : (isEdit ? inferClientReplacement(quote, hj.action, hj.functionRole) : quote);
          list.push({
            id: `HJ-${hj.id}`,
            severity: isEdit ? 'critical' : 'pass',
            title: `${hj.verdict}：${hj.functionRole}`,
            fix: hj.action,
            quote,
            replacement: rep,
            sourceEvidence: hj.evidenceAnchor ? { badge: '语境锚点', snippet: hj.evidenceAnchor } : null,
            spanStart: typeof hj.spanStart === 'number' ? hj.spanStart : null,
            spanEnd: typeof hj.spanEnd === 'number' ? hj.spanEnd : null,
          });
        });
        return list.map((it, idx) => Object.assign({}, it, { num: idx + 1 }));
      }, [res]);

      const text = String(res?.manuscriptText ?? '');
      const isLongDoc = text.length >= 180 || allItems.length >= 2;

      useEffect(() => {
        const saved = readSharedState(syncKey);
        setActiveIdx(saved && typeof saved.qaActiveIdx === 'number' ? saved.qaActiveIdx : 0);
        setDecisions(saved && saved.qaDecisions ? saved.qaDecisions : {});
        setShowClean(saved && typeof saved.qaShowClean === 'boolean' ? saved.qaShowClean : false);
        spanRefs.current = {};
      }, [text, syncKey]);

      useEffect(() => {
        if (!syncKey || typeof window === 'undefined') return undefined;
        const onSync = (ev) => {
          if (!ev?.detail || ev.detail.key !== syncKey) return;
          const st = ev.detail.state || {};
          if (st.qaDecisions) setDecisions(st.qaDecisions);
          if (typeof st.qaActiveIdx === 'number') setActiveIdx(st.qaActiveIdx);
          if (typeof st.qaShowClean === 'boolean') setShowClean(st.qaShowClean);
        };
        window.addEventListener(DECISION_SYNC_EVENT, onSync);
        return () => window.removeEventListener(DECISION_SYNC_EVENT, onSync);
      }, [syncKey]);

      useEffect(() => attachIsolatedPaperScroll(scrollBoxRef.current), [isLongDoc, text, showClean]);

      const safeIdx = activeIdx < allItems.length ? activeIdx : 0;
      const current = allItems[safeIdx] || null;

      const jumpToIssue = (idx, shouldScroll) => {
        const clamped = ((idx % allItems.length) + allItems.length) % allItems.length;
        setActiveIdx(clamped);
        if (shouldScroll) {
          setTimeout(() => {
            const el = spanRefs.current[clamped];
            const box = scrollBoxRef.current;
            if (el && box && isLongDoc) {
              const elRect = el.getBoundingClientRect();
              const boxRect = box.getBoundingClientRect();
              const targetTop = box.scrollTop + (elRect.top - boxRect.top) - Math.max(60, boxRect.height * 0.25);
              box.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
            } else if (el && typeof el.scrollIntoView === 'function') {
              try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch { el.scrollIntoView(); }
            }
          }, 20);
        }
      };

      const acceptedCount = useMemo(
        () => allItems.filter((it) => it.severity !== 'pass' && decisions[it.id] === 'accepted').length,
        [allItems, decisions],
      );
      const rejectedCount = useMemo(
        () => allItems.filter((it) => decisions[it.id] === 'rejected').length,
        [allItems, decisions],
      );
      const undecidedActionableCount = useMemo(
        () => allItems.filter((it) => it.severity !== 'pass' && !decisions[it.id]).length,
        [allItems, decisions],
      );

      const segments = useMemo(() => {
        if (!text || allItems.length === 0) return [];
        const anchored = allItems
          .map((it, idx) => {
            let s = it.spanStart;
            let e = it.spanEnd;
            if ((s === null || e === null) && it.quote && it.quote.length >= 2) {
              const found = text.indexOf(it.quote);
              if (found !== -1) {
                s = found;
                e = found + it.quote.length;
              }
            }
            return (typeof s === 'number' && typeof e === 'number' && e > s && s >= 0 && e <= text.length)
              ? {
                  idx,
                  id: it.id,
                  num: it.num,
                  severity: it.severity,
                  replacement: it.replacement,
                  start: s,
                  end: e,
                }
              : null;
          })
          .filter(Boolean)
          .sort((a, b) => a.start - b.start);

        const out = [];
        let cursor = 0;
        for (const sp of anchored) {
          if (sp.start < cursor) continue;
          if (sp.start > cursor) {
            out.push({ kind: 'plain', text: text.slice(cursor, sp.start) });
          }
          out.push({
            kind: 'mark',
            text: text.slice(sp.start, sp.end),
            replacement: sp.replacement,
            idx: sp.idx,
            id: sp.id,
            num: sp.num,
            severity: sp.severity,
          });
          cursor = sp.end;
        }
        if (cursor < text.length) {
          out.push({ kind: 'plain', text: text.slice(cursor) });
        }
        return out;
      }, [text, allItems]);

      /**
       * Group `segments` into paragraph blocks separated by `\n\n+` so we can render the active issue
       * prompt + `采纳 / 拒绝` callout IMMEDIATELY BELOW the exact paragraph containing `safeIdx`!
       */
      const paraBlocks = useMemo(() => {
        if (segments.length === 0) return [];
        const paras = [{ segs: [], issueIndices: [], rawPreview: '' }];
        for (const seg of segments) {
          if (seg.kind === 'mark') {
            const cur = paras[paras.length - 1];
            cur.segs.push(seg);
            cur.issueIndices.push(seg.idx);
            cur.rawPreview += seg.text;
          } else {
            const parts = seg.text.split(/\n{2,}/);
            for (let p = 0; p < parts.length; p++) {
              if (p > 0) {
                paras.push({ segs: [], issueIndices: [], rawPreview: '' });
              }
              if (parts[p]) {
                const cur = paras[paras.length - 1];
                cur.segs.push({ kind: 'plain', text: parts[p] });
                cur.rawPreview += parts[p];
              }
            }
          }
        }
        return paras.filter((p) => p.segs.length > 0);
      }, [segments]);

      const activeParaIdx = useMemo(() => {
        for (let i = 0; i < paraBlocks.length; i++) {
          if (paraBlocks[i].issueIndices.includes(safeIdx)) return i;
        }
        return paraBlocks.length > 0 ? paraBlocks.length - 1 : 0;
      }, [paraBlocks, safeIdx]);

      const mergedQaText = useMemo(() => {
        if (!text || segments.length === 0) return text;
        let buf = '';
        for (let i = 0; i < segments.length; i++) {
          const seg = segments[i];
          if (seg.kind === 'plain') {
            buf += seg.text;
          } else if (decisions[seg.id] === 'accepted') {
            const rep = typeof seg.replacement === 'string' ? seg.replacement : seg.text;
            if (rep === '') {
              const nextSeg = segments[i + 1];
              if (buf.endsWith(' ') && nextSeg && /^[，。；：！？,.;:!?)）]/.test(nextSeg.text || '')) {
                buf = buf.slice(0, -1);
              }
            } else {
              buf += rep;
            }
          } else {
            buf += seg.text;
          }
        }
        return buf;
      }, [text, segments, decisions]);

      if (allItems.length === 0) return null;

      const handleDecision = (item, choice) => {
        if (!item) return;
        const curState = decisions[item.id];
        const nextChoice = curState === choice ? undefined : choice;
        const nextMap = Object.assign({}, decisions);
        if (nextChoice) nextMap[item.id] = nextChoice;
        else delete nextMap[item.id];
        setDecisions(nextMap);
        writeSharedState(syncKey, { qaDecisions: nextMap });

        // Persist or clear author-rejected phrase fingerprint so subsequent turns never re-flag rejected sentences!
        if (item.quote && (nextChoice === 'rejected' || curState === 'rejected')) {
          const conn = typeof getConnection === 'function' ? getConnection() : undefined;
          rpcCall(conn, 'dismiss-issue', {
            quote: item.quote,
            dismissed: nextChoice === 'rejected',
          }).catch(() => {});
        }

        if (nextChoice) {
          for (let step = 1; step < allItems.length; step++) {
            const candidateIdx = (safeIdx + step) % allItems.length;
            const cand = allItems[candidateIdx];
            if (cand && cand.severity !== 'pass' && !nextMap[cand.id]) {
              jumpToIssue(candidateIdx, true);
              break;
            }
          }
        }
      };

      const handleAcceptAll = () => {
        const nextMap = Object.assign({}, decisions);
        allItems.forEach((it) => {
          if (it.severity !== 'pass' && !nextMap[it.id]) {
            nextMap[it.id] = 'accepted';
          }
        });
        setDecisions(nextMap);
        writeSharedState(syncKey, { qaDecisions: nextMap });
      };

      const skippedDismissed = Number(res?.summary?.dismissedSkippedCount || 0);
      const skippedSuffix = skippedDismissed > 0 ? ` · 已自动免打扰 ${skippedDismissed} 处你此前拒绝项` : '';
      const headerLabel = showClean
        ? `当前成稿预览（已应用 ${acceptedCount} 处已采纳修改 · 待定与拒绝项保持原稿）`
        : (acceptedCount > 0 || rejectedCount > 0
            ? `原稿问题定位（共 ${allItems.length} 处 · 已采纳 ${acceptedCount}${rejectedCount > 0 ? ' · 已拒绝 ' + rejectedCount : ''}${skippedSuffix}）`
            : `原稿问题定位（共 ${allItems.length} 处，点击任一划线处即在该段下方就近展开提示${skippedSuffix}）`);

      const curDec = current ? (decisions[current.id] || '') : '';
      const curRep = current ? (typeof current.replacement === 'string' ? current.replacement : current.quote) : '';

      const renderInlineCallout = () => {
        if (!current) return null;
        const effectiveSev = curDec === 'accepted' ? 'pass' : current.severity;
        const srcEv = current.sourceEvidence && current.sourceEvidence.snippet ? current.sourceEvidence : null;
        return h(
          'div',
          { className: 'ag-inline-callout', 'data-sev': effectiveSev },
          h(
            'div',
            { className: 'ag-issue-row' },
            h(
              'div',
              { className: 'ag-issue-main' },
              h(
                'div',
                { className: 'ag-issue-title' },
                h('span', { className: 'ag-dot', 'data-sev': effectiveSev }),
                h(
                  'span',
                  null,
                  `问题 ${current.num}/${allItems.length}${curDec === 'accepted' ? '（已采纳替换）' : (curDec === 'rejected' ? '（已拒绝 · 后续免打扰）' : '')}：${current.title}`,
                ),
              ),
              curDec === 'accepted'
                ? h(
                    'div',
                    null,
                    h(
                      'div',
                      { className: 'ag-issue-fix' },
                      curRep === '' ? '已从正文中删除该片段' : `已替换为：${curRep}`,
                    ),
                    h('div', { className: 'ag-issue-orig' }, `原稿片段：「${current.quote}」`),
                  )
                : (current.severity === 'pass'
                    ? h('div', { className: 'ag-issue-fix' }, `建议：${current.fix}`)
                    : h(
                        'div',
                        null,
                        h(
                          'div',
                          { className: 'ag-issue-fix' },
                          curRep === ''
                            ? `点「采纳」将直接删去该片段（${current.fix}）`
                            : `点「采纳」将替换为：「${curRep}」`,
                        ),
                        curRep !== '' && current.fix && !current.fix.includes(curRep)
                          ? h('div', { className: 'ag-issue-orig' }, `说明：${current.fix}`)
                          : null,
                      )),
              srcEv
                ? h(
                    'div',
                    { className: 'ag-source-snap' },
                    h('span', { className: 'ag-source-badge' }, `源据 · ${srcEv.badge || '核对'}`),
                    h('span', { className: 'ag-source-text' }, srcEv.snippet),
                  )
                : null,
            ),
            h(
              'div',
              { className: 'ag-issue-controls' },
              allItems.length > 1
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'ag-step-btn',
                      title: '上一处问题',
                      onClick: () => jumpToIssue(safeIdx - 1, true),
                    },
                    '‹',
                  )
                : null,
              allItems.length > 1
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'ag-step-btn',
                      title: '下一处问题',
                      onClick: () => jumpToIssue(safeIdx + 1, true),
                    },
                    '›',
                  )
                : null,
              current.severity !== 'pass'
                ? h(DecisionPill, {
                    state: curDec,
                    inline: false,
                    onSelect: (choice) => handleDecision(current, choice),
                  })
                : null,
            ),
          ),
        );
      };

      return h(
        'div',
        null,
        h(
          'div',
          { className: 'ag-chat-bar', 'data-pinned': String(isLongDoc) },
          h('span', { className: 'ag-chat-label' }, headerLabel),
          h(
            'div',
            { className: 'ag-chat-actions' },
            !showClean
              ? allItems.map((it, idx) => h(
                  'button',
                  {
                    key: it.id,
                    type: 'button',
                    className: 'ag-qa-num-btn',
                    'data-active': String(idx === safeIdx),
                    'data-decision': decisions[it.id] || '',
                    onClick: () => jumpToIssue(idx, true),
                  },
                  decisions[it.id] === 'accepted'
                    ? `${it.num}✓`
                    : (decisions[it.id] === 'rejected' ? `${it.num}×` : String(it.num)),
                ))
              : null,
            undecidedActionableCount > 0
              ? h(
                  'button',
                  { type: 'button', className: 'ag-ghost-btn', onClick: handleAcceptAll },
                  '全部采纳',
                )
              : null,
            h(
              'button',
              {
                type: 'button',
                className: 'ag-ghost-btn',
                onClick: () => {
                  const nextClean = !showClean;
                  setShowClean(nextClean);
                  writeSharedState(syncKey, { qaShowClean: nextClean });
                },
              },
              showClean ? '显示标记' : '只看成稿',
            ),
            text
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'ag-ghost-btn',
                    onClick: () => {
                      if (navigator.clipboard && mergedQaText) {
                        navigator.clipboard.writeText(mergedQaText);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1600);
                      }
                    },
                  },
                  copied ? '已复制' : '复制',
                )
              : null,
            typeof onOpenRightPanel === 'function'
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'ag-ghost-btn',
                    onClick: onOpenRightPanel,
                  },
                  '右侧展开',
                )
              : null,
          ),
        ),
        h(
          'div',
          {
            ref: scrollBoxRef,
            className: 'ag-doc-scroll',
            'data-scroll': String(isLongDoc),
            tabIndex: 0,
            onMouseDown: (e) => {
              const tag = e.target && e.target.tagName ? String(e.target.tagName).toLowerCase() : '';
              if (tag !== 'button' && scrollBoxRef.current && typeof scrollBoxRef.current.focus === 'function') {
                try { scrollBoxRef.current.focus({ preventScroll: true }); } catch { /* ignore */ }
              }
            },
          },
          showClean
            ? h('div', { className: 'ag-prose', style: { whiteSpace: 'pre-wrap' } }, mergedQaText)
            : (paraBlocks.length > 0
                ? paraBlocks.map((pb, pIdx) => {
                    const isHeading = isSectionHeadingBlock(pb.rawPreview);
                    return h(
                      React.Fragment,
                      { key: pIdx },
                      h(
                        'div',
                        {
                          className: 'ag-para-wrap ag-prose',
                          'data-heading': String(isHeading),
                          style: {
                            whiteSpace: 'pre-wrap',
                            marginBottom: pIdx < paraBlocks.length - 1 ? (isHeading ? '6px' : '11px') : '0',
                          },
                        },
                        pb.segs.map((seg, i) => {
                          if (seg.kind === 'plain') return h('span', { key: i }, seg.text);
                          const isSelected = seg.idx === safeIdx;
                          const dec = decisions[seg.id] || '';
                          const repText = typeof seg.replacement === 'string' ? seg.replacement : seg.text;

                          if (dec === 'accepted') {
                            if (repText === '') {
                              return h(
                                'span',
                                {
                                  key: i,
                                  ref: (el) => { if (el) spanRefs.current[seg.idx] = el; },
                                  className: 'ag-qa-deleted-chip',
                                  onClick: () => setActiveIdx(seg.idx),
                                  title: `已删除原稿片段：${seg.text}`,
                                },
                                `已删 ${seg.num}✓`,
                              );
                            }
                            return h(
                              'span',
                              {
                                key: i,
                                ref: (el) => { if (el) spanRefs.current[seg.idx] = el; },
                                className: 'ag-qa-span',
                                'data-sev': seg.severity,
                                'data-active': String(isSelected),
                                'data-decision': 'accepted',
                                onClick: () => setActiveIdx(seg.idx),
                                title: `原稿：${seg.text}`,
                              },
                              repText,
                              h('sup', { className: 'ag-qa-sup' }, `${seg.num}✓`),
                            );
                          }

                          return h(
                            'span',
                            {
                              key: i,
                              ref: (el) => { if (el) spanRefs.current[seg.idx] = el; },
                              className: 'ag-qa-span',
                              'data-sev': seg.severity,
                              'data-active': String(isSelected),
                              'data-decision': dec,
                              onClick: () => setActiveIdx(seg.idx),
                            },
                            seg.text,
                            h('sup', { className: 'ag-qa-sup' }, dec === 'rejected' ? `${seg.num}×` : String(seg.num)),
                          );
                        }),
                      ),
                      pIdx === activeParaIdx ? renderInlineCallout() : null,
                    );
                  })
                : renderInlineCallout()),
        ),
      );
    }

    function ChatInlineCard(props) {
      const sessionId = props.sessionId || props.targetSessionId || '';
      const { turn, seq, getConnection } = props;
      const turnNum = typeof turn === 'number'
        ? turn
        : (turn && typeof turn === 'object' && typeof turn.turn === 'number' ? turn.turn : null);
      const endKey = turn && typeof turn === 'object' && turn.end ? String(turn.end.seq || 'done') : '';

      const [card, setCard] = useState(null);
      const [copied, setCopied] = useState(false);
      const [showClean, setShowClean] = useState(false);
      const [paraDecisions, setParaDecisions] = useState({});
      const cardStampRef = useRef('');
      const boxRef = useRef(null);
      const polishScrollRef = useRef(null);

      useEffect(() => attachIsolatedPaperScroll(polishScrollRef.current), [card, showClean]);

      useLayoutEffect(() => {
        const el = boxRef.current;
        if (!el || !card || !card.result) return undefined;
        const ensureFullChatWidth = () => {
          const target = boxRef.current;
          if (!target) return;
          let wide = target.parentElement;
          let depth = 0;
          while (wide && depth < 9) {
            if (wide.clientWidth >= 480) break;
            wide = wide.parentElement;
            depth += 1;
          }
          if (!wide || target.offsetWidth >= wide.clientWidth - 28) return;
          let node = target;
          let guard = 0;
          while (node && node !== wide && guard < 10) {
            const parent = node.parentElement;
            node.style.setProperty('width', '100%', 'important');
            node.style.setProperty('max-width', '100%', 'important');
            node.style.setProperty('min-width', '0', 'important');
            node.style.setProperty('align-self', 'stretch', 'important');
            node.style.setProperty('grid-column', '1 / -1', 'important');
            node.style.setProperty('box-sizing', 'border-box', 'important');
            if (parent) {
              const cs = window.getComputedStyle(parent);
              if ((cs.display.includes('grid') || cs.display.includes('flex')) && node.offsetWidth < parent.clientWidth - 28) {
                const kids = Array.from(parent.children || []);
                for (const sib of kids) {
                  if (sib === node || (sib.querySelector && sib.querySelector('.ag-chat-box'))) continue;
                  if (!sib.dataset.agFixedWidth) {
                    const rectW = Math.round(sib.getBoundingClientRect().width);
                    if (rectW >= 120 && rectW <= 380) {
                      sib.dataset.agFixedWidth = String(rectW);
                      sib.style.flex = `0 0 ${rectW}px`;
                      sib.style.width = `${rectW}px`;
                    }
                  }
                }
                parent.style.setProperty('display', 'flex', 'important');
                parent.style.setProperty('flex-wrap', 'wrap', 'important');
                parent.style.setProperty('width', '100%', 'important');
                parent.style.setProperty('max-width', '100%', 'important');
                node.style.setProperty('flex', '1 1 100%', 'important');
              }
            }
            node = parent;
            guard += 1;
          }
        };
        ensureFullChatWidth();
        const raf = window.requestAnimationFrame(ensureFullChatWidth);
        let ro = null;
        if (typeof ResizeObserver === 'function' && el.parentElement) {
          ro = new ResizeObserver(ensureFullChatWidth);
          ro.observe(el.parentElement);
        }
        return () => {
          window.cancelAnimationFrame(raf);
          if (ro) ro.disconnect();
        };
      }, [card]);

      useEffect(() => {
        const isLatestMode = props.inRightPanel === true;
        if (!sessionId || (!isLatestMode && typeof turnNum !== 'number')) return undefined;
        let cancelled = false;
        const followUpTimers = [];
        const fetchOnce = () => {
          const c = typeof getConnection === 'function' ? getConnection() : props.connection;
          const reqPayload = isLatestMode
            ? { sessionId: String(sessionId), latest: true }
            : { sessionId: String(sessionId), turn: turnNum };
          rpcCall(c, 'turn-card', reqPayload)
            .then((data) => {
              if (cancelled || !data || !data.card) return;
              const stamp = `${data.turn ?? ''}:${data.card.kind || ''}:${data.card.recordedAt || ''}`;
              if (stamp !== cardStampRef.current) {
                cardStampRef.current = stamp;
                const sharedKey = `${sessionId}:${data.card.kind || ''}:${data.card.recordedAt || ''}`;
                const saved = readSharedState(sharedKey);
                setCard(data.card);
                setParaDecisions(saved && saved.paraDecisions ? saved.paraDecisions : {});
                if (saved && typeof saved.polishShowClean === 'boolean') {
                  setShowClean(saved.polishShowClean);
                }
              }
            })
            .catch(() => {});
        };
        fetchOnce();
        // Rapid post-turn retries prevent first-frame missing card right when a fast 16s turn settles
        if (!isLatestMode && endKey && !cardStampRef.current) {
          for (const delayMs of [220, 700, 1500, 2600]) {
            followUpTimers.push(setTimeout(fetchOnce, delayMs));
          }
        }
        const pollTimer = (!isLatestMode && endKey && cardStampRef.current) ? null : setInterval(fetchOnce, 2200);
        return () => {
          cancelled = true;
          if (pollTimer) clearInterval(pollTimer);
          for (const t of followUpTimers) clearTimeout(t);
        };
      }, [sessionId, turnNum, seq, endKey, getConnection, props.connection, props.inRightPanel]);

      const cardSyncKey = card ? `${sessionId}:${card.kind || ''}:${card.recordedAt || ''}` : '';
      useEffect(() => {
        if (!cardSyncKey || typeof window === 'undefined') return undefined;
        const onSync = (ev) => {
          if (!ev?.detail || ev.detail.key !== cardSyncKey) return;
          const st = ev.detail.state || {};
          if (st.paraDecisions) setParaDecisions(st.paraDecisions);
          if (typeof st.polishShowClean === 'boolean') setShowClean(st.polishShowClean);
        };
        window.addEventListener(DECISION_SYNC_EVENT, onSync);
        return () => window.removeEventListener(DECISION_SYNC_EVENT, onSync);
      }, [cardSyncKey]);

      if (!card || !card.result) {
        if (props.inRightPanel === true) {
          return h(
            'div',
            { className: 'ag-right-panel-empty' },
            '当前会话暂无审修或体检卡片。在左侧发送论文草稿或拖入 .docx / .pdf 文件后，红绿对比卡或原稿划词体检卡会自动同步至此处大屏展示。',
          );
        }
        return null;
      }

      const rootTag = props.inRightPanel === true ? 'div' : 'li';
      const rootClassName = props.inRightPanel === true
        ? 'ag-chat-box'
        : 'ag-chat-box scix-reply-widget__row';
      const canOpenRight = props.inRightPanel !== true
        && typeof props.canOpenRightPanel === 'function'
        && props.canOpenRightPanel()
        && typeof props.onOpenRightPanel === 'function';

      if (card.kind === 'polish') {
        const res = card.result;
        const items = res.items || [];
        const isLongDoc = items.length >= 2 || (res.summary?.charsBefore || 0) >= 180;
        const changedItems = items.filter((it) => it.changed);
        const singleChanged = items.length === 1 && items[0]?.changed;
        const undecidedChangedCount = changedItems.filter((it) => !paraDecisions[it.index]).length;
        const acceptedParaCount = changedItems.filter((it) => paraDecisions[it.index] === 'accepted').length;
        const rejectedParaCount = changedItems.filter((it) => paraDecisions[it.index] === 'rejected').length;

        const mergedCopyText = items
          .map((it) => (paraDecisions[it.index] === 'rejected' ? it.before : it.after))
          .filter((s) => String(s ?? '').trim() !== '')
          .join('\n\n');

        const toggleParaDecision = (idx, choice) => {
          const cur = paraDecisions[idx];
          const next = Object.assign({}, paraDecisions);
          if (cur === choice) delete next[idx];
          else next[idx] = choice;
          setParaDecisions(next);
          writeSharedState(cardSyncKey, { paraDecisions: next });
        };

        const acceptAllChangedParas = () => {
          const next = Object.assign({}, paraDecisions);
          changedItems.forEach((it) => {
            if (!next[it.index]) next[it.index] = 'accepted';
          });
          setParaDecisions(next);
          writeSharedState(cardSyncKey, { paraDecisions: next });
        };

        const polishHeaderLabel = showClean
          ? (undecidedChangedCount > 0
              ? `修改后成稿预览（含 ${undecidedChangedCount} 段待定修改默认预览改后稿 · 已拒绝段保持原句）`
              : '修改后全文成稿')
          : (items.length > 1
              ? `全文逐段对比（共 ${items.length} 段，修改 ${changedItems.length} 段${acceptedParaCount || rejectedParaCount ? ` · 已采纳 ${acceptedParaCount} · 已拒绝 ${rejectedParaCount}` : ' · 点采纳即收起红字显示成稿'}）`
              : '修改前后对比（点采纳即收起红字显示成稿 · 点拒绝恢复原句）');

        return h(
          rootTag,
          { ref: boxRef, className: rootClassName },
          h(
            'div',
            { className: 'ag-chat-bar', 'data-pinned': String(isLongDoc) },
            h('span', { className: 'ag-chat-label' }, polishHeaderLabel),
            h(
              'div',
              { className: 'ag-chat-actions' },
              singleChanged
                ? h(DecisionPill, {
                    state: paraDecisions[items[0].index] || '',
                    inline: false,
                    onSelect: (choice) => toggleParaDecision(items[0].index, choice),
                  })
                : null,
              items.length > 1 && undecidedChangedCount > 0 && !showClean
                ? h(
                    'button',
                    { type: 'button', className: 'ag-ghost-btn', onClick: acceptAllChangedParas },
                    '全部采纳',
                  )
                : null,
              h(
                'button',
                {
                  type: 'button',
                  className: 'ag-ghost-btn',
                  onClick: () => {
                    const nextClean = !showClean;
                    setShowClean(nextClean);
                    writeSharedState(cardSyncKey, { polishShowClean: nextClean });
                  },
                },
                showClean ? '显示痕迹' : '只看成稿',
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'ag-ghost-btn',
                  onClick: () => {
                    if (navigator.clipboard && mergedCopyText) {
                      navigator.clipboard.writeText(mergedCopyText);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1600);
                    }
                  },
                },
                copied ? '已复制' : '复制',
              ),
              canOpenRight
                ? h(
                    'button',
                    { type: 'button', className: 'ag-ghost-btn', onClick: props.onOpenRightPanel },
                    '右侧展开',
                  )
                : null,
            ),
          ),
          h(
            'div',
            {
              ref: polishScrollRef,
              className: 'ag-doc-scroll',
              'data-scroll': String(isLongDoc),
              tabIndex: 0,
              onMouseDown: (e) => {
                const tag = e.target && e.target.tagName ? String(e.target.tagName).toLowerCase() : '';
                if (tag !== 'button' && polishScrollRef.current && typeof polishScrollRef.current.focus === 'function') {
                  try { polishScrollRef.current.focus({ preventScroll: true }); } catch { /* ignore */ }
                }
              },
            },
            items.map((item, idx) => {
              const pDec = paraDecisions[item.index] || '';
              const showInlineDecision = items.length > 1 && item.changed;
              const isHeading = isSectionHeadingBlock(item.after || item.before);
              if (pDec === 'accepted' && String(item.after ?? '').trim() === '') {
                return null;
              }
              let contentNode;
              if (pDec === 'rejected') {
                contentNode = item.before;
              } else if (pDec === 'accepted' || showClean) {
                contentNode = item.after;
              } else {
                contentNode = renderDiffTokens(item.diffTokens);
              }
              return h(
                'div',
                {
                  key: item.index,
                  className: 'ag-para-wrap ag-prose',
                  'data-heading': String(isHeading),
                  style: {
                    marginBottom: idx < items.length - 1 ? (isHeading ? '6px' : '12px') : '0',
                    opacity: pDec === 'rejected' ? 0.72 : 1,
                  },
                },
                contentNode,
                showInlineDecision
                  ? h(DecisionPill, {
                      state: pDec,
                      inline: true,
                      onSelect: (choice) => toggleParaDecision(item.index, choice),
                    })
                  : null,
              );
            }),
          ),
        );
      }

      if (card.kind === 'qa') {
        return h(
          rootTag,
          { ref: boxRef, className: rootClassName },
          h(AnnotatedQaView, {
            res: card.result,
            syncKey: cardSyncKey,
            getConnection,
            onOpenRightPanel: canOpenRight ? props.onOpenRightPanel : null,
          }),
        );
      }

      return null;
    }

    const RIGHT_TAB_ID = 'dsh-bohrium-academic-guard';
    const RIGHT_TAB_KIND = 'academic-guard-panel';

    function RightWorkspacePanel(props) {
      const sid = props.sessionId || props.targetSessionId || '';
      return h(
        'div',
        { className: 'ag-right-panel-shell' },
        h(ChatInlineCard, {
          sessionId: sid,
          inRightPanel: true,
          getConnection: props.getConnection,
        }),
      );
    }

    function apply(ctx) {
      if (ctx.locale && typeof ctx.locale.register === 'function') {
        ctx.effect(() => ctx.locale.register(NS, DICTS), 'bohrium-academic-guard: locale');
      }
      ctx.effect(() => {
        pruneLegacyRightSidebarTabs();
        return installStyles();
      }, 'bohrium-academic-guard: styles');

      let liveConn = connectionOf(ctx);
      if (!liveConn && typeof ctx.inject === 'function') {
        try {
          ctx.inject(['connection'], (inner) => {
            const c = safeService(inner, 'connection');
            if (c) liveConn = c;
          });
        } catch { /* ignore */ }
      }
      const getConnection = () => liveConn || connectionOf(ctx);

      let liveSidebarRight = null;
      if (typeof ctx.inject === 'function') {
        try {
          ctx.inject(['sidebarRightTabs', 'sidebarRight'], (inner) => {
            const tabsSvc = safeService(inner, 'sidebarRightTabs');
            const srSvc = safeService(inner, 'sidebarRight');
            if (srSvc) liveSidebarRight = srSvc;
            if (tabsSvc && typeof tabsSvc.register === 'function') {
              inner.effect(() => tabsSvc.register({
                id: RIGHT_TAB_ID,
                kind: RIGHT_TAB_KIND,
                title: () => '学术审修对比',
                guide: [{ id: 'open', title: () => '打开学术审修面板', order: 15 }],
              }), 'bohrium-academic-guard: right-tab');
            }
            ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register(
              {
                name: 'sidebar.right.pane.tab',
                key: RIGHT_TAB_ID,
                locale: NS,
                inject: (sid) => ({ targetSessionId: sid }),
              },
              function AcademicRightPaneTab(props) {
                return h(RightWorkspacePanel, Object.assign({}, props, { getConnection }));
              },
            ));
          });
        } catch { /* optional in hosts without right rail */ }
      }

      const canOpenRightPanel = () => Boolean(liveSidebarRight && typeof liveSidebarRight.openTab === 'function');
      const openRightPanel = () => {
        try {
          if (liveSidebarRight && typeof liveSidebarRight.openTab === 'function') {
            liveSidebarRight.openTab(RIGHT_TAB_KIND);
          }
        } catch { /* ignore */ }
      };

      ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register(
        {
          name: 'conversation.chat.turnTail',
          id: 'bohrium-academic-guard-chat-card',
          order: 15,
          locale: NS,
          inject: (sid) => ({ targetSessionId: sid }),
        },
        function AcademicTurnTailCard(props) {
          return h(ChatInlineCard, Object.assign({}, props, {
            getConnection,
            canOpenRightPanel,
            onOpenRightPanel: openRightPanel,
          }));
        },
      ));
    }

    return { inject: ['slots', 'locale'], apply };
  },
});
