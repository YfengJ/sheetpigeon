// Optional local integration test. Uses only the bundled, fictional inventory.
// Run "npm run interop" on a machine with LibreOffice's soffice on PATH.
import { execFileSync } from 'node:child_process'
import { join, basename } from 'node:path'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import assert from 'node:assert/strict'
import { example } from '../src/demo.ts'
import { unpack } from '../src/core/archive.ts'
import { openBook, readGrid } from '../src/core/read.ts'
import { Session } from '../src/core/session.ts'

const temp = mkdtempSync(join(tmpdir(), 'sheetpigeon-interop-'))
const executable = process.env.SOFFICE || 'soffice'
function roundtrip(name, files) {
  const src = join(temp, name),
    dest = join(temp, 'saved-' + name)
  mkdirSync(src)
  mkdirSync(dest)
  const paths = files.map((f) => {
    const file = join(src, basename(f.name))
    writeFileSync(file, f.bytes)
    return file
  })
  execFileSync(
    executable,
    [
      '-env:UserInstallation=' + pathToFileURL(join(temp, 'profile')).href,
      '--headless',
      '--convert-to',
      'xlsx',
      '--outdir',
      dest,
      ...paths,
    ],
    { timeout: 60000, stdio: 'pipe' },
  )
  return paths.map((path) => ({ name: basename(path), bytes: readFileSync(join(dest, basename(path))) }))
}
try {
  console.log(execFileSync(executable, ['--version'], { encoding: 'utf8' }).trim())
  for (const lang of ['en', 'zh']) {
    const { session, replies, master, plan } = example(lang)
    const saved = roundtrip(lang, replies)
    const r = session.receive(saved).report
    assert.deepEqual(
      [r.received, r.pending.length, r.conflicts, r.changes.length, r.warnings],
      [11, 1, 1, 12, 0],
    )
    const decisions = { [r.changes[0].id]: 2 }
    const parts = unpack(session.output({ kind: 'bundle', lang, decisions, acknowledged: false }).bytes)
    const [merged, audit] = roundtrip(
      lang + '-result',
      Object.entries(parts).map(([name, bytes]) => ({ name, bytes })),
    )
    const book = openBook(merged.bytes)
    const rows = readGrid(book, book.tabs[0].name).rows.filter((r) => r.n > 5)
    assert.equal(rows[0].cells.get(2).v, '00101')
    assert.equal(rows[0].cells.get(6).v, 23)
    assert.equal(rows[3].cells.get(6).v, 0)
    assert.equal(rows[0].cells.get(9).v, -1)
    assert.equal(rows[0].cells.get(8).v, 'PRIVATE-800')
    const last = readGrid(book, book.tabs[1].name).rows.at(-1)
    assert.deepEqual(
      [3, 4, 5, 6].map((i) => last.cells.get(i).v),
      [11, 283, 1, -12],
    )
    assert.equal(openBook(audit.bytes).tabs.length, 4)
    // A freshly saved master may have a different ZIP and different styles.
    // Never accept the old batch's tags against that different source.
    const [resaved] = roundtrip(lang + '-baseline', [master])
    const fresh = new Session(resaved, plan.sheet)
    fresh.configure(plan)
    assert.equal(fresh.receive(saved).report.received, 0)
    console.log(
      lang,
      'IDs, zero, formulas, cross-sheet totals, private fields and original batch identity passed',
    )
  }
} finally {
  rmSync(temp, { recursive: true, force: true })
}
