import { test } from 'node:test'
import assert from 'node:assert/strict'
import { example, exampleFiles } from '../src/demo.ts'
import { unpack, pack, text } from '../src/core/archive.ts'
import { openBook, readGrid } from '../src/core/read.ts'
import { formData, formFiles } from '../src/core/plan.ts'
import { totals, selected } from '../src/core/output.ts'
import { resume, Session } from '../src/core/session.ts'
import { tables } from '../src/core/write.ts'
import { type Plan, type FileData, enc, local } from '../src/core/common.ts'
import { expand } from '../src/core/replies.ts'

const opts = { lang: 'en', decisions: {}, acknowledged: false } as const
for (const lang of ['en', 'zh'] as const) {
  const t = local(lang)
  test(
    lang + ' roundtrip: multiple versions, sorted rows, swapped columns, missing row, real zero',
    () => {
      const { master, session, replies } = example(lang)
      const { report } = session.receive(replies)
      assert.ok(report)
      assert.equal(report.received, 11)
      assert.equal(report.unanswered, 1)
      assert.equal(report.pending.length, 1)
      assert.equal(report.pending[0].label, '00112')
      assert.equal(report.changes.length, 12)
      assert.equal(report.conflicts, 1)
      assert.equal(report.warnings, 0)
      assert.deepEqual(
        report.changes[0].variants.map((p) => p.v),
        [21, 23],
      )
      assert.equal(report.changes[1].variants[0].sources.length, 2)
      assert.equal(report.changes[1].variants[0].v, 33)
      assert.throws(() => session.output({ ...opts, lang, kind: 'merged' }), /conflict/i)
      const choices = { [report.changes[0].id]: 2 }
      const fresh = resume(session.project(choices))
      assert.deepEqual(fresh.snapshot.decisions, choices)
      const saved = unpack(
        fresh.session.output({ ...opts, lang, kind: 'bundle', decisions: choices }).bytes,
      )
      const parts = Object.values(saved)
      assert.equal(parts.length, 2)
      const final = openBook(parts[0])
      const grid = readGrid(final, final.tabs[0].name)
      const summary = readGrid(final, t('Summary', '汇总'))
      assert.equal(summary.rows.at(-1)!.cells.get(4)?.formula, 'SUM(' + grid.name + '!F6:F17)')
      assert.equal(summary.rows.at(-1)!.cells.get(4)?.v, null)
      assert.equal(grid.rows[3].cells.get(9)?.formula, 'IF(ISNUMBER(F6),F6-E6,"")')
      const rows = grid.rows.filter((r) => r.n > 5)
      assert.deepEqual(
        rows.map((r) => r.cells.get(6)?.v),
        [23, 33, 80, 0, 6, 26, 28, 16, 19, 30, 22, null],
      )
      assert.equal(rows[0].cells.get(2)?.v, '00101')
      assert.equal(rows[0].cells.get(8)?.v, 'PRIVATE-800')
      assert.deepEqual(openBook(master.bytes).parts['xl/styles.xml'], final.parts['xl/styles.xml'])
      const audit = openBook(parts[1])
      assert.equal(audit.tabs.length, 4)
      const first = readGrid(audit, audit.tabs[0].name).rows.find((row) => row.n === 6)!
      assert.equal(first.cells.get(3)?.v, 'F6')
      assert.equal(first.cells.get(10)?.v, '23')
      assert.equal(first.cells.get(11)?.v, t('Not selected', '未采用'))
      const chase = unpack(session.output({ ...opts, kind: 'chase' }).bytes)
      assert.equal(Object.keys(chase).length, 1)
      assert.equal(
        readGrid(openBook(Object.values(chase)[0]), 'Reply')
          .rows.at(-1)
          ?.cells.get(2)?.v,
        '00112',
      )
      assert.equal(readGrid(openBook(master.bytes), grid.name).rows[3].cells.get(6)?.v, 24)
    },
  )
  test(lang + ' outgoing packages contain only their own rows and allowed columns', () => {
    const { session } = example(lang)
    const packets = formFiles(session.batch!, lang)
    assert.equal(Object.keys(packets).length, 3)
    for (const [i, bytes] of Object.values(packets).entries()) {
      const doc = openBook(bytes)
      assert.equal(doc.tabs.length, 1)
      const all = Object.values(doc.parts).map(text).join('')
      assert.equal(Object.keys(doc.parts).length, 6)
      assert.ok(
        !/PRIVATE-|Buyer notes|采购内部信息|master\.xlsx|<f>|<f |externalLink|hidden="1"/.test(all),
      )
      for (let j = 0; j < 12; j++)
        assert.equal(all.includes('>' + String(101 + j).padStart(5, '0') + '<'), Math.floor(j / 4) === i)
    }
    const sample = unpack(exampleFiles(lang))
    assert.ok(sample['collection.pigeon'])
    assert.equal(Object.keys(sample).filter((s) => s.startsWith('replies/')).length, 4)
  })
}
test('private snapshot rejects a changed file and does not restore stale choices', () => {
  const { session, replies } = example('en')
  const r = session.receive(replies).report!
  const choice = { [r.changes[0].id]: 2 }
  const old = session.project(choice)
  const parts = unpack(old)
  parts['files/1'] = replies[1].bytes
  assert.throws(() => resume(pack(parts)), /damaged/)
  const form = formData(session.batch!, 'Harbor')
  form.data[0][4] = 101
  const updated = session.receive([{ name: 'update.xlsx', bytes: tables([form]) }]).report!
  assert.equal(totals(updated, choice).unresolved, 1)
  assert.deepEqual(resume(session.project(choice)).snapshot.decisions, {})
  assert.deepEqual(resume(old).snapshot.decisions, choice)
})
test('import order never decides who wins and duplicate files are reported', () => {
  const { session, replies } = example('en')
  const a = session.receive(replies).report!
  const second = example('en').session
  const b = second.receive([...replies].reverse().concat(replies[0])).report!
  assert.deepEqual(
    a.changes.map((c) => c.id),
    b.changes.map((c) => c.id),
  )
  assert.equal(b.issues.at(-1)?.reason, 'duplicateFile')
  const choices = Object.fromEntries(b.changes.map((c) => [c.id, 0]))
  assert.equal(selected(b.changes[0], choices), 0)
  assert.deepEqual(totals(b, choices), { unresolved: 0, kept: 12, written: 0 })
})
test('mark an edited key, foreign collection, duplicate row, forbidden references and invalid counts', () => {
  const { session } = example('en')
  const f = formData(session.batch!, 'Harbor')
  f.data[0][0] = '00105'
  f.data[1][2] = 'renamed'
  f.data[2][4] = -5
  f.data.push(f.data[3].slice())
  const r = session.receive([{ name: 'a.xlsx', bytes: tables([f]) }]).report!
  assert.deepEqual(
    r.issues.map((i) => i.reason),
    ['wrongForm', 'readonly', 'invalidValue', 'duplicate', 'duplicate'],
  )
  assert.equal(r.changes.length, 0)
  assert.throws(() => session.output({ ...opts, kind: 'merged' }), /skipped/)
})
test('missing key, historical filename collisions, hidden rows and untrusted marker columns', () => {
  const { session, replies } = example('en')
  const f = formData(session.batch!, 'Harbor')
  f.data[0][0] = ''
  f.data[1][0] = '101'
  f.data[2][6] = 'retyped'
  let parts = unpack(tables([f]))
  const path = 'xl/worksheets/sheet1.xml'
  parts[path] = enc.encode(text(parts[path]).replace('<row r="9"', '<row hidden="1" r="9"'))
  const bad = { name: 'same.xlsx', bytes: pack(parts) }
  const r = session.receive([bad, ...replies.map((f) => ({ ...f, name: 'same.xlsx' }))]).report!
  assert.deepEqual(
    r.issues.slice(0, 4).map((i) => i.reason),
    ['invalidKey', 'unknown', 'wrongForm', 'hidden'],
  )
  assert.equal(new Set(r.files.map((f) => f.name)).size, 5)
  assert.equal(r.files.at(-1)?.name, 'same (5).xlsx')
})
test('plain mode accepts existing copies and multi-column keys even if fields move', () => {
  const cols = ['Store', 'ID', 'Counted', 'Item'].map((name) => ({ name }))
  const master = {
    name: 'base.xlsx',
    bytes: tables([
      {
        name: 'Stock',
        title: 'Inventory',
        cols,
        data: [
          ['A', '001', 42, 'Cup'],
          ['B', '001', 3, 'Cup'],
        ],
      },
    ]),
  }
  const session = new Session(master)
  const plan: Plan = {
    mode: 'plain',
    sheet: 'Stock',
    header: 5,
    keys: ['ID'],
    show: ['Item'],
    edit: [{ name: 'Counted', rule: 'count' }],
  }
  assert.throws(() => session.configure(plan), /Duplicate ID/)
  session.configure({ ...plan, keys: ['Store', 'ID'] })
  const reply: FileData = {
    name: 'C.csv',
    bytes: enc.encode('\uFEFFID,Counted,Store,Item\r\n001,0,B,Cup\r\n001,,A,Cup\r\n'),
  }
  const report = session.receive([reply]).report!
  assert.deepEqual(
    report.changes.map((r) => [r.ref, r.variants[0].v]),
    [['D7', 0]],
  )
  assert.equal(report.issues[0].reason, 'empty')
  const merged = openBook(session.output({ ...opts, kind: 'merged' }).bytes)
  assert.equal(readGrid(merged, 'Stock').rows[3].cells.get(4)?.v, 42)
  assert.equal(readGrid(merged, 'Stock').rows[4].cells.get(4)?.v, 0)
})
test('ZIP import ignores macOS sidecars, preserves source names and reports unreadable files', () => {
  const { session, replies } = example('en')
  const data = pack({
    'North/shop.xlsx': replies[0].bytes,
    '__MACOSX/not-real.xlsx': '',
    '~$shop.xlsx': '',
    'bad.xlsx': 'oops',
    'readme.txt': 'ignore',
  })
  const files = expand([{ name: 'gather.zip', bytes: data }])
  assert.deepEqual(
    files.map((f) => f.name),
    ['gather.zip/North/shop.xlsx', 'gather.zip/bad.xlsx'],
  )
  const r = session.receive(files).report!
  assert.equal(r.files[1].state, 'skip')
  assert.equal(r.warnings, 1)
  assert.throws(() => session.output({ ...opts, kind: 'merged' }), /skipped/)
  assert.ok(session.output({ ...opts, kind: 'merged', acknowledged: true }).bytes.length)
})
