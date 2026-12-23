# Natural Academic Prose & Cross-Paragraph Restructuring

For drafting, localized rewriting, or full-section de-templating of English and Chinese research manuscripts. Eliminate empty AI framing and repetitive paragraph skeletons while preserving every quantitative fact, technical term, citation attribution, study-stage qualifier, and evidence boundary.

## Scope & Mode Adaptation

- **Respect the authorized edit boundary**: When asked to revise specific highlighted/numbered passages, keep unmarked or locked passages verbatim. When revising a multi-paragraph section, also vary repetitive cross-paragraph templates.
- **Honor author or target-journal samples**: When an author sample or journal exemplar is supplied, let its syntactic rhythm and punctuation habits override generic punctuation bans while keeping all facts bound to the current manuscript.
- **Leave already clear passages intact**: If a passage is already concise, direct, and accurately states operational or study-stage boundaries, keep it unchanged (and note "already concise and accurate; retained verbatim" if an edit log is requested). Never soften precise stage verbs just to make edits visible.

## Core Revision Rules (Separate Fidelity from Slop Removal)

1. **Zero-tolerance anchor fidelity**:
   - Preserve all numbers, sample sizes (`n`), units, statistical results (effect sizes, CIs, `p`-values), equations, LaTeX macros/escaped `\%`, chemical symbols (`Na`), citation markers `[n]`, and source-scale attributions.
   - **Lock study-stage and tentative qualifiers**: Explicitly preserve `exploratory`, `planned`, `not executed`, `pilot`, `only completed bench testing`, and `pending Phase II` qualifiers. Never upgrade planned work to completed or drop `exploratory` when tightening prose.
2. **Strip zero-information shells without substituting milder clichés**:
   - Remove grandiloquentthroat-clearing, `It is worth noting that`, mechanical paragraph-opening chains (`Furthermore,` / `Moreover,` / `Additionally,`), duplicate restatements of the same numerical delta, and slogan-like endings or parenthetical disclaimers.
   - **Never replace bold hype with soft boilerplate**: State the concrete object, condition, and finding directly instead of inserting filler like "is an important research direction with theoretical and practical value" or "lays a solid foundation."
   - Compress stacked pseudo-hedges (`might arguably seem to tentatively suggest`) into a single verb calibrated to the evidence (`reduced`, `increased`, or a single `may` / `suggests` for exploratory/non-significant findings). Shrink overclaimed universal generalizations back to the actual tested system and regime.
3. **Cross-paragraph skeleton restructuring**:
   - Read consecutive parallel paragraphs in the same section together (e.g., multiple metric definitions, scales, or parallel experimental readouts). When they repeat an identical sentence skeleton (such as `X is defined as... X was measured using... Across the runs...`), **vary their entry points and internal clause order using ONLY information already present in the text** (e.g., open one with the construct definition, another with the measurement setup/window, and another with the operating regime), adding zero invented facts.
   - **Keep dependent step numbering**: Preserve numbered sequential procedures (`1 -> 2 -> 3`) whose execution order matters, as well as user-mandated lookup lists.
4. **True-contrast test**:
   - Before removing `not A, but B` or `rather than`, check whether deleting the negative half blurs a measurement boundary or comparison baseline. Keep substantive scientific distinctions; merge purely rhetorical contrasts.

## Delivery & Single-Pass Deterministic Check

- Deliver clean prose directly when only text is requested; provide a clean replacement text plus a concise fidelity table when verification notes are requested. **Never leave temporary `.json` files in the workspace or mention internal script names, validation logs, or input file paths inside manuscript prose.**
- When writing local files, run at most one silent check (`python3 "<academic_writing_dir>/scripts/deai_guard.py" fidelity-check --source "<src>" --revised "<rev>"`), fix any `hard_issues` once, and deliver without multi-round audit loops.

## Paired English Examples (Revise vs. Keep)

- **Empty lead-in & stacked hedges (Revise)**: *"It is worth noting that in an exploratory check (n = 64, p = 0.09), the filter might arguably seem to tentatively show a slight shift."* → *"In an exploratory check (n = 64, p = 0.09), the filter showed a non-significant shift."* (`exploratory`, `n = 64`, and `p = 0.09` survive intact.)
- **Isomorphic parallel metric paragraphs (Revise)**: Three paragraphs all opening *"Furthermore/Moreover/Additionally, <Metric> is defined as... <Metric> was measured using..."* → Keep paragraph 1 opening with the metric definition; open paragraph 2 with the instrumentation/sampling hook (*"Using pre-softmax classifier hooks across the 50,000 validation images [3], we quantified activation reconstruction drift as..."*); open paragraph 3 with the profiling window and batch regime (*"Over continuous 60-second device-resident windows at B = 1 and B = 32 [4], steady-state throughput scaling..."*).
- **Dependent procedural steps & substantive contrast (Keep)**: *"1. Collect activation ranges... 2. Solve group clipping thresholds... 3. Pack 4-bit weights..."* and *"The assay measures relative mRNA abundance rather than enzymatic activity."* → **Keep numbering and contrast intact.**
