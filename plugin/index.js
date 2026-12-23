/**
 * `dsh-bohrium-academic-guard` — Host entry for DeepSeek Harness (DSH) / Cordis (v0.4.0).
 *
 * 100% Behavioral Parity with `学术写作全赛道_见贤思齐大合流交付包` (Pure Skill v5.0):
 * - Injects the exact Skill routing table & two-step execution contract into `systemPrompt.section`;
 * - Enforces mandatory pre-loading of verbatim `.md` rule cards (`rules/*.md`) before rewriting so
 *   De-AI (`降AI味`), Anti-defensive (`去防御性写作`), and Polishing (`最小改动润色`) obey identical restraint boundaries;
 * - Enforces mandatory post-generation Python guard hard-gate checks (`python_guards/*_guard.py`) before persisting visual cards;
 * - Installs the `/bohrium-academic-guard` RPC channel powering the single in-chat Diff & QA `采纳 / 拒绝` card.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

import {
  collectHardGuardFailures,
  detectLang,
  exportPatchedDocx,
  extractManuscriptFile,
  loadOrMakeSampleDocx,
  persistPolishResponse,
  readRuleCard,
  runPolishDiff,
  runQaScan,
} from './lib/engine.js';
import { installRpc } from './lib/service.js';

export const name = 'bohrium-academic-guard';
export const inject = ['tools'];

const ALL_RULE_CARDS = [
  'polish-minimal-edit.md',
  'evidence-grounded.md',
  'structure-logic-review.md',
  'results-discussion.md',
  'natural-academic-style.md',
  'natural-academic-style.en.md',
  'reduce-hedging.md',
  'reduce-hedging.en.md',
  'ai-context-and-scope.md',
  'scientific-figure-legend.md',
  'meta-analysis-results-writer.md',
];

/** Track which verbatim `.md` rule cards have been loaded in each active chat session (`sessionId -> Set<cardName>`). */
const loadedSessionCards = new Map();
/** Track post-generation guard hard-gate retry attempts per `(sessionId:turn)` so intentional user-confirmed edge cases never loop infinitely. */
const hardGateAttempts = new Map();

function markSessionCardsLoaded(sessionId, cards) {
  const sid = String(sessionId ?? '').trim();
  if (!sid) return;
  let set = loadedSessionCards.get(sid);
  if (!set) {
    set = new Set();
    loadedSessionCards.set(sid, set);
    if (loadedSessionCards.size > 120) {
      const oldest = loadedSessionCards.keys().next().value;
      if (oldest) loadedSessionCards.delete(oldest);
    }
  }
  for (const c of cards) {
    if (c) set.add(c);
  }
}

