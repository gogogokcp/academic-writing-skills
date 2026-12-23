---
name: scientific-figure-legend
description: 科研论文图注（Figure Legend）专精撰写与图文/图号一致性核查工具。用于根据实验图表、子图说明、统计日志、绘图代码或正文草稿，按 Nature / Science / Cell / JAMA 等顶刊标准撰写完整自洽的中英文 Figure Legend，核查文内 Figure 引用错位并输出「图文与图号冲突核查表」。触发词：科研图注、写图注、Figure legend、Nature图注、子图说明、图表注释、图文一致性、figure caption、figure reference check。边界声明：仅用于科研论文插图图注撰写与图文/图号一致性核查；普通正文润色、专利附图说明、纯绘图脚本生成或整篇论文起草请勿触发本技能。
license: MIT
---

# 科研图注专精（Scientific Figure Legend）

> 吸收全网 12 款高门槛科研图注 Skill（含 7 款双模型 `A★`：`figure-legend-gen`、`figure-legend-writer`、`figure-reference-checker`、`polish-tables-figures`、`figure-captions`、`graph-interpretation`、`alterlab-figure-qa` 及 `paper-explain-figures`、`result-figure-consistencycheck`）精华的「三源真值定界 + 七段式自洽契约 + 文内图号对齐 + 冲突核查表」单程极速流水线。

## 一、三源真值定界与 7 类冲突全扫（先核查，后下笔）

1. **三源真值优先级与缺图诚实回退**：
   - 同时提供原始数据表/绘图脚本、图像与作者草稿说明时，严格按 **原始数据表/绘图代码 ＞ 图像视觉 ＞ 作者草稿描述** 定真值（作者草稿常有笔误，严禁顺着草稿错写）；
   - 若**缺少原始图像文件**仅提供数据表/文字说明，显式声明「基于提供数据/描述撰写（未见原图）」，**严禁凭空猜测图内颜色、坐标刻度或未给出的样本量**。
2. **优先清点草稿与源材料的 7 类高频冲突**：
   - **① 文内 Figure 引用错位与悬空图号**：附带正文草稿时，逐处核查正文引用的 `Figure X / Fig. Xa / 图 X` 与实际图内容及子图字母是否一一对应（严防把森林图/生存曲线误引为流程图，或引用不存在的子图；LaTeX 稿额外排查 `Figure~\cref` 双重前缀与 `\label` 置于 `\caption` 前的绑错）；
   - **② 样本量 `n` 冲突或计数客体含糊**：严禁只写裸 `n = 6`，必须写明 `n` 数的具体客体与重复层级（如 `n = 6 mice per group` 或 `3 independent biological replicates`，防伪重复）；
   - **③ 误差棒口径错标或漏标**（SD vs SEM vs IQR vs 95% CI）；
   - **④ 跨处统计检验与加权术语微差**（如一处写 Mantel–Haenszel、另一处写逆方差加权 IV，或漏报双侧/多重比较校正）；
   - **⑤ 显著性星号（`* / ** / ***`）阈值缺失或与精确 `P` 值矛盾**；
   - **⑥ 子图编号（a/b/c）错位或旧版残留**；
   - **⑦ 非常规坐标轴方向误读**（漏斗图倒置标准误 `SE` 纵轴须明示“顶部 `SE` 小代表大样本高精度研究、底部 `SE` 大代表小样本研究”，比率指标对数轴与非零截断轴如实标明）。

## 二、七段式顶刊图注契约（公共方法只写一次，缺项标 `[AUTHOR TO CONFIRM]`）

1. **Declarative Title（结论式粗体标题）**：一句话点明整张图核心发现（≤ 20 英文词，禁写“Figure 1 shows...”空话）。
2. **Panel-by-Panel Description（逐子图说明）**：按 **a, b, c...** 顺序交代实验对象、比较组、坐标轴单位与核心趋势（多子图共用条件合并声明一次，总篇幅匹配信息密度、不机械复读正文所有数字；生存曲线 KM 必含中位生存/HR/log-rank *P*，显微图必含标尺与箭头指代，机制示意图区分实测结论与假说示意）。
3. **Sample Size & Replication（样本量与重复层级）**：标清各组 `n` 的计数单位及独立生物/技术重复次数。
4. **Center & Error Bars（中心值与误差棒定义）**：明确柱/点/带代表 mean 或 median，误差棒代表 SD、SEM、IQR 或 95% CI。
5. **Statistical Tests & Thresholds（统计检验与星号阈值）**：写清检验名称、加权/校正方法及 `*P < 0.05, **P < 0.01, ***P < 0.001, ns = not significant`（或精确 *P* 值）。
6. **Scale Bars / Axis & Visual Cues（标尺、特殊坐标轴与视觉编码）**：仅在材料给出时写明标尺长度、色标单位、点线符号及对数/倒置轴说明。
7. **Abbreviations（缩写展开）**：按图注首次出现顺序展开所有非通用缩写，确保读者不看正文也能独立读懂（Self-contained）。

## 三、标准交付（2 件套）与交稿前确定性门禁

1. **可直接投稿的洁净图注**（英文默认斜体 *P* / *n* 规范；指定中文时输出中文顶刊规范；本地工作区任务将图注与核查表完整写入当前工作区 `.md` 文件，严禁残留未解码 HTML 实体如 `&lt;` / `&plusmn;` 或本地绝对路径）；
2. **精简「图文与图号冲突核查表」**（逐项列出数据、统计术语、坐标轴、子图及正文 Figure 引用错位与待确认项；无冲突则明确写“0 冲突”）；
3. 交稿前静默执行 1 次 `python3 -X utf8 "<skill_dir>/scripts/legend_guard.py" --legend "<图注文件>"`（若提供正文草稿则追加 `--manuscript "<正文草稿>"`），确认全部硬检通过。

## 独立运行与免打扰交付约定（必读）
- **禁止串载与禁止格式弹窗**：本 Skill 独立完成全部审修或核查，**严禁为了文档格式去额外加载内置 `academic-writing` 技能，严禁调用 `ask_user_question` 弹窗追问“玻尔文档还是 LaTeX”**。
- **聊天粘贴直出 vs 本地文件落盘**：若用户直接在聊天框粘贴文本且未要求新建玻尔文档，**直接在当前对话回复中输出洁净结果与精简核对说明**（如需调用 `scripts/*_guard.py` 校验，将原文本与修订文本静默暂存至 `/tmp/` 运行 1 次后即清理，不在用户工作区留临时文件）；若用户拖入或指定了本地工作区文件（如 `.md` / `.docx` / `.tex`），则按对应格式写入工作区文件交付。
