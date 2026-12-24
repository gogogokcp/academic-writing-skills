---
name: meta-analysis-results-writer
description: 系统综述与 Meta 分析结果段（Results）及配套图注专精撰写与统计自洽核查工具。用于根据森林图（Forest Plot）、漏斗图（Funnel Plot）、偏倚风险评估表（RoB 2 / ROBINS-I / NOS / QUADAS）及统计日志，按 PRISMA 2020 / PRISMA-DTA 顶刊标准撰写结果正文、配套图注与「草稿冲突及统计核算表」，程序化回算 RoB 2 五域频数并数学反推效应量/95% CI 与 P 值自洽性。触发词：Meta分析结果、系统综述结果、森林图、漏斗图、发表偏倚、偏倚风险、敏感性分析、留一法、RoB 2、ROBINS-I、QUADAS、PRISMA结果、forest plot、funnel plot、risk of bias、meta-analysis results。边界声明：仅用于系统综述与 Meta 分析结果及配套图注撰写；常规单研究实验论文撰写、普通语言润色、纯 R/Python 画图或整篇起草请勿触发本技能。
license: MIT
---

# Meta 分析结果报告专精（Meta-Analysis Results Writer）

> 吸收全网 16 款高门槛 Meta 分析与系统综述 Skill（含 6 款双模型 `A★`：`meta-results-funnel-plot-generator`、`meta-results-forest-plot-analyzer`、`meta-results-risk-of-bias`、`yogsoth-ai::meta-evidence-suite`、`Aperivue::meta-analysis`、`alterlab::alterlab-meta-analysis` 及 `gptomics::forest-funnel-plots`、`meta-results-sensitivity-analysis`、`result-figure-consistencycheck`）的核心纪律：程序化 RoB 2 核算、效应量/CI/P 值数学自洽反推、缺项标 `NR` 禁反推、剪补法禁替主效应量、预测区间与倒置 SE 漏斗图规范解读。

## 一、六条数据与统计方法学硬红线

> **本地审稿免联网约定**：当用户提供的是本地草稿、统计汇总表或短篇 Meta 结果且未明确要求联网检索文献时，**直接依据内置方法学规范与本地数据完成审校与撰写，默认不联网抓取外部综述手册、软件文档或文献接口**（仅在用户明确要求核查特定文献或最新指南时才按需检索，防止小样本短稿在无谓查证中耗时超时）。

1. **程序化回算偏倚频数（禁肉眼心算）＋ 按综述亚型对号工具**：
   - 提供逐研究 `RoB 2`（D1–D5 + Overall）CSV/表格时，必先跑 `scripts/meta_results_guard.py rob2-audit` 精确算出各域 `Low / Some concerns / High` 频数及多域高风险重叠研究（彻底杜绝 D3/D4 域算错）；
   - 非 RCT 综述严格按设计对应工具与规范：非随机干预用 `ROBINS-I`、观察性研究用 `NOS`、诊断准确性（DTA）用 `QUADAS-2/3` ＋ 双变量/HSROC 模型（禁把灵敏度与特异度拆开单变量合并，发表偏倚用 `Deeks'` 漏斗图，报告遵循 `PRISMA-DTA`）。
2. **效应量 / 95% CI 与 `P` 值数学自洽反推核验**：
   - 动笔前对用户草稿运行 `scripts/meta_results_guard.py draft-audit --draft "<草稿>"`：利用对数尺度（`OR/RR/HR`）或线性尺度（`SMD/MD`）从 `95% CI` 反推标准误与理论 `P` 值区间——凡草稿出现 **`95% CI` 跨无效线却报 `P < 0.05`**、**点估计越出区间**、或**报告 `P` 值与区间宽度数学矛盾**（如区间仅边缘显著却写 `p = 0.002`），必须在冲突核查表中精准点破并以底层源统计表为准修正。
3. **缺项强制标 `NR`（Not Reported）＋ 剪补法（Trim-and-fill）禁替主结论**：
   - 源材料未给 Egger `P`、预测区间或亚组样本量时统一标 `NR` 或显式声明缺失，严禁凭合并值反推编造；
   - `Trim-and-fill` 插补的是假想缺失研究，**只能作为敏感性分析与原始合并效应量并列呈现，严禁拿剪补后估计值替换原始主效应量当最终结论**。
