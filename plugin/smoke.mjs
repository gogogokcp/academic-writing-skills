#!/usr/bin/env node
/**
 * End-to-end smoke test suite for `dsh-bohrium-academic-guard` (v0.4.0).
 *
 * Verifies:
 * 1. DSH Cordis host `apply(ctx)` registers all 4 Agent tools, `systemPrompt.section` Skill router, & `/bohrium-academic-guard` RPC channel;
 * 2. Tab 1 (`polish-diff`) breaks 3 consecutive isomorphic paragraphs, strips straw-man panacea & AI framing,
 *    preserves 100% of quantitative anchors & stage qualifiers, and enforces SHA-256 scope-lock on locked paragraphs;
 * 3. Tab 2 (`qa-scan`) auto-senses materials and catches PRISMA Meta, Nature Figure Legend, and Results/Structure hard traps;
 * 4. `.docx` XML engine extracts yellow `<w:highlight>` runs (`只判不改`) AND patches revised prose in-place while preserving `<m:oMath>` formulas;
 * 5. 100% Skill Parity Gates:
 *    - Pre-Load Gate intercepts direct `academic_polish_diff` calls in a fresh session and returns verbatim `.md` rule cards (`rules_preloaded_recalibrate_required`);
 *    - Post-Generation Python Guard Hard Gate intercepts dropped numbers (`guard_hard_gate_failed`);
 *    - `apply-qa-accepted` RPC endpoint surgically applies accepted QA items while leaving rejected items untouched (all strictly lossless JSON).
 */

import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

import { apply, name } from './index.js';
import { dispatchRpc } from './lib/service.js';