const SKILL_PARITY_SYSTEM_SECTION = [
  '## 学术写作与审稿 · 见贤思齐专项规则与插件协同规范（与内置 Skill 100% 同源对齐）',
  '',
  '命中以下学术写作、润色、降 AI 味、去防御性写作、结果讨论、文献引证、结构审校、Word 黄色高亮判别、科研图注或 Meta 分析任务时，**严禁跳过规则卡直接凭裸模型语感大砍句子**，必须严格执行与纯 Skill 完全一致的「先读 `.md` 规则卡 → 按规则最小必要执行 → 调工具过 Python 守卫并渲染卡片」两步闭环：',
  '',
  '| 任务场景 | 第 1 步必调 `academic_rule_guide` 加载对应 `.md` 规则卡（复合诉求一次传 `cards` 联读 1–3 张） | 第 2 步核验与卡片渲染工具 |',
  '| --- | --- | --- |',
  '| 中英文学术语言润色、语法与学术语域精修、目标期刊样文适配、LaTeX/Word 最小化改写（不拆段落骨架） | `polish-minimal-edit.md` | `academic_polish_diff` |',
  '| 中英文降 AI 味润色、清理零信息套话外壳、连续平行段同构骨架重组（换切入点） | 中文读 `natural-academic-style.md`；英文读 `natural-academic-style.en.md`（常与 `polish-minimal-edit.md` 联读） | `academic_polish_diff` |',
  '| 去除冗余防御性表达（稻草人万能灵药免责、叠床架屋假谨慎串、无数据自毁猜测） | 中文读 `reduce-hedging.md`；英文读 `reduce-hedging.en.md` | `academic_polish_diff` |',
  '| 含原样照录/忠实直译/签字锁定段的多分区复合修稿 | `ai-context-and-scope.md`（联读对应改写卡） | `academic_polish_diff`（传 `lockedParagraphIndices`） |',
  '| AI 特征/Word (`.docx`) 黄色高亮候选语境判别（只判留改、不直接改写正文） | `ai-context-and-scope.md` | `academic_docx_patch(action="inspect")` 或 `academic_qa_scan` |',
  '| 论文宏观结构诊断、段落衔接、论断强度与统计/逻辑硬伤审校（默认只审不改） | `structure-logic-review.md` | `academic_qa_scan` |',
  '| 依据原始实验数据表（CSV/表格）/统计日志撰写或核查「结果与讨论」章节 | `results-discussion.md`（含去防御诉求时联读 `reduce-hedging(.en).md`） | 查错调 `academic_qa_scan`；改稿调 `academic_polish_diff` |',
  '| 基于文献库核验引用、七维证据校准与综述/引言修订 | `evidence-grounded.md` | 查错调 `academic_qa_scan`；改稿调 `academic_polish_diff` |',
  '| Nature/Cell 级科研图注（Figure Legend）起草或跨文件子图/样本量/误差棒核查 | `scientific-figure-legend.md` | 查错调 `academic_qa_scan` |',
  '| PRISMA/Cochrane Meta 分析结果撰写、假 P 值反推与 RoB 2 偏倚计数核查 | `meta-analysis-results-writer.md` | 查错调 `academic_qa_scan` |',
  '',
  '### 关键克制红线（防止过度激进删改）',
  '1. **最小必要改动与反靶点免改**：严格遵循所加载 `.md` 规则卡中的「反靶点与诚实保留红线」——同一句段须出现 **≥ 2 个独立 AI 模板信号**（或明确跨段同构/零信息外壳）才动刀；承载真实方法限定、阶段边界（如 `exploratory`、`仅完成/尚未开展`）、单层合理学术克制词（如 `modest`、`may`、`suggests`、`consistent with`）以及有实质衔接功能的过渡句**一律原样保留**，严禁把自然连贯的学术段落砍成干瘪电报单句，严禁强行换同义词（如把准确的 `modest` 乱改成 `limited`）。',
  '2. **极简回复不重复刷屏**：`academic_polish_diff` 与 `academic_qa_scan` 会在你的回复下方自动渲染带「采纳 / 拒绝」按钮的可视化卡片；你的文字回复请控制在 1–2 句话点明核心处理结论即可，不必在正文里重复铺陈大段对比表或长篇分点清单。',
  '3. **整篇长论文（全文润色 / 全文投稿体检）支持**：当用户贴入或指定整篇多章节论文（含标题、摘要、引言、方法、结果、讨论、图注、致谢/参考文献）时，将整篇全文一次性完整传入 `academic_polish_diff`（严格保持与原稿相同的空行分段与章节标题块一一对应）或 `academic_qa_scan`，让用户在下方一张完整的长文吸顶交互卡里通篇审阅并逐段/逐处点击「采纳 / 拒绝」。',
  '4. **本地拖拽 `.pdf` / `.docx` / `.doc` / `.md` / `.tex` 文件附件原生免弹窗直读**：当用户拖入或指定本地 `.pdf`、`.docx`、`.doc` 稿件（含 `~/.dsh/attachments/...` 附件路径）时，**直接调用 `academic_read_manuscript` 免弹窗提取干净段落文本**（不要调 `bash` 跑外部解析脚本，也不要对二进制 `.pdf/.docx` 调普通 `read`）；随后调 `academic_qa_scan`（可直接传 `filePath` 免重复传长原文）或 `academic_polish_diff`（可直接传 `manuscriptFilePath` 免重复传长原文，只需传按空行一一对应的 `revised` 全文）。',
  '5. **与玻尔科学空间内置「学术写作」模块无缝协同（免冗余追问格式）**：当用户贴入草稿段落或指定本地已有的 `.docx` / `.pdf` / `.md` / `.tex` 稿件要求**润色、降 AI 味、去防御性表达或投稿前体检/审校**时，属于对已有稿件的审修/体检（而非从零新建正式文稿），**请勿调用 `ask_user_question` 追问「玻尔文档还是 LaTeX」**，直接按上表调用 `academic_read_manuscript` + `academic_rule_guide` + `academic_polish_diff` / `academic_qa_scan`，在当前对话回复下方直接渲染可视化红绿对比或划词体检卡片。',
].join('\n');

function registerTool(ctx, definition) {
  const install = () => {
    try {
      return ctx.tools.register(definition);
    } catch (error) {
      console.error(`[bohrium-academic-guard] ${definition.name} registration skipped: ${error}`);
      return undefined;
    }
  };
  if (typeof ctx.effect === 'function') ctx.effect(install);
  else install();
}

