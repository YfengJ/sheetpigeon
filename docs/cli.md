# SheetPigeon command line

[Return to guide](../README.md) · [中文快速上手](../README.zh-CN.md)

Use [the standalone module](https://github.com/YfengJ/sheetpigeon/releases/latest/download/sheetpigeon.mjs) with Node.js 22.13+. It has no runtime npm dependencies. The app and CLI read the same plans, project archives, row tags and decisions.

The CLI reads local files and writes a new or empty output directory. It refuses to overwrite an existing collection. Commands print JSON to standard output and errors to standard error. Add `--lang zh` for Chinese sample data, workbooks and application messages. File and JSON field names used by scripts remain stable.

## Walkthrough

Run these from the directory containing `sheetpigeon.mjs`. Each example output directory should be unused.

```sh
node sheetpigeon.mjs example --out demo
node sheetpigeon.mjs inspect "demo/Weekly stocktake.xlsx"
node sheetpigeon.mjs split "demo/Weekly stocktake.xlsx" --plan demo/sheetpigeon.json --out outgoing
node sheetpigeon.mjs merge outgoing/private.pigeon demo/replies --out review
```

The last command exits with **2** because both 21 and 23 were submitted for F6. No `merged.xlsx` is created. Open `review/review.pigeon` in [the app](https://yfengj.github.io/sheetpigeon/) to resolve it visually. To finish in the terminal, inspect `review/review.json` and set the single `null` entry in `review/picks.json` to `2` for the recount.

```sh
node sheetpigeon.mjs merge review/review.pigeon --picks review/picks.json --out final
```

The merged copy, audit workbook and an updated project are in `final/`. Do not resubmit files already inside the project. To add a late reply, pass its path after `final/review.pigeon` in another `merge` command with a fresh output directory.

## Commands

| Command | Inputs and outputs |
| --- | --- |
| `example --out DIR` | Write a fictional workbook, plan, private project and four returned workbooks. |
| `inspect MASTER.xlsx [--sheet NAME] [--header N] [--end N]` | Print visible worksheet names, suggested range, column headings, data kinds and eligibility. Row samples are omitted. Names and counts can still be sensitive. |
| `split MASTER.xlsx --plan PLAN.json --out DIR` | Write `forms.zip` and `private.pigeon`. Unzip the forms and send each recipient only their individual workbook. |
| `merge MASTER.xlsx REPLIES... --plan PLAN.json --out DIR` | Reconstruct the collection from its original master and plan. |
| `merge PROJECT.pigeon [REPLIES...] --out DIR` | Resume a collection. Its original workbook, submitted files and recorded choices are already included. |

Both merge commands accept `--picks FILE.json` and `--acknowledge-skips`. The latter is for warnings you have actually checked. It cannot resolve conflicts or create a merged file when no record matched. At least one return must be provided or already present in the project.

`REPLIES` accepts one or more paths to `.xlsx`, `.csv`, `.zip` or folders. Folder scans are nonrecursive, exclude hidden and temporary names and include only supported file types. A ZIP can contain subfolders of spreadsheets and CSVs. Nested ZIP files are ignored.

## Plan

Export a working plan with **Collect → Plan JSON** in the app, or create one with exact master headings.

```json
{
  "sheet": "Inventory",
  "header": 5,
  "keys": ["Stock ID"],
  "group": "Store",
  "show": ["Product", "Expected"],
  "edit": [
    { "name": "Counted", "rule": "count", "required": true },
    { "name": "Note", "rule": "text" }
  ],
  "mode": "tagged"
}
```

- `sheet` is a visible, unprotected worksheet. `header` and optional `end` are inclusive, 1-based Excel rows. With no `end`, the CLI uses the last populated row. Exclude footer totals and other tables.
- `keys` must identify every visible record. To collect repeated SKUs at multiple stores use `["Store", "SKU"]`. `group` can also be a key. Omit it for a single form.
- `show` lists reference fields. Use `[]` for none. Every field in `edit` has a name and a rule. A field cannot have multiple roles apart from grouping by a key.
- `same` follows the master cell's type when available, then the column's observed type. `number` accepts finite decimal inputs. `count` requires a nonnegative integer. `text` stores literal text. `date` accepts calendar dates. See [conversion rules](behavior.md).
- `required` puts unanswered fields on the follow-up list. A returned, prefilled valid value counts as answered. If explicit entry is essential, start with a blank input column.
- `tagged` is for generated forms. `plain` supports previously distributed sheets with stable IDs. A plan can contain sensitive sheet and column names. It does not contain the workbook or its data rows.

When using the browser's **Load plan** on a new workbook, it uses the currently selected sheet and range. The CLI uses the sheet and bounds in the JSON. Always review bounds when reusing a plan for a new period.

## Decisions and exit codes

Each output directory from `merge` includes `review.json`, `picks.json`, `audit.xlsx` and `review.pigeon`. It may also contain `outstanding.zip` and `merged.xlsx`. Keep the directory private.

Each `changes[]` entry in `review.json` has an `id`, a `ref`, the master value, and a deterministic `variants` array of proposed values with sources. A picks file is an object mapping IDs to the following values.

| Value | Meaning |
| --- | --- |
| `null` | Remove a prior choice. A conflict needs review again. |
| `0` | Keep the master value. |
| `1` through `N` | Choose the corresponding variant in 1-based order. Inspect its value and sources before choosing. |

You may add a single-proposal ID with value `0` to reject that edit. Omitting an ID preserves a saved choice when available. One uncontested new value is selected by default. A different set of proposed values changes the ID. An unknown or expired ID in an explicit picks file stops the command.

| Exit | Meaning |
| --- | --- |
| `0` | Success. A successful merge writes `merged.xlsx`. Missing replies alone do not block partial results. |
| `1` | Command, plan, input, filesystem or export failure. Check the diagnostic. Use a new output folder if an interrupted write left files behind. |
| `2` | Human review required. Inspect conflicts, unacknowledged warnings or the absence of matching records. No merged copy was written. |

## 中文速查

- `example` 生成演示文件，`inspect` 查看表头和可用列，`split` 拆分，`merge` 收回并核对。使用 `--lang zh`，每轮指定新的 `--out` 目录。
- 从网页导出的配置可直接用于 `--plan`。命令行照配置中的工作表和行范围执行。跨期复用时检查 `end`，省略时取当前表最后一个有内容的行。
- 状态码 `0` 表示成功，`1` 表示参数、文件或导出失败，`2` 表示需要人工核对。还缺回表时也可以导出当前结果。
- 在 `review.json` 查找改动和候选值。`picks.json` 中 `0` 保留原值，`1` 到 `N` 对应候选顺序，`null` 撤销选择。请先查看实际内容再选。核查异常后才使用 `--acknowledge-skips`。
- `review.pigeon` 可以直接用网页打开，已经包含之前的回表。不要重复添加。整个输出目录请自己保管。