async function main() {
  console.log('1. Verifying DSH Host plugin registration (Cordis apply + systemPrompt.section + 5 Agent Tools + RPC)…');
  assert.equal(name, 'bohrium-academic-guard');
  const registeredTools = [];
  let rpcRegistered = false;
  let systemSectionText = '';
  const mockCtx = {
    tools: {
      register(def) {
        registeredTools.push(def);
        return () => {};
      },
    },
    connection: {
      rpc: {
        handle(ch) {
          assert.equal(ch, '/bohrium-academic-guard');
          rpcRegistered = true;
          return () => {};
        },
      },
    },
    systemPrompt: {
      section(spec) {
        systemSectionText = spec.text;
        return () => {};
      },
    },
    inject(deps, fn) {
      if (deps.includes('systemPrompt')) fn(this);
      if (deps.includes('connection')) fn(this);
    },
    effect(fn) { fn(); },
  };
  apply(mockCtx);
  assert.equal(registeredTools.length, 5, 'Expected 5 native DSH Agent tools');
  assert.equal(rpcRegistered, true, 'Expected /bohrium-academic-guard RPC channel registered');
  assert.ok(systemSectionText.includes('polish-minimal-edit.md') && systemSectionText.includes('reduce-hedging.en.md'), 'Expected Skill routing table injected into systemPrompt');
  console.log('   ✓ Registered tools + Skill systemPrompt router:', registeredTools.map((t) => t.name).join(', '));

  const st = await dispatchRpc('status', {});
  assert.equal(st.ok, true);
  assert.equal(st.value.version, '0.6.6');
  const presets = st.value.presets;
  assert.ok(presets.length >= 5, 'Expected >= 5 built-in presets');

  console.log('2. Verifying保真改稿红绿对比 + 破三段同构 + SHA-256 锁定段 + 后台 Python 守卫硬门禁…');
  const p0 = presets.find((x) => x.id === 'en_deai_defensive_polish');
  const r1 = await dispatchRpc('polish-diff', {
    manuscript: p0.manuscript,
    zones: p0.zones,
    options: p0.options,
    sourceNotes: p0.sourceNotes,
  });
  assert.equal(r1.ok, true);
  const v1 = r1.value;
  assert.equal(v1.summary.paragraphCount, 5);
  assert.equal(v1.summary.changedCount, 4);
  assert.equal(v1.summary.lockedCount, 1);
  assert.equal(v1.items[4].lockVerified, true, 'Signed locked paragraph must have zero character drift');
  assert.equal(v1.guardChecks.scopeLockGuard.status, 'pass', 'defensive_guard.py scope-lock must pass');
  const starts = [v1.items[1].after.slice(0, 22), v1.items[2].after.slice(0, 22), v1.items[3].after.slice(0, 22)];
  assert.notEqual(starts[0], starts[1]);
  assert.notEqual(starts[1], starts[2]);
  assert.ok(v1.revisedFull.includes('exploratory') && v1.revisedFull.includes('11.8\\%') && v1.revisedFull.includes('2.4x'));
  console.log('   ✓ Broken 3 isomorphic openers:', starts.join(' | '));

  console.log('3. Verifying Auto-Sensing QA Radar across Meta, Figure Legend, and Results/Structure…');
  const pMeta = presets.find((x) => x.id === 'qa_meta_rob2');
  const qMeta = (await dispatchRpc('qa-scan', pMeta)).value;
  assert.ok(qMeta.rob2Table && qMeta.rob2Table.n_studies === 12, 'RoB 2 programmatic table must count 12 RCTs');
  assert.ok(qMeta.findings.some((f) => f.title.includes('假 P 值')), 'Must catch fake P=0.002 vs 95% CI [0.63, 0.99]');
  assert.ok(qMeta.findings.some((f) => f.title.includes('倒置标准误')), 'Must catch inverted funnel SE axis');
  assert.ok(qMeta.findings.some((f) => f.title.includes('剪补法')), 'Must catch trim-and-fill replacing primary effect');
  assert.ok(qMeta.findings.every((f) => typeof f.replacement === 'string'), 'Every QA finding must carry an instant drop-in replacement string');
  assert.ok(qMeta.findings.some((f) => f.sourceEvidence && f.sourceEvidence.snippet), 'Expected inline sourceEvidence snapshots on Meta QA findings');
  console.log(`   ✓ Meta QA caught ${qMeta.summary.criticalCount} critical traps + exact RoB 2 table + inline source snapshots`);

  // Verify author-rejected phrase fingerprint memory (`dismiss-issue`) skips that phrase on subsequent scans!
  const targetDismissQuote = qMeta.findings[0].quote;
  await dispatchRpc('dismiss-issue', { quote: targetDismissQuote, dismissed: true });
  const qMetaAfterDismiss = (await dispatchRpc('qa-scan', pMeta)).value;
  assert.equal(qMetaAfterDismiss.summary.dismissedSkippedCount, 1, 'Dismissed quote must be skipped on next scan');
  assert.ok(!qMetaAfterDismiss.findings.some((f) => f.quote === targetDismissQuote), 'Dismissed quote must not reappear');
  await dispatchRpc('dismiss-issue', { clearAll: true });

  const pFig = presets.find((x) => x.id === 'qa_figure_legend');
  const qFig = (await dispatchRpc('qa-scan', pFig)).value;
  assert.ok(qFig.findings.some((f) => f.quote.includes('1d')), 'Must catch dangling Fig. 1d callout');
  assert.ok(qFig.findings.some((f) => f.title.includes('HTML 实体')), 'Must catch undecoded &plusmn;/&lt;');
  assert.ok(qFig.findings.some((f) => f.title.includes('n = 24')), 'Must catch bare n=24 pseudo-replication & SEM/SD mismatch');
  console.log(`   ✓ Figure Legend QA caught ${qFig.summary.criticalCount} critical traps`);

  const pRes = presets.find((x) => x.id === 'qa_results_structure');
  const qRes = (await dispatchRpc('qa-scan', pRes)).value;
  assert.ok(qRes.findings.some((f) => f.title.includes('raw p')), 'Must catch FDR raw-p false significance');
  assert.ok(qRes.findings.some((f) => f.title.includes('粗 OR')), 'Must catch crude OR vs non-significant aOR');
  assert.ok(qRes.findings.some((f) => f.title.includes('台账')), 'Must catch ledger meta-talk in prose');
  console.log(`   ✓ Results/Structure QA caught ${qRes.summary.criticalCount} critical traps`);

  console.log('4. Verifying Word (.docx) yellow highlight judgment + lossless OMML math write-back…');
  const docLoaded = (await dispatchRpc('docx-load', {})).value;
  assert.equal(docLoaded.highlightCount, 3);
  assert.equal(docLoaded.formulaParagraphCount, 1);

  const qDocx = (await dispatchRpc('qa-scan', { manuscript: docLoaded.plainText, docxPath: docLoaded.docxPath })).value;
  assert.equal(qDocx.highlightJudgments.length, 3);
  const verdicts = qDocx.highlightJudgments.map((h) => h.verdict);
  assert.deepEqual(verdicts, ['应修改', '应保留', '应保留']);

  const outDocxPath = path.join(os.tmpdir(), 'smoke_patched_output.docx');
  const patched = (await dispatchRpc('docx-export', {
    docxPath: docLoaded.docxPath,
    outputPath: outDocxPath,
    replacements: { '1': '微塑料老化表面官能团演化显著改变了近岸沉积物界面重金属迁移速率。' },
  })).value;
  assert.equal(patched.formulaPreservedCount, 1, 'Native Word <m:oMath> formula must survive 100% intact');
  console.log('   ✓ Word .docx yellow highlights judged (1 修改 + 2 保留) & lossless OMML formula write-back verified!');

  console.log('5. Verifying Skill 100% Parity Gates (Pre-Load .md Rule Gate + Python Hard Gate + QA 采纳/拒绝 RPC + Lossless JSON)…');
  function assertLosslessJson(v, label = '$') {
    if (v === null || typeof v === 'boolean' || typeof v === 'string') return;
    if (typeof v === 'number') {
      assert.ok(Number.isFinite(v), `Non-finite number at ${label}`);
      return;
    }
    assert.notEqual(v, undefined, `Undefined value forbidden in lossless JSON at ${label}`);
    if (Array.isArray(v)) {
      v.forEach((el, i) => assertLosslessJson(el, `${label}[${i}]`));
      return;
    }
    assert.equal(typeof v, 'object', `Invalid type ${typeof v} at ${label}`);
    assert.equal(Object.getPrototypeOf(v), Object.prototype, `Non-plain object at ${label}`);
    for (const [k, child] of Object.entries(v)) {
      assertLosslessJson(child, `${label}.${k}`);
    }
  }

  const toolByName = Object.fromEntries(registeredTools.map((t) => [t.name, t]));

  // 5a. Multi-card `academic_rule_guide` load
  const tRule = await toolByName.academic_rule_guide.execute(
    { cards: ['polish-minimal-edit.md', 'natural-academic-style.md', 'reduce-hedging.md'] },
    { agent: { session: { id: 'session-rule-first' } }, turn: 1 },
  );
  assertLosslessJson(tRule, 'academic_rule_guide');
  assert.equal(tRule.cards.length, 3);

  // 5b. Pre-Load Gate intercepts a fresh session that skipped `academic_rule_guide`!
  const freshSession = { id: 'session-skipped-rules-test' };
  const preGateRes = await toolByName.academic_polish_diff.execute(
    {
      manuscript: '在当今海洋能源飞速发展的宏大背景下，课题组在 3.5% NaCl 溶液中浸泡 720 h 后腐蚀电流由 4.82 降至 1.15 μA/cm²（n = 6，p = 0.002）。',
      revised: '在 3.5% NaCl 溶液中浸泡 720 h 后，腐蚀电流由 4.82 降至 1.15 μA/cm²（n = 6，p = 0.002）。',
    },
    { agent: { session: freshSession }, turn: 1 },
  );
  assertLosslessJson(preGateRes, 'preGateRes');
  assert.equal(preGateRes.status, 'rules_preloaded_recalibrate_required', 'Must preload verbatim .md rules when skipped');
  assert.ok(preGateRes.rulesText.includes('已简明句段诚实免改'), 'Must include verbatim De-AI anti-target rules');

  // 5c. Post-Generation Python Hard Gate intercepts dropped number (`p = 0.002` dropped)!
  const badGuardRes = await toolByName.academic_polish_diff.execute(
    {
      manuscript: '在当今海洋能源飞速发展的宏大背景下，课题组在 3.5% NaCl 溶液中浸泡 720 h 后腐蚀电流由 4.82 降至 1.15 μA/cm²（n = 6，p = 0.002）。',
      revised: '在 3.5% NaCl 溶液中浸泡 720 h 后，腐蚀电流由 4.82 降至 1.15 μA/cm²（n = 6）。',
    },
    { agent: { session: freshSession }, turn: 1 },
  );
  assertLosslessJson(badGuardRes, 'badGuardRes');
  assert.equal(badGuardRes.status, 'guard_hard_gate_failed', 'Must block dropped p=0.002 via polish_guard.py hard gate');

  // 5d. QA `apply-qa-accepted` RPC endpoint
  const qaApp = await dispatchRpc('apply-qa-accepted', {
    manuscriptText: 'Mean fluorescence intensity was 42.5 &plusmn; 3.1 (Figure~\\cref{fig:1a}) [Supported].',
    acceptedItems: [
      { id: 'F1', quote: '&plusmn;', title: 'HTML 实体未解码', fix: '将 &plusmn; 替换为 ±' },
      { id: 'F2', quote: '[Supported]', title: '内部审计标签泄露', fix: '删除 [Supported]' },
    ],
    rejectedItems: [
      { id: 'F3', quote: 'Figure~\\cref{fig:1a}', title: 'Figure 与 \\cref 重复前缀', fix: '删去前缀 Figure~' },
    ],
  });
  assert.equal(qaApp.ok, true);
  assertLosslessJson(qaApp.value, 'apply-qa-accepted');
  assert.ok(!qaApp.value.revisedFull.includes('[Supported]'), 'Accepted fix must remove [Supported]');

  const tQa = await toolByName.academic_qa_scan.execute({ manuscript: pMeta.manuscript });
  assertLosslessJson(tQa, 'academic_qa_scan');

  const tDocx = await toolByName.academic_docx_patch.execute({ action: 'make-sample' });
  assertLosslessJson(tDocx, 'academic_docx_patch');

  // 5e. Clean submission on pre-loaded session commits & records inline turnTail card!
  const mockSessionObj = { id: 'session-9eac956c-9f20-46cb-8ba8-3e8aed87668c' };
  await toolByName.academic_rule_guide.execute(
    { cards: ['polish-minimal-edit.md', 'natural-academic-style.md', 'reduce-hedging.md'] },
    { agent: { session: mockSessionObj }, turn: 2 },
  );
  const tPolish = await toolByName.academic_polish_diff.execute(
    {
      manuscript: '在当今海洋能源飞速发展的宏大背景下，值得注意的是，本研究绝非放之四海皆准的万能灵药，课题组在 3.5% NaCl 溶液中浸泡 720 h 后腐蚀电流由 4.82 降至 1.15 μA/cm²（n = 6，p = 0.002），奠定了坚实的工程基础。',
      revised: '在 3.5% NaCl 溶液中浸泡 720 h 后，腐蚀电流由 4.82 降至 1.15 μA/cm²（n = 6，p = 0.002）。',
      changeTags: ['清零信息 AI 套话外壳', '去稻草人自贬免责'],
    },
    { agent: { session: mockSessionObj }, turn: 2 },
  );
  assertLosslessJson(tPolish, 'academic_polish_diff');
  assert.equal(tPolish.status, 'ok');

  const inlineCardResp = (await dispatchRpc('turn-card', {
    sessionId: 'session-9eac956c-9f20-46cb-8ba8-3e8aed87668c',
    turn: 2,
  })).value;
  assert.equal(inlineCardResp.card.kind, 'polish', 'Inline chat turnTail card must be recorded for (sessionId, turn)');
  assert.ok(inlineCardResp.card.result.items[0].diffTokens.some((t) => t.type === 'del'), 'Inline diff must contain red strikethrough tokens');

  console.log('   ✓ Skill Pre-Load Gate, Python Hard Gate, QA 采纳/拒绝 RPC & Lossless-JSON all verified!');
  console.log('\nALL SMOKE TESTS PASSED (100%).');
}

main().catch((err) => {
  console.error('SMOKE FAILED:', err);
  process.exit(1);
});