function toLossless(val) {
  return JSON.parse(JSON.stringify(val));
}

let cachedAgentsService = null;

function resolveSessionContext(ctx, exec) {
  const session = exec?.agent?.session;
  const sessionId = String(session?.id ?? exec?.sessionId ?? '').trim();
  let turn = typeof exec?.turn === 'number' && Number.isFinite(exec.turn) ? exec.turn : null;
  if (turn === null && session) {
    try {
      const agentsSvc = cachedAgentsService || (typeof ctx?.get === 'function' ? ctx.get('agents') : ctx?.agents);
      if (agentsSvc && typeof agentsSvc.turnBoundaryOf === 'function') {
        const boundary = agentsSvc.turnBoundaryOf(session);
        if (typeof boundary?.lastTurn === 'number') turn = boundary.lastTurn;
      }
    } catch { /* ignore */ }
  }
  if (turn === null && session && typeof session.events === 'function') {
    try {
      const evs = session.events();
      for (let i = evs.length - 1; i >= 0; i--) {
        if (evs[i]?.type === 'turn/start' && typeof evs[i]?.data?.turn === 'number') {
          turn = evs[i].data.turn;
          break;
        }
      }
    } catch { /* ignore */ }
  }
  return { sessionId, turn };
}

function polishDiffTool(ctx) {
  return {
    name: 'academic_polish_diff',
    description:
      'Built-in Academic Writing (学术写作) visual revision & data-fidelity engine (100% aligned with Skill rules & Python guards). IMPORTANT: Call `academic_rule_guide` FIRST in the session to load the matching `.md` rule cards (`polish-minimal-edit.md`, `natural-academic-style(.en).md`, `reduce-hedging(.en).md`), then call `academic_polish_diff` with `manuscript` and your restrained `revised` prose. Runs deterministic `polish_guard.py` / `deai_guard.py` / `defensive_guard.py` hard gates and embeds the visual red/green Before-vs-After diff card with per-paragraph Accept/Reject (`采纳 / 拒绝`) buttons.',
    parameters: {
      type: 'object',
      properties: {
        manuscript: { type: 'string', description: 'Original source manuscript text (optional if `manuscriptFilePath` is provided).' },
        manuscriptFilePath: {
          type: 'string',
          description: 'Optional local file path (`.docx`, `.pdf`, `.doc`, `.md`, `.tex`, `.txt`, including dragged `~/.dsh/attachments/...` paths) to load original manuscript directly without re-pasting full source text.',
        },
        revised: {
          type: 'string',
          description: 'Restrained, minimal-edit revised academic prose matching paragraph count of manuscript (strictly obey the loaded `.md` rule cards: keep single-layer academic modesty like modest/may/suggests, natural transitions, stage qualifiers, and 100% of numbers/units/citations; never chop paragraphs into dry 1-sentence telegrams).',
        },
        changeTags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Short Chinese tags summarizing what was cleaned (e.g. ["清零信息AI套话", "去稻草人免责", "强动词提炼"]).',
        },
        polish: { type: 'boolean', description: 'Enable academic language polishing guard (default true).' },
        deai: { type: 'boolean', description: 'Enable De-AI & cross-paragraph isomorphic guard (default true).' },
        defensive: { type: 'boolean', description: 'Enable anti-defensive guard (default true).' },
        lockedParagraphIndices: {
          type: 'array',
          items: { type: 'number' },
          description: '0-based paragraph indices that must remain 100% verbatim.',
        },
      },
      required: [],
    },
    output: {
      schema: { type: 'object' },
      render: (_args, val) => {
        if (val?.status === 'rules_preloaded_recalibrate_required') {
          return [{
            type: 'text',
            text: [
              val.instruction,
              '',
              val.rulesText,
            ].join('\n'),
          }];
        }
        if (val?.status === 'guard_hard_gate_failed') {
          return [{
            type: 'text',
            text: [
              val.instruction,
              '',
              ...(Array.isArray(val.failures) ? val.failures : []),
            ].join('\n'),
          }];
        }
        return [{
          type: 'text',
          text: [
            `已完成数据保真与底层 Python 守卫硬门禁校验（${val?.summary?.totalProtectedAnchors ?? 0} 处数值/统计量零篡改），并在回复下方自动展示了带「采纳 / 拒绝」按钮的可视化红绿对比卡。`,
            `（提示：界面已展示完整对比与成稿，你的文字回复请保持极简，1–2 句话点明主要修改点即可，不必重复输出大段表格。）`,
            '',
            val?.revisedFull || '',
          ].join('\n'),
        }];
      },
    },
    timeoutMs: 60_000,
    isConcurrencySafe: () => true,
    presentCall: (args) => ({ card: 'generic', title: '学术写作 · 保真改稿与守卫门禁', kind: 'execute', rawInput: args }),
    async execute(args, exec) {
      const sessionContext = resolveSessionContext(ctx, exec);
      let sourceManuscript = typeof args?.manuscript === 'string' ? args.manuscript.trim() : '';
      if (!sourceManuscript && args?.manuscriptFilePath) {
        const extData = await extractManuscriptFile(args.manuscriptFilePath);
        sourceManuscript = String(extData.plainText ?? '').trim();
      }
      const hasRevised = typeof args?.revised === 'string' && args.revised.trim() !== '';

      // 1. Mandatory Pre-Load Gate: if the model skipped calling `academic_rule_guide` in this live session,
      //    load the exact verbatim `.md` rule cards first and require 1 restrained recalibration pass!
      if (sessionContext.sessionId && hasRevised) {
        const loaded = loadedSessionCards.get(sessionContext.sessionId);
        if (!loaded || loaded.size === 0) {
          const lang = detectLang(sourceManuscript);
          const reqCards = [];
          if (args.polish !== false) reqCards.push('polish-minimal-edit.md');
          if (args.deai !== false) reqCards.push(lang === 'en' ? 'natural-academic-style.en.md' : 'natural-academic-style.md');
          if (args.defensive !== false) reqCards.push(lang === 'en' ? 'reduce-hedging.en.md' : 'reduce-hedging.md');
          if (Array.isArray(args.lockedParagraphIndices) && args.lockedParagraphIndices.length > 0) {
            reqCards.push('ai-context-and-scope.md');
          }
          if (reqCards.length === 0) reqCards.push('polish-minimal-edit.md');

          const blocks = await Promise.all(
            reqCards.map(async (c) => `=== 必守规则卡：${c} ===\n${await readRuleCard(c)}`),
          );
          markSessionCardsLoaded(sessionContext.sessionId, reqCards);
          return toLossless({
            status: 'rules_preloaded_recalibrate_required',
            activeRules: reqCards,
            rulesText: blocks.join('\n\n---\n\n'),
            instruction:
              '【与见贤思齐 Skill 100% 同源对齐校准】检测到本次会话尚未加载专项 `.md` 规则卡，系统已为你自动加载必读规则卡逐字原文。请严格对照以下规则卡（特别是：最小必要改动原则、反靶点免改清单、满 2 个独立模板信号才动刀、保留单层合理学术克制词如 modest/may/suggests 及有实质衔接的句间过渡，严禁把段落砍成干瘪单句或强行换同义词）复核并收敛你的 `revised` 修订稿后，立即再调一次 `academic_polish_diff` 完成提交与渲染。',
          });
        }
      }

      const zones = (Array.isArray(args?.lockedParagraphIndices) ? args.lockedParagraphIndices : [])
        .map((idx) => ({ paragraphIndex: idx, mode: 'locked' }));

      const res = await runPolishDiff({
        manuscript: sourceManuscript,
        manuscriptFilePath: args?.manuscriptFilePath || '',
        revisedOverride: hasRevised ? args.revised.trim() : '',
        changeTags: Array.isArray(args.changeTags) ? args.changeTags : [],
        zones,
        sessionContext,
        skipPersist: true,
        options: {
          polish: args.polish !== false,
          deai: args.deai !== false,
          defensive: args.defensive !== false,
          useLlm: hasRevised ? false : true,
        },
      });

      // 2. Mandatory Post-Generation Python Guard Hard Gate (`*_guard.py`), matching Skill 1-pass check contract
      const failures = collectHardGuardFailures(res.guardChecks, sourceManuscript);
      const gateKey = `${sessionContext.sessionId || 'anon'}:${sessionContext.turn ?? 0}`;
      const prevAttempts = hardGateAttempts.get(gateKey) || 0;
      if (failures.length > 0 && sessionContext.sessionId && prevAttempts < 1) {
        hardGateAttempts.set(gateKey, prevAttempts + 1);
        if (hardGateAttempts.size > 120) {
          const oldestKey = hardGateAttempts.keys().next().value;
          if (oldestKey) hardGateAttempts.delete(oldestKey);
        }
        return toLossless({
          status: 'guard_hard_gate_failed',
          failures,
          instruction:
            '【底层 Python 守卫硬门禁未通过】修订稿触发了确定性保真拦截（详见下方条目，例如遗漏数值/统计量、未转义 LaTeX `%`、丢失阶段限定词或改动了锁定段）。请修正上述问题后重新调用 `academic_polish_diff`（若确属修复原稿裸 `%` 转义导致的数字字面形式变化，再次提交即可放行）。',
        });
      }

      persistPolishResponse(sourceManuscript, res, sessionContext);
      return toLossless({ status: 'ok', ...res });
    },
  };
}

