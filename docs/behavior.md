# Matching, workbook behavior and limits

[Guide](../README.md) · [中文说明](../README.zh-CN.md) · [CLI](cli.md)

## Choose the baseline

Keep the exact `.xlsx` master used to prepare the forms. Closing the browser releases the session. Save a `.pigeon` project if replies will arrive over several days. Reopen it to add late returns. The same data saved again by a spreadsheet app can have different workbook bytes and different row tags.

A collection updates one visible, unprotected sheet. Use a single header row, one record per visible populated row and an inclusive last data row. Adjust the proposed range if there is a heading above the table or a subtotal below it. Empty rows are ignored. Rows with other content but no ID must be fixed or excluded before collecting.

The master is the common baseline. SheetPigeon cannot recover a version from before you changed it, infer new records or notice that somebody sorted only one column and thereby separated values from their IDs.

## Sharing

The outgoing writer creates a fresh workbook from selected values. It includes the keys, optional grouping field, reference fields, editable fields and, in tagged mode, a **SheetPigeon ID**. It does not copy the source workbook's XML, private columns, formulas, other sheets, comments, images or metadata into recipient forms. A hidden worksheet cannot be selected. Explicitly hidden rows are skipped, and hidden, merged, formula-bearing, duplicate and reserved columns are unavailable.

Review the preview before distributing. A selected field shares its actual value. Custom formatting, text color, filters and masking conventions are unreliable ways to remove sensitive values. Remove private information or omit the column. A group name appears both in the form and its filename. Unzip the package and verify the recipient for each workbook yourself.

The visible row tag is derived from the original bytes, table configuration and key. It detects many accidental changes to IDs and mismatched batches. It does not authenticate users or prove that a specific person edited a row. A recipient can replace values, copy a valid row or forward a file. Treat every return as a proposal.

## Locating records

- The named master sheet takes precedence when it has matching headings. Otherwise the reader looks for a single matching visible sheet. It looks for the header among the first 100 populated rows. Rename ambiguous sheets or retain only the intended sheet if matching fails.
- Headings are trimmed, normalized to Unicode NFC and compared case-insensitively. Keys are trimmed, NFC-normalized, case-sensitive strings. Multiple keys are compared as an ordered tuple. A stable SKU plus a store code works well.
- Keep long IDs and leading zeros as text from the beginning. `001` and `1` are distinct. Simple integer zero masks such as `00000` are recognized, but arbitrary Excel display formats are not reproduced. Digits already lost in the source cannot be reconstructed.
- Unknown keys and keys duplicated within a return are skipped. Duplicate IDs in the master prevent setup. Byte-identical reply files count once and appear in the log. Multiple names are kept distinguishable.
- A tagged return must keep the tag, keys, group and reference fields. In ordinary mode, missing reference and grouping fields are tolerated. If present, they are checked. A present SheetPigeon ID is checked in either mode. Changed reference fields skip that row.
- Missing editable columns are reported. Extra columns do not participate. Hidden or merged input columns in a reply can make the entire file ineligible. Hidden rows, formula submissions and cell errors are skipped with a warning.

## Choosing values

Only changes relative to the master create proposals. An unchanged copy of the original does not veto another person's update. Blanks and whitespace-only values cannot clear a cell. Zero and false are meaningful values.

`same` uses the original value's type when possible. For a blank it tries the column's observed type. With no useful type evidence, it keeps the incoming underlying value. CSV has text values. Set an explicit rule when collecting numbers or dates into a completely blank column.

| Rule | Conversion |
| --- | --- |
| `number` | Finite decimal or scientific notation with a dot decimal separator, magnitude below 10¹⁵ and at most 15 significant digits. Avoid currency symbols and grouping separators. |
| `count` | The number rule plus a nonnegative whole number. |
| `text` | Literal text, including text that starts with `=`. Excel formula cells are always skipped. |
| `date` | An Excel calendar date or an ISO `YYYY-MM-DD` string. Use date-formatted master cells for numeric Excel dates. Other destinations receive ISO text. Times and durations are outside this rule. |

