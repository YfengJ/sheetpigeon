# How to check the results

[Guide](../README.md) · [Source setup](../CONTRIBUTING.md) · [Sample walkthrough](../examples/README.md)

## A repeatable workload

```sh
npm ci
npm run benchmark -- 100 500
```

The arguments are the number of groups and the rows per group. The [benchmark](../scripts/benchmark.mjs) constructs a five-column, 50,000-row workbook with a private marker on each row. It splits the workbook into 100 fresh Excel files, checks that the private markers were excluded, reverses all row orders and rearranges columns in every response. It removes one record, adds a competing recount for a different record and imports the 101 returns inside a ZIP.

Assertions cover 49,999 proposed changes, one conflict, one outstanding ID and zero unexpected warnings. The script chooses the real zero in the conflict, reopens the output, checks every ID, value and private marker against its expected row, and counts all 50,000 submissions in the audit sheets. The benchmark uses SheetPigeon's own parser for readback. The LibreOffice test below exercises a separate spreadsheet implementation.

One local run on macOS arm64, Node.js v22.22.3, produced the following measurements. They describe this synthetic data and environment. The script uses in-memory files and excludes manual editing, disk I/O, download time and browser rendering.

| Stage | Elapsed |
| --- | ---: |
| Read the master and prepare the collection | 502 ms |
| Generate the outgoing ZIP | 367 ms |
| Check forms and simulate returns | 705 ms |
| Read and reconcile replies | 495 ms |
| Write and verify the merged copy and produce the audit | 1,840 ms |
| Reopen results and check values | 1,289 ms |

Peak process RSS in that run was 667 MiB. Use small batches on memory-constrained devices. A wide table, long strings or a large number of proposals can take substantially more memory.

## Browser and command-line checks

```sh
npx playwright install chromium firefox webkit
npm run verify
```

The browser tests open the single HTML file using `file://` with networking disabled. They exercise the demo, personal project restore, column selection, plan import, file removal, CSV validation, warnings, undo/redo, follow-up output and export. The result is compared byte-for-byte to the CLI for the same inputs and decision. The test fails if it sees an HTTP request.

The [equipment example](../examples/copies.md) combines an existing workbook, a UTF-16 CSV and a late semicolon-separated CSV. CLI checks cover both languages, including the single missing field and its exact source after follow-up. Browser checks load the Chinese files into the English interface and verify the composite IDs, zero and late date.

The layout script checks 19 widths from 320 to 1920 pixels across 21 page states, including long names. The sample conflict also has eight phone checks across the two languages. All three choices must be on screen and tappable without scrolling at 360×640, 375×667, 375×710 and 390×844. The script runs automated axe checks on 19 states. These checks complement manual review. They cannot establish full accessibility or ensure every device behaves identically.

## Spreadsheet application check

With LibreOffice available as `soffice`, run the following optional integration test.

```sh
npm run interop
```

The script uses a temporary LibreOffice profile, re-saves each fictional return, merges them and re-saves the results. It checks both languages, leading zeros, a genuine zero, a private field, the four audit tabs, formula results and the separate summary sheet. It also checks that old tagged returns are rejected against the newly re-saved master.

A local run used LibreOfficeDev 26.8.0.0.alpha0. A separate two-sheet fixture made outside SheetPigeon was also checked through a LibreOffice round trip. Desktop Microsoft Excel and WPS were not part of these automated runs. Check a small copy of your particular workbook before collecting production data.