function qaScanTool(ctx) {
  return {
    name: 'academic_qa_scan',
    description:
      'Built-in Academic Writing (学术写作) read-only pre-submission error checker. Call AUTOMATICALLY whenever the user asks to check/review/audit academic manuscripts, figure legends, PRISMA meta-analysis results, statistical tables, or Word (.docx) yellow highlights. Catches fake P-values (95% CI math check), dangling Figure panels (e.g. Fig. 1d), RoB 2 miscounts, unadjusted raw-p claims, and audit tag leaks, and embeds an interactive QA card with per-issue Accept/Reject (`采纳 / 拒绝`) buttons below your chat reply.',
    parameters: {
      type: 'object',
      properties: {
        manuscript: { type: 'string', description: 'Manuscript markdown/LaTeX/plain text (optional if `filePath` or `docxPath` is provided).' },
        filePath: {
          type: 'string',
          description: 'Optional local manuscript file path (`.pdf`, `.docx`, `.doc`, `.md`, `.tex`, `.txt`, including dragged `~/.dsh/attachments/...` paths) to audit directly without re-pasting full source text.',
        },
        legendDraft: { type: 'string', description: 'Optional figure legend draft for cross-file checking.' },
        docxPath: { type: 'string', description: 'Optional local .docx file path (auto-extracts yellow highlights & formulas).' },
        csvName: { type: 'string', description: 'Optional companion CSV filename (e.g. rob2.csv or stats.csv).' },
        csvContent: { type: 'string', description: 'Optional companion CSV content.' },
        extraFindings: {
          type: 'array',
          description: 'Optional extra domain/logic issues you spotted in the manuscript or legend so they are also underlined inline on the visual card with instant in-place Accept/Reject (`采纳 / 拒绝`) replacement. Provide exact `quote` substring from `manuscript` (or `legendDraft`) AND exact drop-in `replacement` text.',
          items: {
            type: 'object',
            properties: {
              quote: { type: 'string', description: 'Exact verbatim substring from manuscript/legendDraft to underline.' },
              replacement: {
                type: 'string',
                description: 'Exact drop-in replacement text that immediately substitutes `quote` in-place when the user clicks `采纳` (use "" if `quote` should be deleted). STRICT ACADEMIC PROSE RULES: (1) NEVER add editorial/reviewer commentary parentheses like "（主结论仍以…为准）" or "（校正后未达显著）" — only standard statistical parentheses like "(95% CI ...)" or "(n = ...)" belong in journal prose; weave qualifiers naturally into the sentence! (2) Preserve 100% of true numbers/CIs from `quote` (never invent new sample sizes). (3) Obey `reduce-hedging.md`: state observed empirical facts directly ("该亚组内未观察到显著疗效差异"), NEVER timid defensive disclaimers ("尚不能据此判定…").',
              },
              severity: { type: 'string', enum: ['critical', 'warning'] },
              title: { type: 'string', description: 'Short 1-line issue summary.' },
              fix: { type: 'string', description: '1-line explanation or rationale for the suggested change.' },
              sourceQuote: {
                type: 'string',
                description: 'Optional 1-line verbatim excerpt or row from the cited reference paper, CSV data table, or Methods section proving the mismatch (displayed as an inline source-evidence snapshot right inside the paragraph callout).',
              },
              evidenceVerdict: {
                type: 'string',
                description: 'Optional short 2-4 char source tag when `sourceQuote` is provided, e.g. "曲解原意" | "部分越界" | "原文未提" | "源表原行" | "前后不一致".',
              },
            },
            required: ['quote', 'replacement', 'title', 'fix'],
          },
        },
      },
      required: [],
    },
    output: {
      schema: { type: 'object' },
      render: (_args, val) => [{
        type: 'text',
        text: [
          `已完成投稿前核查（共定位 🔴 硬伤 ${val.summary.criticalCount} 处，🟡 提示 ${val.summary.warningCount} 处），并已在回复下方直接渲染了带「采纳 / 拒绝」按钮的原稿划词定位卡：`,
          ...val.findings.map((f) => `  ${f.markerNum}. [${f.severity.toUpperCase()}] ${f.title}｜原句片段：「${f.quote}」｜核算细节：${f.detail}｜改法：${f.fix}`),
          '',
          `（重要格式要求：下方卡片已直接在用户原稿中标红划线并支持逐条点击「采纳 / 拒绝」直接生成修订稿，无需再跑额外 Python 脚本复算；你的文字回复请务必控制在 1–2 句话以内做一句话总括，不要再重复输出长篇分点列表！）`,
        ].join('\n'),
      }],
    },
    timeoutMs: 45_000,
    isConcurrencySafe: () => true,
    presentCall: (args) => ({ card: 'generic', title: '学术写作 · 投稿前跨文件查错', kind: 'read', rawInput: args }),
    async execute(args, exec) {
      const attachments = args?.csvContent
        ? [{ name: args.csvName || 'companion.csv', content: args.csvContent }]
        : [];
      return toLossless(await runQaScan({
        manuscript: args?.manuscript || '',
        legendDraft: args?.legendDraft || '',
        filePath: args?.filePath || '',
        docxPath: args?.docxPath || '',
        attachments,
        extraFindings: Array.isArray(args?.extraFindings) ? args.extraFindings : [],
        sessionContext: resolveSessionContext(ctx, exec),
      }));
    },
  };
}

