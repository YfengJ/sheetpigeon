import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
  existsSync,
  copyFileSync,
  mkdirSync,
  readdirSync,
} from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { unpack } from '../src/core/archive.ts'
import { openBook, readGrid } from '../src/core/read.ts'
import { resume } from '../src/core/session.ts'

// Run the standalone module away from node_modules. All inputs are synthetic.
const root = mkdtempSync(join(tmpdir(), 'sheetpigeon-cli-'))
const exe = join(root, 'sheetpigeon.mjs')
copyFileSync('dist/sheetpigeon.mjs', exe)
const run = (args, code = 0) => {
  const p = spawnSync(process.execPath, [exe, ...args], { cwd: root, encoding: 'utf8' })
  assert.equal(p.status, code, args.join(' ') + '\n' + p.stderr)
  return p
}
const json = (args, code = 0) => JSON.parse(run(args, code).stdout)
const read = (name) => readFileSync(join(root, name))
const save = (name, content) => writeFileSync(join(root, name), content)
const parse = (name) => JSON.parse(read(name).toString('utf8'))
const missing = (name) => assert.ok(!existsSync(join(root, name)))
try {
  assert.equal(run(['-v']).stdout.trim(), JSON.parse(readFileSync('package.json', 'utf8')).version)
  assert.match(run(['--help']).stdout, /inspect/)
  run(['export'], 1)
  run(['merge', '--some-unknown-flag'], 1)
  for (const lang of ['zh', 'en']) {
    const sample = unpack(readFileSync('dist/SheetPigeon-copies-' + lang + '.zip'))
    const prefix = 'copies-' + lang + '/'
    mkdirSync(join(root, prefix, 'replies'), { recursive: true })
    for (const [file, bytes] of Object.entries(sample)) save(prefix + file, bytes)
    const received = json([
      'merge',
      prefix + 'master.xlsx',
      prefix + 'replies',
      '--plan',
      prefix + 'sheetpigeon.json',
      '--out',
      prefix + 'review',
      '--lang',
      lang,
    ])
    assert.deepEqual(
      [received.received, received.selected, received.outstanding, received.warnings],
      [4, 8, 1, 0],
    )
    const pending = parse(prefix + 'review/review.json').pending
    assert.equal(pending[0].row, 9)
    assert.deepEqual(pending[0].fields, [lang === 'en' ? 'Checked on' : '核对日期'])
    const late = json([
      'merge',
      prefix + 'review/review.pigeon',
      prefix + 'late.csv',
      '--out',
      prefix + 'done',
      '--lang',
      lang,
    ])
    assert.deepEqual([late.selected, late.outstanding, late.warnings], [9, 0, 0])
    const sheet = readGrid(
      openBook(read(prefix + 'done/merged.xlsx')),
      lang === 'en' ? 'Returns' : '设备归还',
    )
    const rows = sheet.rows.filter((r) => r.n > 5)
    assert.deepEqual(
      rows.map((r) => r.cells.get(5).v),
      [2, 0, 1, 1],
    )
    assert.ok(rows[2].cells.get(7).v.includes(','))
    assert.equal(rows[3].cells.get(6).v, Date.UTC(2026, 5, 14) / 86400000 + 25569)
    assert.equal(rows[2].cells.get(8).v, 3600)
    assert.equal(
      parse(prefix + 'done/review.json').changes.find((c) => c.ref === 'F9').variants[0].sources[0].cell,
      'E3',
    )
  }
  const demo = json(['example', '--out', 'demo', '--lang', 'zh'])
  assert.equal(demo.files.length, 7)
  const master = 'demo/每周门店盘点.xlsx'
  const plan = 'demo/sheetpigeon.json'
  const original = read(master)
  const inspection = run(['inspect', master])
  assert.doesNotMatch(inspection.stdout, /00101|PRIVATE-800|帆布袋/)
  assert.equal(JSON.parse(inspection.stdout).catalog.count, 12)
  run(['inspect', master, '--end', '2'], 1)
  run(['inspect', master, '--picks', plan], 1)
  const split = ['split', master, '--lang', 'zh', '--plan', plan, '--out', 'batch']
  assert.equal(json(split).groups, 3)
  run(split, 1)
  assert.equal(Object.keys(unpack(read('batch/forms.zip'))).length, 3)
  const check = json(
    ['merge', 'batch/private.pigeon', 'demo/replies', '--lang', 'zh', '--out', 'round1'],
    2,
  )
  assert.deepEqual(
    [check.conflicts, check.unresolved, check.outstanding, check.received, check.merged],
    [1, 1, 1, 11, false],
  )
  missing('round1/merged.xlsx')
  assert.equal(openBook(read('round1/audit.xlsx')).tabs[0].name, '改动明细')
  const report = parse('round1/review.json')
  const id = report.changes[0].id
  assert.deepEqual(parse('round1/picks.json'), { [id]: null })
  assert.deepEqual(
    report.changes[0].variants.map((x) => x.v),
    [21, 23],
  )
  assert.equal(resume(read('round1/review.pigeon')).snapshot.report.changes.length, 12)
  const base = ['merge', 'round1/review.pigeon', '--picks', 'decisions.json', '-o']
  for (const invalid of [{ [id]: 3 }, { [id]: -1 }, { [id]: '1' }, { unknown: 0 }, ['ok']]) {
    save('decisions.json', JSON.stringify(invalid))
    run([...base, 'bad'], 1)
    missing('bad')
  }
  save('decisions.json', JSON.stringify({ [id]: 2 }))
  const finished = json([...base, 'done'])
  assert.equal(finished.selected, 12)
  assert.equal(readGrid(openBook(read('done/merged.xlsx')), '库存').rows[3].cells.get(6).v, 23)
  assert.equal(json(['merge', 'done/review.pigeon', '--out', 'again']).unresolved, 0)
  assert.deepEqual(read('again/merged.xlsx'), read('done/merged.xlsx'))
  save('decisions.json', JSON.stringify({ [id]: 0 }))
  assert.equal(json([...base, 'keep']).kept, 1)
  assert.equal(readGrid(openBook(read('keep/merged.xlsx')), '库存').rows[3].cells.get(6).v, 24)
  save('invalid.xlsx', 'broken')
  const more = ['merge', 'done/review.pigeon', 'invalid.xlsx']
  assert.equal(json([...more, '--out', 'warning'], 2).warnings, 1)
  missing('warning/merged.xlsx')
  assert.ok(json([...more, '--acknowledge-skips', '--out', 'ack']).merged)
  assert.deepEqual(read('ack/merged.xlsx'), read('done/merged.xlsx'))
  mkdirSync(join(root, 'noreplies'))
  run(['merge', master, 'noreplies', '--plan', plan, '--out', 'absent'], 1)
  missing('absent')
  run([...base, 'done'], 1)
  assert.deepEqual(read(master), original)
  assert.deepEqual(readdirSync(join(root, 'batch')).sort(), ['forms.zip', 'private.pigeon'])
  console.log(
    'Standalone CLI passed. Checked exits 0, 1 and 2, re-opening, mixed files, stale decisions and overwrite refusal.',
  )
} finally {
  rmSync(root, { recursive: true, force: true })
}
