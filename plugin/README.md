# 学术写作 · 保真审修与投稿体检（dsh-bohrium-academic-guard）

版本：v0.6.6｜协议：MIT
适用客户端：玻尔·科学空间桌面端（玻尔·科学空间.app）、DeepSeek Harness（DeepSeek Harness.app）

本插件基于《学术写作 8 个场景 Skill 交付包》的 11 张规则卡与 8 个独立 Python 标准库校验脚本构建，不新增独立左侧菜单。用户在日常学术写作对话中发草稿或直接拖入本地 .pdf / .docx / .md / .tex 论文稿件时，回复下方自动嵌入红绿修改对比卡或原稿问题定位卡。

## 包含模块与底层工具

1. 保真改稿与语言精修（红绿对比卡）：覆盖中英文学术语言润色、降 AI 味与跨段句式调整、去冗余防御性表达、多分区锁定修稿 4 个场景，提交前运行 Python 脚本校验原文数值、统计量与锁定段落。
2. 投稿前硬伤排雷与语境判别（原稿定位卡）：覆盖论文结构与结论强度审校、统计源表（CSV）与结果讨论核对、Word 黄色高亮语境判别、科研图注与 Meta 分析专项检查 4 个场景，支持点击角标在当前段落正下方就近查看原因、核对依据并原位采纳或拒绝。
3. 5 个注册工具：academic_read_manuscript（双栏 PDF 与 Word 直接解析）、academic_rule_guide（按需读取规则卡）、academic_polish_diff（保真改稿出卡）、academic_qa_scan（投稿体检出卡）、academic_docx_patch（Word 高亮读取与无损回写）。

## 本地安装方式

安装到玻尔·科学空间.app：

```bash
"/Applications/玻尔·科学空间.app/Contents/MacOS/brain-node" \
  "/Applications/玻尔·科学空间.app/Contents/Resources/brain/brain.mjs" \
  plugin install "/path/to/dsh-bohrium-academic-guard"
```

安装到 DeepSeek Harness.app：

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop add "/path/to/dsh-bohrium-academic-guard"
```

## 本地冒烟测试

```bash
node smoke.mjs
```