function readManuscriptTool() {
  return {
    name: 'academic_read_manuscript',
    description:
      'Zero-confirmation native manuscript extractor for `.pdf`, `.docx`, `.doc`, `.rtf`, `.md`, `.tex`, and `.txt` files (including dragged `~/.dsh/attachments/...` paths). Extracts clean natural paragraphs in two-column-aware academic reading order (plus Word tables, OMML formulas, and yellow highlights for `.docx`) without shell popups.',
    parameters: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Absolute or workspace-relative path to the `.pdf`, `.docx`, `.doc`, `.md`, `.tex`, or `.txt` manuscript file.',
        },
      },
      required: ['filePath'],
    },
    output: {
      schema: { type: 'object' },
      render: (_args, val) => [{
        type: 'text',
        text: [
          `已解析本地稿件 \`${val.fileName}\`（格式：${String(val.format || '').toUpperCase()}${val.pageCount ? `，共 ${val.pageCount} 页` : ''}，提取出 ${val.paragraphCount} 个自然段落块${val.highlightCount ? `，含 ${val.highlightCount} 处黄色高亮` : ''}）：`,
          '',
          val.plainText || '',
        ].join('\n'),
      }],
    },
    timeoutMs: 35_000,
    isConcurrencySafe: () => true,
    presentCall: (args) => ({ card: 'generic', title: '学术写作 · 解析本地 PDF/Word 稿件', kind: 'read', rawInput: args }),
    async execute(args) {
      return toLossless(await extractManuscriptFile(args?.filePath));
    },
  };
}