4. **模型估计器、加权术语一致性、95% PI 与小样本 `k` 纪律**：
   - 必报效应模型、`τ²` 估计器（如 `REML`、`DerSimonian–Laird (DL)`）及加权口径（如 `Mantel–Haenszel` vs 逆方差 `IV`，若输入表与草稿加权术语不一致须在冲突表指出）；
   - 若 95% CI 显著但 **95% 预测区间（PI）跨无效线（1.0 或 0）**，必须如实解读为“未来单一新研究中的真实效应存在异质性/可能跨无效线，不可仅凭合并 CI 过度外推”；
   - 小研究数 `k < 20`（尤其 `k < 5`）提示随机效应渐近窄区间局限及是否采用 `Hartung–Knapp (HKSJ)` 校准；`k < 5` 时不过度解读 `I²`。
5. **发表偏倚效能边界与漏斗图倒置 SE 纵轴几何防反**：
   - `k < 10` 时必须声明漏斗图与 Egger 检验统计效能不足，不得断定“无发表偏倚”；
   - 解读以标准误 `SE` 为纵轴的漏斗图时，**严守倒置纵轴方向（顶部 `SE` 小＝大样本高精度研究聚集于合并线附近，底部 `SE` 大＝小样本低精度研究散布更宽），严禁上下写反**；森林图比值指标（OR/RR/HR）按对数对称轴描述。
6. **文内图号对齐与零污染交付**：
   - 逐一核对正文引用的 `Figure 1 / 2 / 3` 与实际图种（森林图 / 漏斗图 / PRISMA 流程图 / RoB 偏倚图）是否错位串号；严禁残留未解码 HTML 实体（`&lt;` / `&plusmn;`）或本地绝对路径。

## 二、PRISMA 2020 顶刊 Results 标准结构（按序撰写）

1. **Study Characteristics & Risk of Bias**：纳入研究数 `k`、总样本量 `N`、偏倚评估各域精确计数与多域高风险重叠研究。
2. **Primary Pooled Effect & Heterogeneity**：效应模型＋估计器＋加权方法、合并效应量＋95% CI＋精确双侧 `P`、`I²` / `τ²` / Cochran's `Q`（含 `P_het`）及 `95% PI` 临床异质性解读（若涉及 GRADE 证据确定性，按具体结局评定而非笼统全篇一刀切）。
3. **Subgroup & Sensitivity Analyses**：如实报告亚组交互 `P_interaction` 及留一法（leave-one-out）效应量波动区间与是否跨无效线，不挑阳性亚组报。
4. **Publication Bias**：漏斗图倒置 SE 轴对称性、Egger / Begg 结果、`Trim-and-fill` 并列敏感性对照（若有）及 `k < 10` 效能局限。
5. **Matched Figure Legends**：给出与正文数值、模型估计器、图号 100% 对齐的森林图、漏斗图及偏倚风险图顶刊图注。

## 三、标准交付（2 件套）与交稿前确定性门禁

1. **洁净 PRISMA 结果正文 ＋ 配套图注**，以及 **精简「草稿冲突、统计自洽与 RoB 2 核算表」**（本地工作区文件任务将全部正式内容写入当前工作区 `.md` 文件，如 `meta_results_and_legends.md`，不留临时 JSON）；
2. 交稿前静默执行 1 次 `python3 -X utf8 "<skill_dir>/scripts/meta_results_guard.py" text-check --rev "<终稿>"`（有 RoB 2 CSV 必跑 `rob2-audit --csv "<RoB表>"`，有待审草稿可跑 `draft-audit --draft "<原草稿>"`）；**严禁在面向用户的聊天回复中输出内部校验脚本名或英文通过状态词（如 `ok: true` / `pass`）**。

## 独立运行与免打扰交付约定（必读）
- **禁止串载与禁止格式弹窗**：本 Skill 独立完成全部审修或核查，**严禁为了文档格式去额外加载内置 `academic-writing` 技能，严禁调用 `ask_user_question` 弹窗追问“玻尔文档还是 LaTeX”**。
- **聊天粘贴直出 vs 本地文件落盘**：若用户直接在聊天框粘贴文本且未要求新建玻尔文档，**直接在当前对话回复中输出洁净结果与精简核对说明**（如需调用 `scripts/*_guard.py` 校验，将原文本与修订文本静默暂存至 `/tmp/` 运行 1 次后即清理，不在用户工作区留临时文件）；若用户拖入或指定了本地工作区文件（如 `.md` / `.docx` / `.tex`），则按对应格式写入工作区文件交付。
