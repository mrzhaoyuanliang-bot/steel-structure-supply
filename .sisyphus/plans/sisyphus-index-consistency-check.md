# .sisyphus 一致性检查脚本

- 状态：已完成
- 日期：2026-04-20

## 目标

- 给 `.sisyphus` 增加一条可执行的一致性检查，避免“代码已完成但文档未收尾”。
- 校验 `INDEX.md` 与 `plans/*.md` 的状态、文件登记和重复项是否一致。

## 当前结论

- 已新增 `scripts/check-sisyphus.ts`，可直接检查 `.sisyphus/INDEX.md` 与 `plans/*.md` 的基本一致性。
- 已在 `package.json` 增加 `npm run sisyphus:check` 入口，并接入 `scripts/check-quality.sh`，作为收尾前默认检查项。

## 涉及文件

- `scripts/check-sisyphus.ts`
- `package.json`
- `.sisyphus/INDEX.md`

## 已完成

- 已校验 `INDEX.md` 中“当前进行中/已完成功能”与计划文档状态是否匹配。
- 已校验计划文档是否在索引中登记，以及是否存在重复登记。
- 已保留研究文档章节豁免，避免把背景材料误判成功能项。
- 已将 `.sisyphus` 一致性检查接入 `check-quality`，避免后续再漏掉文档收尾。

## 风险与禁止项

- 当前脚本只做文档层一致性校验，不尝试判断“代码是否真实做完”。
- 若未来扩展 `INDEX.md` 结构，需要同步更新脚本的章节解析规则。