Use a rule compatible with the master's existing format. For example, do not collect a count into a cell formatted as a date. The writer preserves existing cell styles. Complex validation rules, conditional formatting and business rules in the original workbook are not evaluated by SheetPigeon.

Matching proposed values share one choice with all their sources. Different new values, including text and numbers with the same appearance, remain distinct. A new set of alternatives invalidates an earlier choice. A decision can be undone or redone in the current review. Adding or removing files and changing setup clears undo history. Saved projects preserve applicable choices.

“Matched” means a valid record was identified. A row with empty inputs might still match. Required fields determine what is missing in a matched row. A prefilled valid value returned unchanged counts as answered. **Outstanding** includes unanswered rows and rows with missing required values. The follow-up forms contain original values, so previous proposals remain identifiable against the baseline.

## What an export changes

The writer patches selected existing cells, or inserts a missing cell at the selected coordinate in an existing row. It keeps untouched package parts, original formula expressions and existing styles. To avoid displaying stale results, a changed workbook removes cached formula answers and requests full recalculation. A non-calculating preview may show empty formula cells. Open the result in a trusted spreadsheet application, recalculate it and refresh any pivots or dependent data connections yourself.

The generated copy is reopened in memory to verify the edited values. Structural compatibility with every Excel feature or viewer is outside the scope of that check. Use trusted, backed-up masters. Existing external links and embedded content can remain in the output. The tool does not sanitize a master workbook.

The separate audit workbook logs the submitted values, source locations, decision, final value and storage types, plus skipped items, outstanding records and file counts. Long lists are split across sheets at 40,000 records. Skipped-value previews are capped at 400 characters.

## Files and resource limits

| Resource | Limit |
| --- | --- |
| Master or individual spreadsheet / CSV | 32 MiB |
| Combined replies | 96 MiB, including the files expanded from reply ZIPs |
| Reply count and output groups | Up to 200 each |
| Visible populated data rows | 50,000 per collection |
| Named columns | 256 |
| Rows × named columns | 2,000,000 |
| Stored worksheet cells | 650,000 per sheet |
| Expanded workbook package | 144 MiB and 4,000 entries |
| Submitted changes including repeated sources, plus notes and warnings | 150,000 |
| Cell text when writing | 32,767 UTF-16 code units |

These are ceilings. The browser, available memory, package size or the resulting export can impose tighter limits. Large batches work best on a desktop. Split wide tables into smaller collections when needed.

Use unencrypted, unsigned `.xlsx` files with normal Office XML. Use UTF-8 for ZIP entry names. The reader supports ordinary stored or deflated ZIP32 archives. Convert older `.xls`, `.xlsb`, password-protected, signed and macro-enabled files to plain `.xlsx` using a trusted spreadsheet app first. Avoid unsupported content such as linked data types, complex array/spill inputs and unusual XML encodings.

CSV accepts comma, semicolon or tab separators, quoted fields and embedded line breaks. A byte order mark (BOM) identifies UTF-8, UTF-16LE or UTF-16BE. Without one, the reader tries UTF-8 and then GB18030 where available. It honors an initial `sep=;`, `sep=,` or `sep=` followed by a tab. Otherwise it samples the first 100 populated records, up to 65,536 characters, to match known headings and consistent field counts. Check the preview and use a clean header row when exporting ambiguous files. [Try mixed Excel and CSV replies](../examples/copies.md).

## Privacy boundary

There is no upload endpoint, tracking script, cloud sync or background autosave. The hosted page needs a normal web request to load. In the local HTML, the application code, styles, fonts and worker are embedded. Following a GitHub link opens a website. Browser extensions, locally synced download folders and spreadsheet applications are outside this tool's control.

`.pigeon` is an unencrypted ZIP container with the original workbook, reply bytes, a versioned plan, file hashes and current choices. Hashes help detect accidental corruption. They are not a signature. Open projects from trusted sources only. The combined ZIP, review workbook and CLI JSON can all contain sensitive data. Use synthetic reproductions when filing issues.
