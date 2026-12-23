# Academic Writing Skills & Visual Guard Plugin

面向中英文学术论文写作、保真润色与投稿前统计/图表硬伤核查的工具集。本仓库同时提供两套同源组件，共享同一套写作规则与 Python 确定性校验脚本：

- **`skills/`（8 个独立原子 Skill）**：按具体写作与审稿场景拆分，可按需单独安装或组合加载，适用于玻尔科学空间、Claude Code、Cursor、Codex、Antigravity 等支持 `SKILL.md` 的环境。
- **`plugin/`（可视化审修与投稿体检插件 `v0.6.6`）**：面向玻尔科学空间与 DeepSeek Harness 的可视化插件，将上述 8 个场景集成为「红绿逐段对比改稿卡」与「投稿硬伤划线定位卡」，支持逐处采纳/拒绝、左右分栏联动及 Word `.docx` 保留加粗/斜体/高亮/公式无损回写。

---

## 8 个独立 Skill 一览

| 序号 | Skill 目录 | 适用场景与核心作用 | 确定性校验脚本 | 单包直接下载（适合玻尔导入） |
| :--- | :--- | :--- | :--- | :--- |
| 01 | [`academic-language-polish`](skills/academic-language-polish) | **中英文最小改动学术润色**：分轻/中/重三档修正语法、时态与中式英语，严禁篡改统计数值、LaTeX 公式、化学元素大小写与文献引用标签 | `polish_guard.py` | [`academic-language-polish.zip`](releases/single-skills/academic-language-polish.zip) |
| 02 | [`academic-deai-polish`](skills/academic-deai-polish) | **降 AI 味与涂黄高亮判别**：清理零信息衔接套话、打破连续三段同构句式；支持对 Word 涂黄句子逐句判定「修改/保留」，保护实验阶段限定词与综述科学假说 | `deai_guard.py` | [`academic-deai-polish.zip`](releases/single-skills/academic-deai-polish.zip) |
| 03 | [`academic-reduce-hedging`](skills/academic-reduce-hedging) | **去冗余防御性写作与分区锁定**：清理空洞铺垫壳、双重弱化与稻草人免责句，保留合理证据边界与综述机制假说，支持指定锁定段落一字不动 | `defensive_guard.py` | [`academic-reduce-hedging.zip`](releases/single-skills/academic-reduce-hedging.zip) |
| 04 | [`academic-results-discussion`](skills/academic-results-discussion) | **实验结果与讨论规范撰写**：约束 Results 纯客观报数不掺文献讨论，拦截多重检验未校正 `raw p` 假显著，检查源表数据行遗漏并构建 Discussion 论证闭环 | `results_guard.py` | [`academic-results-discussion.zip`](releases/single-skills/academic-results-discussion.zip) |
| 05 | [`academic-evidence-grounded`](skills/academic-evidence-grounded) | **文献证据驱动写作与引证核验**：核对正文结论与所给文献摘要/数据证据是否匹配，严禁捏造未提供的 DOI、作者年份或文献编号 | `evidence_guard.py` | [`academic-evidence-grounded.zip`](releases/single-skills/academic-evidence-grounded.zip) |
| 06 | [`academic-structure-review`](skills/academic-structure-review) | **论文结构与论证逻辑审校**：抽取逆向段落大纲，从审稿人视角排查跨段逻辑断层、主旨漂移与首尾承诺脱节，给出衔接改写建议 | `structure_guard.py` | [`academic-structure-review.zip`](releases/single-skills/academic-structure-review.zip) |
| 07 | [`scientific-figure-legend`](skills/scientific-figure-legend) | **科研图注撰写与核查**：按顶刊图注规范核查标题、子图标签、精确样本量 `n`、生物学/技术重复层级、误差棒定义（SD/SEM/CI）及统计检验阈值 | `legend_guard.py` | [`scientific-figure-legend.zip`](releases/single-skills/scientific-figure-legend.zip) |
| 08 | [`meta-analysis-results-writer`](skills/meta-analysis-results-writer) | **Meta 分析结果撰写与数理核查**：遵循 PRISMA 2020 规范，基于效应量与 95% CI 反推排查假 P 值，校验 RoB 2 偏倚汇总、预测区间（PI）、剪补法主结论及倒置标准误漏斗图方向 | `meta_results_guard.py` | [`meta-analysis-results-writer.zip`](releases/single-skills/meta-analysis-results-writer.zip) |

---

## 快速安装与使用

### 方式一：命令行按需安装 Skill（Claude Code / Cursor / Codex / Antigravity 等）

使用 `skills` CLI 可交互勾选安装全部或某几个独立 Skill：

```bash
# 交互式选择安装全部或指定 Skill
npx skills add gogogokcp/academic-writing-skills

# 或仅安装某一个指定 Skill（例如降 AI 味）
npx skills add gogogokcp/academic-writing-skills --skill academic-deai-polish
```

也可以直接克隆仓库，把需要的子文件夹复制到本地 `skills` 目录：

```bash
git clone https://github.com/gogogokcp/academic-writing-skills.git
mkdir -p ~/.agents/skills
cp -R academic-writing-skills/skills/* ~/.agents/skills/
```

> 注：各 Skill 内的 `scripts/*_guard.py` 仅依赖 Python 3 标准库（已内置 Windows UTF-8 编码兼容），无需额外安装第三方 Python 依赖。

### 方式二：在玻尔科学空间导入独立 Skill

1. 若只需单个功能：直接点击上方表格右侧对应的单包 `.zip` 下载，在玻尔科学空间 `Skills` 管理面板导入该压缩包即可。
2. 若需一次拿齐 8 个独立文件夹：下载 [`releases/academic-writing-8-skills.zip`](releases/academic-writing-8-skills.zip)，解压后按需拖入对应文件夹。

### 方式三：安装可视化对比与投稿体检插件（玻尔科学空间 / DeepSeek Harness）

如果你希望直接在对话界面里看到**红绿增删对比卡片**、**原稿问题划线定位**并逐条点「采纳 / 拒绝」：

1. 下载最新离线插件安装包：[`releases/dsh-bohrium-academic-guard-0.6.6.tgz`](releases/dsh-bohrium-academic-guard-0.6.6.tgz)
2. 在客户端插件管理中选择本地离线包导入（或通过宿主命令行执行 `installPlugin` 安装该 `.tgz` 文件），重启客户端后即可在「学术写作」入口或直接对话中触发。

---

## 仓库目录结构

```text
academic-writing-skills/
├── skills/                  # 8 个独立原子 Skill（每个含 SKILL.md + scripts/*_guard.py）
├── plugin/                  # 玻尔 / DeepSeek Harness 可视化插件完整源码（v0.6.6）
├── releases/                # 预打包下载项（插件 .tgz、8 合 1 独立包 .zip、8 个单包 .zip）
├── examples/                # 开箱即测样稿（改稿样稿、Meta+图注体检样稿、涂黄+公式 Word 样稿）
└── LICENSE                  # MIT License
```

## 本地自检

插件目录内置了端到端冒烟测试脚本（覆盖宿主工具注册、红绿改稿与破同构门禁、Meta/图注/结果自动体检雷达、Word 涂黄判别与公式无损回写、采纳/拒绝精准区间回写）：

```bash
cd plugin
node smoke.mjs
```

## License

[MIT](LICENSE)
