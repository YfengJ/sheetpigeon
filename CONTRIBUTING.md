# Contributing to SheetPigeon

Small examples that demonstrate a broken spreadsheet workflow are especially useful. Use **synthetic data**. Do not attach an actual master, project, audit, return or screenshot containing customer information.

## Local development

Use Node.js 22.13 or later and npm.

```sh
npm ci
npm run dev
```

`npm run build` type-checks the code, builds the site under `dist/`, embeds the application in a standalone HTML file, bundles the Node CLI, generates the two sample ZIPs and writes `SHA256SUMS`. Use `npm run preview` to serve the production build locally. The development server uses hot reload. Production builds apply a restrictive content policy and run without external assets.

## Checks

```sh
npm test
npx playwright install chromium firefox webkit
npm run verify
npm run benchmark -- 100 100
```

On Linux, Playwright may need its system dependencies. CI uses `npx playwright install --with-deps chromium firefox webkit --only-shell`. Run `npm run interop` to check re-saved replies and recalculated results if you have LibreOffice. You can set `SOFFICE` to the path of the executable.

Run `npm run format` before a pull request. If a change affects the demo, regenerate both ZIPs with `npm run build`, copy `dist/SheetPigeon-*.zip` into `examples/` and check the walkthrough. Rebuild the social preview and screenshots with `npm run artwork`. `npm run story` regenerates the README loops using Chromium and FFmpeg. Add `-- --video` for local MP4s under `output/`. Chinese artwork needs a system font that includes Chinese glyphs.

## Code map

| Area | Files |
| --- | --- |
| OOXML parsing and bounded archives | `src/core/archive.ts`, `xml.ts`, `read.ts`, `csv.ts` |
| Column selection and fresh forms | `src/core/plan.ts` and `write.ts` |
| Reconciliation and decisions | `src/core/replies.ts` and `output.ts` |
| Writing back to the master | `src/core/patch.ts` |
| Session and project format | `src/core/session.ts` |
| Browser and worker | `src/main.tsx`, `src/ui/`, `src/worker.ts`, `src/protocol.ts` |
| CLI and sample data | `src/cli.ts` and `src/demo.ts` |

## Review checklist

- Add a failing regression test that uses the smallest synthetic workbook possible. Include expected cells and affected sheet names.
- Keep row identity independent of filenames, row order, column order and receipt order.
- Ensure outgoing packages contain only selected values. Check the unzipped XML as well as the visible result.
- Preserve the original input. Never evaluate a returned formula. Keep competing values visible for review.
- Make tests exercise the same engine as both clients. Include error messages and UI text in English and Chinese.
- Check [matching rules](docs/behavior.md) and [verification notes](docs/verification.md) when changing a limit or supported input.

Third-party code and font notices are assembled at build time. The upstream license and authors for `saxes` 6 are under `docs/licenses/` because its npm package omits those files.
