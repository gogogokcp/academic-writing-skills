/**
 * The `/bohrium-academic-guard` RPC endpoint table for DeepSeek Harness (DSH) & standalone preview.
 *
 * Speaks the exact DSH Connection RPC wire envelope (`{ ok: true, value }` / `{ ok: false, error }`)
 * AND registers the same-origin `webServer` prefix route fallback so the browser panel works identically
 * inside DSH Desktop, DSH Web, and local preview.
 */

import {
  applyAcceptedQaFixes,
  exportPatchedDocx,
  getPanelSyncState,
  getTurnCard,
  listPresets,
  loadOrMakeSampleDocx,
  readRuleCard,
  runPolishDiff,
  runQaScan,
  setDismissedFinding,
} from './engine.js';

export const CHANNEL = '/bohrium-academic-guard';

function rpcError(code, message, details = {}) {
  const err = new Error(message);
  err.code = code;
  err.details = details;
  return err;
}

const ENDPOINTS = {
  async status() {
    return {
      plugin: 'dsh-bohrium-academic-guard',
      version: '0.6.6',
      modules: 8,
      presets: listPresets(),
      sync: getPanelSyncState(),
    };
  },
  async 'dismiss-issue'(payload) {
    return setDismissedFinding(payload || {});
  },
  async 'apply-qa-accepted'(payload) {
    return applyAcceptedQaFixes(payload || {});
  },
  async 'turn-card'(payload) {
    const hasTurn = payload?.turn !== undefined && payload?.turn !== null && payload?.turn !== '';
    return getTurnCard(
      payload?.sessionId || '',
      hasTurn ? Number(payload.turn) : NaN,
      { latest: payload?.latest === true || !hasTurn },
    );
  },
  async presets() {
    return { presets: listPresets() };
  },
  async 'sync-state'() {
    return getPanelSyncState();
  },
  async 'polish-diff'(payload) {
    return runPolishDiff(payload || {});
  },
  async 'qa-scan'(payload) {
    return runQaScan(payload || {});
  },
  async 'docx-load'(payload) {
    return loadOrMakeSampleDocx(payload?.docxPath || '');
  },
  async 'docx-export'(payload) {
    return exportPatchedDocx(payload || {});
  },
  async 'rule-card'(payload) {
    const name = String(payload?.name ?? '').trim();
    if (!name) throw rpcError('bad-request', 'missing rule card name');
    return { name, content: await readRuleCard(name) };
  },
};

export async function dispatchRpc(endpoint, payload, signal, peer) {
  try {
    const fn = typeof endpoint === 'string' && Object.prototype.hasOwnProperty.call(ENDPOINTS, endpoint)
      ? ENDPOINTS[endpoint]
      : undefined;
    if (!fn) {
      throw rpcError('bad-request', `unknown endpoint ${JSON.stringify(endpoint)}`);
    }
    const value = await fn(payload && typeof payload === 'object' ? payload : {}, { signal, peer });
    return { ok: true, value: value ?? {} };
  } catch (error) {
    const code = typeof error?.code === 'string' ? error.code : 'internal';
    return {
      ok: false,
      error: {
        code: ['bad-request', 'unsupported', 'not-found'].includes(code) ? code : 'internal',
        message: error instanceof Error ? error.message : String(error),
        details: error?.details ?? {},
      },
    };
  }
}

function softService(ctx, name) {
  if (!ctx) return null;
  try {
    const found = typeof ctx.get === 'function' ? ctx.get(name) : undefined;
    if (found) return found;
  } catch { /* ignore */ }
  try {
    if (ctx[name]) return ctx[name];
  } catch { /* ignore */ }
  return null;
}

async function readJsonBody(request, limitBytes = 4 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of request) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    total += buf.length;
    if (total > limitBytes) return null;
    chunks.push(buf);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
}

function isLoopbackHost(rawHost) {
  const clean = String(rawHost ?? '').split(':')[0].trim().toLowerCase();
  return clean === 'localhost' || clean === '127.0.0.1' || clean === '::1' || clean.startsWith('127.');
}

export function installRpc({ ctx, only = 'both' }) {
  const disposers = [];

  const connection = only === 'webServer' ? null : softService(ctx, 'connection');
  if (connection && typeof connection.rpc?.handle === 'function') {
    try {
      const d = connection.rpc.handle(CHANNEL, dispatchRpc);
      if (typeof d === 'function') disposers.push(d);
    } catch {
      /* rely on webServer route */
    }
  }

  const webServer = only === 'connection' ? null : softService(ctx, 'webServer');
  if (webServer && typeof webServer.register === 'function') {
    for (const prefixPath of [CHANNEL, `/api${CHANNEL}`]) {
      try {
        const d = webServer.register({
          kind: 'prefix',
          path: prefixPath,
          async handler(request, response) {
            if (request.method !== 'POST') {
              response.writeHead(405, { 'content-type': 'text/plain' });
              response.end('method not allowed');
              return;
            }
            if (!isLoopbackHost(request.headers?.host) && String(request.headers?.['sec-fetch-site'] ?? '') === 'cross-site') {
              response.writeHead(403, { 'content-type': 'text/plain' });
              response.end('forbidden');
              return;
            }
            const body = await readJsonBody(request);
            if (!body || body.type !== 'client-request' || typeof body.method !== 'string') {
              response.writeHead(400, { 'content-type': 'text/plain' });
              response.end('invalid envelope');
              return;
            }
            const pathname = String(request.url ?? '').split('?', 1)[0];
            const endpoint = decodeURIComponent(pathname.slice(`${prefixPath}/`.length)) || body.method;
            const result = await dispatchRpc(endpoint, body.payload);
            response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
            response.end(JSON.stringify({ type: 'server-response', rpcId: body.rpcId, result }));
          },
        });
        if (typeof d === 'function') disposers.push(d);
      } catch {
        /* ignore */
      }
    }
  }

  if (disposers.length === 0) return null;

  return () => {
    for (const d of disposers) {
      try { d(); } catch { /* ignore */ }
    }
  };
}