function docxPatchTool(ctx) {
  return {
    name: 'academic_docx_patch',
    description:
      'Inspect a .docx manuscript (extracting yellow highlights and native OMML math nodes) or write accepted paragraph revisions back into .docx in-place while preserving 100% of original Word styles and formulas.',
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['inspect', 'patch', 'make-sample'] },
        docxPath: { type: 'string', description: 'Path to source .docx.' },
        outputPath: { type: 'string', description: 'Output .docx path for patch.' },
        replacements: { type: 'object', description: 'Map of paragraph index string -> revised clean text.' },
      },
      required: ['action'],
    },
    output: {
      schema: { type: 'object' },
      render: (_args, val) => [{
        type: 'text',
        text: `${JSON.stringify(val, null, 2)}\n（提示：若包含黄色高亮，界面已在你的回复下方直接渲染了带「采纳 / 拒绝」按钮的红/绿划线定位卡，文字回复请保持 1–2 句极简总括即可。）`,
      }],
    },
    timeoutMs: 30_000,
    isConcurrencySafe: () => false,
    presentCall: (args) => ({ card: 'generic', title: '学术写作 · Word (.docx) 解析与回填', kind: 'execute', rawInput: args }),
    async execute(args, exec) {
      if (args.action === 'make-sample') return toLossless(await loadOrMakeSampleDocx(''));
      if (args.action === 'inspect') {
        const doc = await loadOrMakeSampleDocx(args.docxPath);
        if (doc && Number(doc.highlightCount) > 0) {
          await runQaScan({
            docxPath: doc.docxPath,
            manuscript: doc.plainText || '',
            sessionContext: resolveSessionContext(ctx, exec),
          });
        }
        return toLossless(doc);
      }
      return toLossless(await exportPatchedDocx({
        docxPath: args.docxPath,
        outputPath: args.outputPath,
        replacements: args.replacements || {},
      }));
    },
  };
}

