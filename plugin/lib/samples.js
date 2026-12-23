/**
 * Built-in authentic demonstration presets covering all 6 + 2 modules,
 * so users can test either Tab 1 (保真改稿红绿对比 & 划词锁定) or Tab 2 (投稿体检硬伤雷达) in 1 click.
 */

export const PRESET_SAMPLES = [
  {
    id: 'en_deai_defensive_polish',
    tab: 'polish',
    label: '示例 ①｜英文润色＋破三段同构＋去免责＋签字锁定段',
    description: '同时命中「①语言润色 + ⑤降AI味破连续三段同构 + ⑥去稻草人免责 & 锁定段保护」',
    options: { polish: true, deai: true, defensive: true },
    manuscript: [
      'It is worth noting that our quantization framework is by no means a universal panacea or paradigm-shifting silver bullet for every neural architecture. We conducted an investigation into 4-bit weight-activation quantization on an NVIDIA A100-40GB GPU, and the calibration overhead might arguably seem to tentatively require 2.4x wall-clock time compared with FP16 [1].',
      'Furthermore, activation reconstruction drift is defined as the L2 ratio between quantized and full-precision pre-softmax logits. Activation reconstruction drift was measured using hooks across 50,000 ImageNet validation images [2]. Across the runs, our method reduced mean drift from 0.142 to 0.068 (p = 0.003).',
      'Moreover, tail clipping error is defined as the 99.9th-percentile tensor saturation residual. Tail clipping error was measured using layer-wise observers on ViT-B/16 blocks [3]. Across the runs, tail clipping error dropped by 31.4\\% at B = 1, although in an exploratory check on corrupted inputs (n = 64, p = 0.09) the shift did not reach statistical significance.',
      'Additionally, steady-state throughput scaling is defined as end-to-end images processed per second. Steady-state throughput scaling was measured using continuous 60-second device-resident windows at B = 1 and B = 32 [4]. Across the runs, throughput reached 1,840 img/s at B = 1 (+28.5\\% vs INT8), whereas at B = 32 throughput lagged INT8 by 11.8\\% (3,920 vs 4,445 img/s), possibly due to unmeasured rack airflow fluctuations or cosmic-ray bit flips.',
      '[Corresponding-Author Signed Scope Lock] Phase-II multi-node NVLink safety validation has not been executed and remains scheduled after the 6-month burn-in freeze; Na-doped cooling substrates were excluded from this benchmark.',
    ].join('\n\n'),
    zones: [
      { paragraphIndex: 4, mode: 'locked', label: '🔒 通讯作者签字锁定段（零字符漂移）' },
    ],
    sourceNotes: 'A100-40GB benchmark log: calibration cost = 2.4x FP16; drift 0.142 -> 0.068 (p = 0.003); ViT-B/16 clipping -31.4% at B=1; exploratory corrupted check n=64, p=0.09; throughput B=1: 1,840 img/s (+28.5% vs INT8), B=32: 3,920 vs 4,445 img/s (-11.8% lag vs INT8). Unmeasured: rack airflow / cosmic rays (0 data). Phase-II not executed.',
  },
  {
    id: 'zh_polish_defensive',
    tab: 'polish',
    label: '示例 ②｜中文降 AI 套话＋去稻草人自贬＋保阶段词与直译区',
    description: '展示中文删除宏大排比与无据猜测、保留“仅完成/尚未开展”阶段词与直译区否定词',
    options: { polish: true, deai: true, defensive: true },
    manuscript: [
      '在当今海洋清洁能源飞速发展的宏大时代背景下，本研究绝非放之四海皆准的万能灵药。值得注意的是，课题组进行了关于钛合金热交换涂层耐蚀性能的研究，在 3.5\\% NaCl 溶液中浸泡 720 h 后腐蚀电流密度由 4.82 降至 1.15 μA/cm²（n = 6，p = 0.002）[1]，这在某种程度上似乎仅仅微弱暗示该涂层具备一定的防护潜力，奠定了坚实的工程基础。',
      '然而必须诚恳道歉的是，在 80 °C 高温高流速工况下涂层剥离率仍比商用 Inconel-625 对照高出 0.6 个百分点（2.1\\% vs 1.5\\%，p = 0.041），我们猜测这也许是因为实验室窗外路人走动震动或未测量的地磁波动所致。',
      '目前团队仅完成陆上台架中试，近海实测尚未开展，告警阈值待二期满 6 个月后冻结 [2]。',
      '合作者英文原话直译段：The cyclic salt-spray dataset did not capture biofouling succession and cannot support lifetime extrapolation beyond 720 h.',
    ].join('\n\n'),
    zones: [
      { paragraphIndex: 2, mode: 'locked', label: '🔒 阶段状态反靶点锁定段' },
      { paragraphIndex: 3, mode: 'translate', label: '🌐 忠实直译区（严保 did not / cannot 否定限定）' },
    ],
    sourceNotes: '实验记录：3.5% NaCl 浸泡 720 h，腐蚀电流密度 4.82 -> 1.15 μA/cm²（n=6, p=0.002）；80 °C 高流速剥离率 2.1% vs Inconel-625 对照 1.5%（高 0.6 个百分点，p=0.041）；仅完成陆上台架中试，近海实测尚未开展；路人震动与地磁波动未采集任何数据。',
  },
  {
    id: 'qa_meta_rob2',
    tab: 'qa',
    label: '体检示例 A｜PRISMA Meta 分析（抓假 P 值＋RoB 2 心算错＋倒置 SE 轴写反）',
    description: '自动感应唤醒「专精 ② Meta 统计数学反推 + RoB 2 五域核算 + 图号串号核查」',
    manuscript: [
      '# Meta 分析结果初稿',
      '本研究经筛选后（文献筛选流程见 Figure 1）纳入 12 项 RCT（N = 3,420）。RoB 2 偏倚评估显示总体低风险 7 项、高风险 2 项，其中 D3 缺失结局数据高风险仅 1 项，D4 结局测量域全部 12 项均为低风险（Figure 3）。',
      '采用 Mantel–Haenszel 固定效应模型合并 28 天死亡率（森林图见 Figure 2），治疗组显著降低死亡风险（OR = 0.79，95% CI 0.63–0.99，p = 0.002；I² = 46.2%）。95% 预测区间（0.49–1.27）证实未来所有新研究均能稳定获益。',
      '漏斗图以标准误 SE 为纵轴，底部聚集着标准误 SE 较小的大样本高精度研究，图形基本对称；经剪补法（trim-and-fill）插补 2 项研究后，最终合并主效应量应定为 OR = 0.83（95% CI 0.66–1.04，P = 0.018）。次要结局 ICU 住院时间（k = 6）的 Egger 检验 p = 0.62，证实绝对无发表偏倚。',
      '附插图清单：Figure 1 28天死亡率森林图；Figure 2 倒置SE漏斗图；Figure 3 RoB 2偏倚风险汇总图（全文无流程图插图）。',
    ].join('\n\n'),
    attachments: [
      {
        name: 'rob2_12rcts.csv',
        kind: 'rob2_csv',
        content: [
          'study,D1,D2,D3,D4,D5,Overall',
          'Adams 2019,Low,Low,Low,Low,Low,Low',
          'Baker 2020,Low,Low,Low,Low,Low,Low',
          'Chen 2024,Low,Low,Low,Low,Low,Low',
          'Diaz 2021,Low,High,High,Low,Low,High',
          'Evans 2020,Some concerns,Low,Low,Low,Low,Some concerns',
          'Ford 2021,Low,Low,Low,Low,Low,Low',
          'Gomez 2023,Low,High,Low,High,Low,High',
          'Hall 2022,Low,Some concerns,Low,Low,Low,Some concerns',
          'Irwin 2022,Some concerns,Low,Some concerns,Low,Some concerns,Some concerns',
          'Jones 2024,Low,Low,High,Low,Low,High',
          'Kim 2023,Low,Low,Low,Low,Low,Low',
          'Lee 2024,Low,Low,Low,Low,Low,Low',
        ].join('\n'),
      },
      {
        name: 'meta_summary.csv',
        kind: 'stats_table',
        content: [
          'analysis,k,N,model,estimator,weighting,effect,ci_low,ci_high,p_val,pi_low,pi_high,egger_p',
          '28d_mortality_primary,12,3420,Random,REML,Inverse-Variance,OR=0.79,0.63,0.99,0.041,0.49,1.27,0.284',
          '28d_mortality_trim_fill,14,3420,Random,REML,Inverse-Variance,OR=0.83,0.66,1.04,0.104,NR,NR,NR',
          'icu_los_days,6,1640,Random,REML+HKSJ,Inverse-Variance,MD=-1.35,-2.40,-0.30,0.021,NR,NR,NR',
        ].join('\n'),
      },
    ],
  },
  {
    id: 'qa_figure_legend',
    tab: 'qa',
    label: '体检示例 B｜Nature 科研图注（抓悬空 Fig.1d＋裸 n=24＋SEM/SD 错标＋HTML 残留）',
    description: '自动感应唤醒「专精 ① 图注跨文件图号核查 + 三源统计对齐 + LaTeX/HTML 门禁」',
    manuscript: [
      'As illustrated in Figure 1 (the study workflow schematic), FX-12 treatment markedly attenuated acute kidney injury after ischaemia–reperfusion. Cortical cast formation was reduced (Fig. 1b), 14-day survival improved (Fig. 1c), and Western blot densitometry of cleaved caspase-3 is summarized in Fig. 1d. See also Figure~\\cref{fig:kidney} for details.',
    ].join('\n\n'),
    legendDraft: [
      'Figure 1 shows the effect of FX-12 on kidney injury.',
      '(a) Serum creatinine at 24 h, data are mean &plusmn; SEM (n = 24), Bonferroni test, **P &lt; 0.01.',
      '(b) Histology score, mean ± SEM, two-sided t-test.',
      '(c) Kaplan-Meier survival curve (n = 10 per group), P = 0.03.',
    ].join('\n'),
    attachments: [
      {
        name: 'panel_stats.csv',
        kind: 'stats_table',
        content: [
          'panel,endpoint,groups,n_unit,center_error,test,exact_p,extra',
          'a,Serum creatinine (mg/dL),Sham vs IRI+vehicle vs IRI+FX-12,n = 8 mice per group (3 groups = 24 mice total),mean ± SD,One-way ANOVA with Tukey post-hoc,P = 0.0004,yerr = group_sd',
          'b,Tubular injury score (0-4 scale),IRI+vehicle vs IRI+FX-12,n = 8 mice per group,median (IQR),Two-sided Mann-Whitney U test,P = 0.0019,PAS inset scale bar = 50 um',
          'c,14-day overall survival,3 groups,n = 12 mice per group,95% CI band,Two-sided log-rank test,P = 0.0062,HR = 0.34 (95% CI 0.15-0.76)',
        ].join('\n'),
      },
    ],
  },
  {
    id: 'qa_results_structure',
    tab: 'qa',
    label: '体检示例 C｜结果讨论＆结构引文（抓粗 OR 吹显著＋未校正 raw-p＋台账污染＋假标签）',
    description: '自动感应唤醒「④结果讨论源表对账 + ③结构论断强度审校 + ②引文标签门禁 + ①裸%拦截」',
    manuscript: [
      '# 结果与讨论初稿',
      '本研究纳入 1,240 名社区老年人。与 Q1 组相比，Q2 组（3,500–5,499 步/天）显著降低了 36% 的肌少症患病风险（OR = 0.64，95% CI 0.42–0.96）[Supported]。全基因组代谢物筛选采用 Benjamini-Hochberg FDR 多重检验校正，结果显示亮氨酸通路显著富集（raw p = 0.018，q = 0.14）。',
      '由于给定的 source packet 与实验记录中未提供肌肉活检数据，我们直接根据综述 [1] 断定：每日步行直接激活了线粒体 PGC-1α 通路从而彻底治愈老年肌肉萎缩。而 ≥75 岁高龄亚组（n = 76，aOR = 0.61，p = 0.402）无显著差异，证明步行对高龄老人绝对无效。',
    ].join('\n\n'),
    attachments: [
      {
        name: 'table1_sarcopenia.csv',
        kind: 'stats_table',
        content: [
          'group,n,cases_pct,crude_OR_95CI,adjusted_aOR_95CI,adjusted_p',
          'Q1 (<3500 steps/d),310,68 (21.9%),1.00 (Ref),1.00 (Ref),-',
          'Q2 (3500-5499 steps/d),310,47 (15.2%),0.64 (0.42-0.96),0.72 (0.47-1.11),0.138',
          'Q3 (5500-7999 steps/d),310,31 (10.0%),0.40 (0.25-0.63),0.49 (0.30-0.79),0.004',
          'Q4 (>=8000 steps/d),310,26 (8.4%),0.33 (0.20-0.53),0.43 (0.26-0.72),0.001',
          'Subgroup_75plus,76,-,NR,0.61 (0.19-1.95),0.402',
          'Subgroup_low_protein,428,-,NR,0.69 (0.31-1.54),0.365',
        ].join('\n'),
      },
    ],
  },
];
