# Already have the replies? · 先有回表，怎么合并

[English files](https://github.com/YfengJ/sheetpigeon/releases/latest/download/SheetPigeon-copies-en.zip) · [下载中文样例](https://github.com/YfengJ/sheetpigeon/releases/latest/download/SheetPigeon-copies-zh.zip) · [中文步骤](#中文步骤)

Two campuses use the same asset codes. North returned an Excel workbook with the rows reversed and columns rearranged. South returned a tab-delimited CSV in UTF-16 with a note containing commas. The organizer gets one more CSV later. None of these fictional returns has a row tag.

## Merge in the browser

1. Unzip the English files. Open `master.xlsx` in [SheetPigeon](https://yfengj.github.io/sheetpigeon/#en).
2. Choose **Load plan** and select `sheetpigeon.json`. Confirm **Existing copies**, header row 5, last row 9 and both **Campus** and **Asset code** as the ID. Campus alone would collide across devices. Asset code alone would collide across campuses.
3. Continue to collection. Drop in **only** `replies/north.xlsx` and `replies/south.csv`. Leave the original CSVs as downloaded. Saving them in a spreadsheet application may turn `001` into `1`.
4. Review changes. All four rows matched, yet **Outstanding** still lists South / 002. That row has a quantity of 1 and a missing check date. North / 002 reported 0, which counts as a valid answer.
5. Save the private project. You can reopen it tomorrow, add `late.csv` and export a new copy. Check the four rows below. The updated date at `F9` should point back to `late.csv`, cell `E3` in the audit.

| Campus | Asset code | Returned (E) | Checked on (F) |
| --- | --- | ---: | --- |
| North | 001 | 2 | 2026-06-12 |
| North | 002 | 0 | 2026-06-12 |
| South | 001 | 1 | 2026-06-13 |
| South | 002 | 1 | 2026-06-14 |

There are nine changes after the late return. The other change is the equipment list in `G8`. The internal cost column is unmodified.

## 中文步骤

两个园区都用 `001`、`002` 当资产号。北园交的是行列顺序调整过的 Excel，南园交的是带有中文备注的 UTF-16 制表符分隔文件，后面又补交了一次。以下文件均为虚构数据。

1. 解压[中文样例](https://github.com/YfengJ/sheetpigeon/releases/latest/download/SheetPigeon-copies-zh.zip)，在[收表鸽](https://yfengj.github.io/sheetpigeon/#zh)打开 `master.xlsx`。
2. 选择「载入配置」，打开 `sheetpigeon.json`。确认使用「普通副本」，表头为第 5 行，末行为第 9 行。把「园区」和「资产号」一起当作编号，才能区分两个园区的同号设备。
3. 进入收表页，只加入 `replies` 文件夹内的 `north.xlsx` 和 `south.csv`。CSV 请直接拖入，避免另存时把 `001` 改成 `1`。
4. 核对改动。4 行都已匹配，「待收」里仍有南园 `002`，原因是件数已填 1，核对日期还没填。北园 `002` 的 0 是有效填报。
5. 保存项目。重新打开项目，加入 `late.csv`，待收归零。导出合并副本和核对记录。查看 `F9` 的来源，应为 `late.csv` 的 `E3`。

| 园区 | 资产号 | 归还件数（E 列） | 核对日期（F 列） |
| --- | --- | ---: | --- |
| 北园 | 001 | 2 | 2026-06-12 |
| 北园 | 002 | 0 | 2026-06-12 |
| 南园 | 001 | 1 | 2026-06-13 |
| 南园 | 002 | 1 | 2026-06-14 |

另有南园填的配件清单 `G8`，合计写入 9 格。内部成本列保持原样。

## CLI · 命令行复现

Place [sheetpigeon.mjs](https://github.com/YfengJ/sheetpigeon/releases/latest/download/sheetpigeon.mjs) in the extracted directory. Use `--lang zh` for Chinese output. / 将命令行文件放在解压后的目录中，命令末尾加 `--lang zh` 可生成中文核对记录。

```sh
node sheetpigeon.mjs merge master.xlsx replies --plan sheetpigeon.json --out first
node sheetpigeon.mjs merge first/review.pigeon late.csv --out final
```

**Use trusted copies from the same collection.** In this mode the application cannot verify the original batch. Keep the original workbook, projects and audit files private.

**请确认所有回表来自同一批次。** 普通副本模式无法验证无标识回表的批次。原始总表、项目和核对记录请自己保管。

[Sample generator](../scripts/copies.mjs) · [CLI checks](../scripts/check-cli.mjs) · [Browser checks](../scripts/e2e.mjs) · [Other example](README.md)