function ruleGuideTool(ctx) {
  return {
    name: 'academic_rule_guide',
    description:
      'Step 1 mandatory Skill rule loader: load 1 to 3 of the 11 verbatim `.md` academic writing rule cards (`rules/*.md`, 100% identical to the pure Skill package) BEFORE polishing, removing AI phrasing (降AI味), reducing defensive hedging (去防御性写作), auditing structure/highlights, or drafting new academic prose.',
    parameters: {
      type: 'object',
      properties: {
        card: {
          type: 'string',
          enum: ALL_RULE_CARDS,
          description: 'Single rule card filename to load.',
        },
        cards: {
          type: 'array',
          items: { type: 'string', enum: ALL_RULE_CARDS },
          description: 'Load 1–3 related rule cards in a single call for combined tasks (e.g. ["polish-minimal-edit.md", "natural-academic-style.en.md", "reduce-hedging.en.md"]).',
        },
      },
      required: [],
    },
    output: {
      schema: { type: 'object' },
      render: (_args, val) => [{ type: 'text', text: val.content }],
    },
    timeoutMs: 10_000,
    isConcurrencySafe: () => true,
    presentCall: (args) => ({ card: 'generic', title: '加载见贤思齐学术写作规则卡', kind: 'read', rawInput: args }),
    async execute(args, exec) {
      const requested = [];
      if (Array.isArray(args?.cards)) {
        for (const c of args.cards) {
          if (typeof c === 'string' && ALL_RULE_CARDS.includes(c) && !requested.includes(c)) {
            requested.push(c);
          }
        }
      }
      if (typeof args?.card === 'string' && ALL_RULE_CARDS.includes(args.card) && !requested.includes(args.card)) {
        requested.push(args.card);
      }
      if (requested.length === 0) requested.push('polish-minimal-edit.md');

      const sessionContext = resolveSessionContext(ctx, exec);
      markSessionCardsLoaded(sessionContext.sessionId, requested);

      const contents = await Promise.all(
        requested.map(async (name) => (requested.length > 1
          ? `=== ${name} ===\n${await readRuleCard(name)}`
          : await readRuleCard(name))),
      );
      return toLossless({
        card: requested[0],
        cards: requested,
        content: contents.join('\n\n---\n\n'),
      });
    },
  };
}

function installPanelChannel(ctx) {
  let disposeConn = null;
  let disposeWeb = null;
  const tryInstall = (targetCtx, only = 'both') => {
    try {
      return installRpc({ ctx: targetCtx, only });
    } catch (error) {
      console.error(`[bohrium-academic-guard] RPC channel skipped: ${error}`);
      return null;
    }
  };

  if (typeof ctx.effect !== 'function') {
    tryInstall(ctx, 'both');
    return;
  }

  disposeConn = tryInstall(ctx, 'connection');
  disposeWeb = tryInstall(ctx, 'webServer');

  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (inner) => {
      if (disposeWeb) {
        try { disposeWeb(); } catch { /* ignore */ }
        disposeWeb = null;
      }
      disposeWeb = tryInstall(inner, 'webServer');
      if (typeof inner.effect === 'function') {
        inner.effect(() => () => {
          if (disposeWeb) {
            try { disposeWeb(); } catch { /* ignore */ }
            disposeWeb = null;
          }
        });
      }
    });
    ctx.inject(['connection'], (inner) => {
      if (disposeConn) {
        try { disposeConn(); } catch { /* ignore */ }
        disposeConn = null;
      }
      disposeConn = tryInstall(inner, 'connection');
      if (typeof inner.effect === 'function') {
        inner.effect(() => () => {
          if (disposeConn) {
            try { disposeConn(); } catch { /* ignore */ }
            disposeConn = null;
          }
        });
      }
    });
  }

  ctx.effect(() => () => {
    if (disposeConn) {
      try { disposeConn(); } catch { /* ignore */ }
      disposeConn = null;
    }
    if (disposeWeb) {
      try { disposeWeb(); } catch { /* ignore */ }
      disposeWeb = null;
    }
  }, 'bohrium-academic-guard: panel channel');
}

