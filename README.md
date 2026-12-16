# SheetPigeon

**Split one Excel workbook by team. Merge the replies, even when the rows move.**

[Open the app](https://yfengj.github.io/sheetpigeon/#en) · [Try a conflict](https://yfengj.github.io/sheetpigeon/#demo-en) · [Download the offline HTML](https://github.com/YfengJ/sheetpigeon/releases/latest/download/sheetpigeon.html) · [简体中文](README.zh-CN.md)

The inventory sheet says **24**. A store returns **21**, then a recount arrives with **23**. The files have different names and one store has sorted its rows. Which cell should change, which answer should win, and who still owes you a count?

SheetPigeon matches records by ID, shows the source of each proposed edit and writes your choices into a copy of the original workbook. It runs in a browser or from the command line. The app processes your files on your device and works without an account.

[![A three-store example showing distribution, conflict review, follow-up and the resulting cells](docs/demo-en.gif)](https://yfengj.github.io/sheetpigeon/#demo-en)

[Still image](docs/review-en.png) · [Download the sample files](https://github.com/YfengJ/sheetpigeon/releases/latest/download/SheetPigeon-en.zip) · [How to reproduce the example](examples/README.md)

## Try it in a minute

1. [Open the sample](https://yfengj.github.io/sheetpigeon/#demo-en). The first count and recount disagree on the canvas tote, SKU `00101`.
2. Choose **23**. In **Changes**, find `00104` to see a zero and a note. In **Outstanding**, download a follow-up form for just one missing record.
3. Choose **Export results → Merged file + audit log**. Open the merged copy in a spreadsheet app that recalculates formulas. The **Summary** sheet should show **11 rows, 283 units and one missing row**.

The demo reads four real `.xlsx` files containing fictional data. You can repeat the entire process with the [included examples](examples/).

## Use your own workbook

| Step | What to do |
| --- | --- |
| Set up | Open the unchanged `.xlsx` master. Check the sheet, header and last data row. Pick a stable ID such as an SKU, or combine store and SKU if neither is unique. |
| Decide what to share | Split by a column such as department. Choose reference and editable fields. Unselected columns stay in the master. Each outgoing workbook is built from the selected rows and values. |
| Distribute | Save a private `.pigeon` project. Unzip the forms and send **only the individual workbook** intended for each recipient. Ask them to fill the yellow columns and keep IDs intact. |
| Collect | Reopen your project and drop in `.xlsx`, CSV or ZIP replies together. Inspect warnings and outstanding rows, including missing required fields. |
| Review | Resolve competing changes. Single proposals are selected by default. Open any change to keep the master value instead. Save the merged copy and a separate audit workbook. |

**Already sent out copies?** Choose **Existing copies** with the exact original workbook. Match by ID using the original column headings. Use this mode only for returns you trust. It cannot verify which batch produced an untagged row.

[Try the two-campus example](examples/copies.md) · [Download the files](https://github.com/YfengJ/sheetpigeon/releases/latest/download/SheetPigeon-copies-en.zip). One campus sends Excel, the other sends CSV. Both use asset code `001`. Find one missing date and add a late reply.

**Same job next week?** Export **Plan JSON** in Collect. In the new workbook, confirm its sheet and range, then use **Load plan**. Review the suggested fields before distributing the new forms.

## Merge rules

| What comes back | What happens |
| --- | --- |
| Blank cell | Keeps the master value. A different reply can still propose an update. |
| Zero | Counts as an answer, including when a number is required. |
| Same new value from several files | One proposed value with multiple named sources. |
| Two different new values | Export waits for a choice. You may also keep the original. |
| Same ID twice in one file | All copies of that ID in that file are skipped and flagged. |
| Unknown ID, mismatched row tag, edited reference | The row is skipped. Tagged forms also require the reference columns to be present. |
| Formula, error or invalid value in an editable field | The affected cell is skipped. Review warnings before exporting. |
| Row never returned or a required field left blank | Appears in **Outstanding**. A follow-up ZIP includes only outstanding records. |

The log records proposed values, decisions, source filenames, worksheets and cell addresses. Input order never breaks a tie. [Detailed matching and file format notes](docs/behavior.md)

## Offline and private

Download [`sheetpigeon.html`](https://github.com/YfengJ/sheetpigeon/releases/latest/download/sheetpigeon.html) and open it locally in a recent browser. The worker, fonts and app code are embedded. Files stay in memory for the session. Save a project before closing the tab if you want to continue.

- **Keep `.pigeon` files private.** They contain the master, replies and choices without encryption. The audit log and all-groups ZIP can also contain sensitive information.
- Row tags catch accidental ID changes and mixed batches. They do not prove who submitted a file. Keep an unchanged original and review the exported copy.
- Only use trusted masters. Existing workbook content, including links, remains in the merged copy. SheetPigeon does not evaluate formulas or send email.

## Command line

[Download `sheetpigeon.mjs`](https://github.com/YfengJ/sheetpigeon/releases/latest/download/sheetpigeon.mjs). Node.js 22.13 or later can run the single file without an install.

```sh
node sheetpigeon.mjs example --out demo
node sheetpigeon.mjs merge demo/collection.pigeon demo/replies --out review
```

The example intentionally exits with code **2**. Open `review/review.pigeon` in the app, or inspect `review/review.json`, set the one `null` in `review/picks.json` to `2` for the recount, and run the next command.

```sh
node sheetpigeon.mjs merge review/review.pigeon --picks review/picks.json --out final
```

[CLI reference, plan format and exit codes](docs/cli.md) · [Source build and tests](CONTRIBUTING.md)

## Scope

Use one rectangular table per collection, with a unique ID on each visible data row. Start with an unencrypted, unsigned `.xlsx` workbook. The default limits are **32 MiB per workbook, 96 MiB of replies, 200 groups or reply files and 50,000 visible records**. Expanded XML and cell limits also apply. Large collections work best on a desktop.

Only existing records can be updated. New rows, deletions, intentional clearing, macros, merged inputs, protected master sheets and formula columns are outside the supported workflow. The app requests recalculation on open. Refresh formulas and check any dependent reports or pivots in your spreadsheet app.

[Compatibility and limits](docs/behavior.md) · [Reproducible scaling test](docs/verification.md) · [Report a problem with synthetic data](https://github.com/YfengJ/sheetpigeon/issues/new)

## License

[MIT](LICENSE). Third-party notices ship with both standalone downloads.