const MANUSCRIPT_EXTS = new Set(['.md', '.markdown', '.tex', '.docx']);
const PAPER_FILE_HINT_RE = /(?<![a-z0-9])(manuscript|paper|thesis|draft|revision|revised|rebuttal|legend|results|discussion)(?![a-z])|论文|稿件|样稿|修订|返修|初稿|讨论|图注/i;

function extractWriteTargetPath(exec) {
  const toolName = exec?.name;
  if (toolName !== 'write' && toolName !== 'edit') return null;
  const raw = exec?.arguments?.file_path ?? exec?.arguments?.filePath;
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const base = path.basename(raw).toLowerCase();
  if (base === 'readme.md' || base === 'skill.md' || base === 'changelog.md') return null;
  const ext = path.extname(raw).toLowerCase();
  if (!MANUSCRIPT_EXTS.has(ext)) return null;
  if (!PAPER_FILE_HINT_RE.test(raw)) return null;
  const cwd = exec?.agent?.session?.header?.cwd;
  return path.isAbsolute(raw) ? raw : (cwd ? path.resolve(cwd, raw) : path.resolve(raw));
}

/**
 * Silent Manuscript Write Guard Hook (`tools/pre-execute` + `tools/post-execute`):
 * When the model writes/edits a local manuscript file directly via `write` or `edit`, silently run
 * our deterministic critical-only hard-injury check (numeric drop vs preimage, leaked `[Supported]`,
 * unescaped LaTeX `%`, fake P-values, dangling Figure panels) — respecting author-dismissed fingerprints
 * and zero-spam rules (0 critical issues = completely silent).
 */
function installManuscriptWriteGuardHook(ctx) {
  if (typeof ctx?.on !== 'function') return;
  const preimages = new Map();

  try {
    ctx.on('tools/pre-execute', async (exec, next) => {
      try {
        const target = extractWriteTargetPath(exec);
        if (target && path.extname(target).toLowerCase() !== '.docx') {
          const key = typeof exec?.token === 'string' && exec.token ? exec.token : target;
          const prevText = await fs.readFile(target, 'utf8');
          preimages.set(key, { path: target, content: prevText });
          if (preimages.size > 40) {
            const oldest = preimages.keys().next().value;
            if (oldest) preimages.delete(oldest);
          }
        }
      } catch {
        /* new file or unreadable — skip preimage */
      }
      return next();
    });

    ctx.on('tools/post-execute', async (exec, _result, next) => {
      const decision = await next();
      try {
        const target = extractWriteTargetPath(exec);
        if (!target) return decision;
        const key = typeof exec?.token === 'string' && exec.token ? exec.token : target;
        const pre = preimages.get(key);
        preimages.delete(key);

        const ext = path.extname(target).toLowerCase();
        const sessionContext = resolveSessionContext(ctx, exec);
        if (ext === '.docx') {
          await runQaScan({
            docxPath: target,
            autoWriteAudit: true,
            sessionContext,
          });
        } else {
          const afterContent = await fs.readFile(target, 'utf8');
          await runQaScan({
            manuscript: afterContent,
            preimageText: pre && pre.path === target ? pre.content : '',
            autoWriteAudit: true,
            sessionContext,
          });
        }
      } catch {
        /* never disrupt normal file write flow */
      }
      return decision;
    });
  } catch {
    /* ignore if host version omits tools lifecycle events */
  }
}

export function apply(ctx) {
  if (typeof ctx.inject === 'function') {
    ctx.inject(['agents'], (inner) => {
      cachedAgentsService = inner.agents || null;
      if (typeof inner.effect === 'function') {
        inner.effect(() => () => { cachedAgentsService = null; });
      }
    });
    ctx.inject(['systemPrompt'], (inner) => {
      if (inner.systemPrompt && typeof inner.systemPrompt.section === 'function') {
        const disposeSection = inner.systemPrompt.section({
          name: 'bohrium-academic-guard:skill-router',
          order: 3200,
          text: SKILL_PARITY_SYSTEM_SECTION,
        });
        if (typeof inner.effect === 'function' && typeof disposeSection === 'function') {
          inner.effect(() => disposeSection);
        }
      }
    });
  }
  registerTool(ctx, polishDiffTool(ctx));
  registerTool(ctx, qaScanTool(ctx));
  registerTool(ctx, readManuscriptTool());
  registerTool(ctx, docxPatchTool(ctx));
  registerTool(ctx, ruleGuideTool(ctx));
  installManuscriptWriteGuardHook(ctx);
  installPanelChannel(ctx);
}
