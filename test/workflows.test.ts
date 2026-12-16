import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session, resume } from '../src/core/session.ts'
import { example } from '../src/demo.ts'
import { tables, type Table } from '../src/core/write.ts'
import { isoSerial, enc, display, type Plan, type Value } from '../src/core/common.ts'
import { openBook, readGrid } from '../src/core/read.ts'
import { formData, formFiles } from '../src/core/plan.ts'
import { pack, unpack, text } from '../src/core/archive.ts'
import { totals, selected } from '../src/core/output.ts'

const opts = { lang: 'en', acknowledged: false, decisions: {} } as const
const file = (name: string, sheet: Table) => ({ name: name + '.xlsx', bytes: tables([sheet]) })
const csv = (s: string) => ({ name: 'replied.csv', bytes: enc.encode(s) })
const master = (rows: Value[][], titles = ['ID', 'Group', 'Qty', 'Remark']) =>
  new Session(
    file('ledger', {
      name: 'Ledger',
      title: 'Updates',
      cols: titles.map((name) => ({ name })),
      data: rows,
    }),
  )
const plain: Plan = {
  sheet: 'Ledger',
  header: 5,
  keys: ['ID'],
  group: 'Group',
  show: [],
  edit: [{ name: 'Qty', rule: 'count', required: true }],
  mode: 'plain',
}

test('invalid plan fields and a failed reconfiguration leave the last working collection intact', () => {
  const { session, replies, plan } = example('zh')
  const s = session.receive(replies)
  const decisions = { [s.report!.changes[0].id]: 2 }
  const before = session.project(decisions)
  assert.equal(session.setup('库存', 5, 15).catalog?.count, 10)
  assert.ok(session.setup('库存', 100).problem)
  for (const override of [
    { keys: [null] },
    { show: 'x' },
    { keys: [] },
    { edit: [false] },
    { header: undefined },
    { edit: [{ name: '实盘数', rule: 'number', required: 'false' }] },
    { edit: [{ name: '采购', rule: 'weird' }] },
    { keys: ['品名'] },
    { group: 'never' },
  ]) {
    assert.throws(() => session.configure({ ...plan, ...override } as Plan))
  }
  assert.deepEqual(before, session.project(decisions))
  assert.equal(resume(before).snapshot.report?.received, 11)
})
test('auto-suggestions avoid incidental names and phone numbers even when unique', () => {
  const s = master(
    [
      ['Mira', '5551234', 'Park'],
      ['Kai', '5551235', 'Slope'],
    ],
    ['Name', 'Phone Number', 'Store owner'],
  )
  const c = s.setup().catalog!
  assert.equal(c.suggestedKey, '')
  assert.equal(c.suggestedGroup, '')
  const s2 = master([
    ['A', 'East', 1],
    ['B', 'West', 2],
  ])
  assert.equal(s2.setup().catalog?.suggestedKey, 'ID')
  assert.equal(s2.catalog?.suggestedGroup, 'Group')
})
test('edits can be withdrawn, identical repeats retain a choice, new alternatives reopen it', () => {
  const { session, replies } = example('en')
  const first = session.receive(replies).report!.changes[0]
  const selectedValues = { [first.id]: 2 }
  const same = formData(session.batch!, 'Harbor')
  same.data = same.data.slice(0, 1)
  same.data[0][4] = 23
  const repeated = session.receive([file('other', same)]).report!
  assert.equal(repeated.changes[0].id, first.id)
  assert.equal(selected(repeated.changes[0], selectedValues), 2)
  assert.equal(repeated.changes[0].variants[1].sources.length, 2)
  same.data[0][4] = 25
  const changed = session.receive([file('recount3', same)]).report!
  assert.equal(totals(changed, selectedValues).unresolved, 1)
  assert.notEqual(changed.changes[0].id, first.id)
  assert.throws(() => session.output({ ...opts, kind: 'merged', decisions: selectedValues }), /conflict/)
  assert.deepEqual(resume(session.project(selectedValues)).snapshot.decisions, {})
  session.receive([], undefined, 5)
  assert.equal(session.report!.changes[0].id, first.id)
})
test('one missing required field affects only its record and can be completed later', () => {
  const s = master([
    ['001', 'A', null, ''],
    ['002', 'B', 7, ''],
    ['003', 'A', 5, ''],
  ])
  s.configure(plain)
  const report = s.receive([csv('ID,Qty\n003,\n001,0\n002,7')]).report!
  assert.equal(report.received, 3)
  assert.deepEqual(
    report.pending.map((r) => r.label),
    ['003'],
  )
  assert.deepEqual(report.pending[0].fields, ['Qty'])
  assert.equal(report.changes.length, 1)
  assert.equal(report.changes[0].variants[0].v, 0)
  const missing = unpack(s.output({ ...opts, kind: 'chase' }).bytes)
  assert.equal(Object.keys(missing).length, 1)
  assert.equal(
    readGrid(openBook(Object.values(missing)[0]), 'Reply')
      .rows.at(-1)
      ?.cells.get(2)?.v,
    '003',
  )
  const done = s.receive([csv('ID,Qty\n003,0')]).report!
  assert.equal(done.pending.length, 0)
  assert.throws(() => s.output({ ...opts, kind: 'chase' }), /outstanding/)
  const out = readGrid(openBook(s.output({ ...opts, kind: 'merged' }).bytes), 'Ledger')
  assert.deepEqual(
    out.rows.slice(3).map((r) => r.cells.get(4)?.v),
    [0, 7, 0],
  )
})
test('incomplete, invalid or completely unrecognized replies require deliberate handling', () => {
  const s = master([
    ['x', 'A', 7, ''],
    ['y', 'A', 1, ''],
  ])
  s.configure(plain)
  const partial = s.receive([csv('Qty,ID\n4,x\n-3,y\n2.5,other')]).report!
  assert.equal(partial.warnings, 2)
  assert.throws(() => s.output({ ...opts, kind: 'bundle' }), /skipped/)
  const result = s.output({ ...opts, kind: 'merged', acknowledged: true })
  assert.deepEqual(
    readGrid(openBook(result.bytes), 'Ledger')
      .rows.slice(3)
      .map((r) => r.cells.get(4)?.v),
    [4, 1],
  )
  s.receive([csv('Qty,ID\n1,missing')], undefined, 0)
  assert.throws(() => s.output({ ...opts, kind: 'merged', acknowledged: true }), /No matching/)
})
test('types are stable after untouched forms cycle through text-formatted and ID cells', () => {
  const s = master([
    ['0001', 'A', 12, 'foo'],
    ['0002', 'B', 0, '=2+2'],
  ])
  s.configure({
    ...plain,
    mode: 'tagged',
    edit: [
      { name: 'Qty', rule: 'text' },
      { name: 'Remark', rule: 'same' },
    ],
  })
  const forms = Object.entries(formFiles(s.batch!)).map(([name, bytes]) => ({ name, bytes }))
  const stat = s.receive(forms).report!
  assert.equal(stat.received, 2)
  assert.equal(stat.warnings, 0)
  assert.equal(stat.changes.length, 0)
  const grid = readGrid(openBook(s.output({ ...opts, kind: 'merged' }).bytes), 'Ledger')
  assert.equal(grid.rows[3].cells.get(4)?.v, 12)
  assert.equal(grid.rows[4].cells.get(5)?.v, '=2+2')
  assert.equal(grid.rows[4].cells.get(5)?.formula, undefined)
})
test('dates work across workbook epochs and bad calendar days are never written', () => {
  for (const epoch of [true, false]) {
    const s = new Session(
      file('calendar', {
        name: 'Ledger',
        title: 'Scheduling',
        date1904: epoch,
        cols: [{ name: 'ID' }, { name: 'Due', date: true }, { name: 'Ref', date: true }],
        data: [
          ['01', isoSerial('2024-02-29', epoch)!, isoSerial('2024-03-01', epoch)!],
          ['02', null, isoSerial('2024-03-02', epoch)!],
        ],
      }),
    )
    const info = s.configure({
      ...plain,
      group: undefined,
      show: ['Ref'],
      edit: [{ name: 'Due', rule: 'date', required: true }],
    })
    assert.deepEqual(info.previews![0][0], ['01', '2024-03-01', '2024-02-29'])
    const sheet: Table = {
      name: 'Reply',
      title: 'Different epoch',
      date1904: !epoch,
      cols: [{ name: 'ID' }, { name: 'Due', date: true }, { name: 'Ref', date: true }],
      data: [
        ['01', isoSerial('2027-05-11', !epoch)!, isoSerial('2024-03-01', !epoch)!],
        ['02', '2027-02-29', isoSerial('2024-03-02', !epoch)!],
      ],
    }
    const r = s.receive([file('reply', sheet)]).report!
    assert.equal(r.changes[0].variants[0].label, '2027-05-11')
    assert.equal(r.issues[0].reason, 'invalidValue')
    assert.equal(r.pending[0].label, '02')
    const final = readGrid(
      openBook(s.output({ ...opts, kind: 'merged', acknowledged: true }).bytes),
      'Ledger',
    )
    assert.equal(display(final.rows[3].cells.get(3), epoch), '2027-05-11')
    assert.equal(final.rows[4].cells.get(3)?.v, null)
  }
})
test('formula-like CSV input remains literal in both the merged sheet and audit workbook', () => {
  const s = master([
    ['001', 'A', 12, ''],
    ['002', 'A', 4, ''],
  ])
  s.configure({ ...plain, edit: [{ name: 'Remark', rule: 'text' }] })
  const r = s.receive([csv('ID,Remark\n001,"=1+2"\n002,"+4"')])
  assert.equal(r.report?.warnings, 0)
  const parts = unpack(s.output({ ...opts, kind: 'bundle' }).bytes)
  for (const bytes of Object.values(parts)) {
    const xml = text(openBook(bytes).parts['xl/worksheets/sheet1.xml'])
    assert.doesNotMatch(xml, /<f(?:\s|>)/)
    assert.match(xml, />=1\+2</)
  }
})
test('unsupported or damaged archives do not displace a prior receipt', () => {
  const s = master([['a', 'A', 7, '']])
  s.configure(plain)
  s.receive([csv('ID,Qty\na,3')])
  const before = s.project({})
  const bytes = pack({ 'data.csv': 'ID,Qty\na,9' }, 0)
  const corrupt = bytes.slice()
  corrupt[39] ^= 1
  assert.throws(() => s.receive([{ name: 'bad.zip', bytes: corrupt }]))
  assert.throws(() => unpack(bytes, 3))
  assert.deepEqual(s.project({}), before)
})

// Reproducible permutations of every row, ID, field and file. The expected
// result is derived from the source index, independent of the matching code.
test('seeded permutation roundtrips with repeated SKUs and composite record IDs', () => {
  let seed = 94173
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function shuffle<T>(a: T[]) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  for (let run = 0; run < 20; run++) {
    const groups = 3 + Math.floor(random() * 4),
      count = groups * 12
    const q = (i: number) => ((run + i) * 7) % 19
    const data = Array.from({ length: count }, (_, i) => [
      String(Math.floor(i / groups)).padStart(3, '0'),
      'Shop ' + (i % groups),
      null,
      'keep-' + i,
    ])
    const s = master(data)
    s.configure({ ...plain, keys: ['Group', 'ID'], mode: 'tagged' })
    const returns = Array.from(s.batch!.groups.keys(), (group, g) => {
      const form = formData(s.batch!, group)
      const order = shuffle(form.cols.map((_, i) => i))
      const rows = form.data.map((row, r) => {
        row[2] = q(r * groups + g)
        return order.map((i) => row[i])
      })
      return file('v' + g, { ...form, cols: order.map((i) => form.cols[i]), data: shuffle(rows) })
    })
    const r = s.receive(shuffle(returns)).report!
    assert.equal(r.warnings, 0)
    assert.equal(r.changes.length, count)
    const grid = readGrid(openBook(s.output({ ...opts, kind: 'merged' }).bytes), 'Ledger')
    grid.rows.slice(3).forEach((row, i) => {
      assert.equal(row.cells.get(4)?.v, q(i))
      assert.equal(row.cells.get(5)?.v, 'keep-' + i)
    })
  }
})

test('reusing a plan on a later workbook applies the current range, preserves role order, and ignores unknown options', () => {
  const s = master([
    ['1', 'A', 4, 'first'],
    ['2', 'A', 5, 'next'],
    ['3', 'B', 6, 'last'],
  ])
  const plan = {
    ...plain,
    keys: ['Group', 'ID'],
    sheet: 'Previous',
    header: 1,
    end: 3,
    extra: 'unused',
    edit: [{ name: 'Remark', rule: 'text', extra: 'hidden' }, ...plain.edit],
  }
  const suggestion = s.suggest(enc.encode(JSON.stringify(plan)), 'Ledger', 5, 8).suggestion!
  assert.equal(s.batch, undefined)
  assert.deepEqual(suggestion.keys, ['Group', 'ID'])
  assert.doesNotMatch(JSON.stringify(suggestion), /unused|hidden/)
  assert.equal(suggestion.header, 5)
  assert.equal(suggestion.end, 8)
  const snapshot = s.configure(suggestion)
  assert.equal(snapshot.catalog?.count, 3)
  assert.deepEqual(snapshot.columns, ['Group', 'ID', 'Remark', 'Qty'])
  assert.throws(() => s.suggest(enc.encode('{'), 'Ledger', 5, 8), /JSON/)
  assert.throws(
    () => s.suggest(enc.encode(JSON.stringify({ ...plan, keys: ['Missing'] })), 'Ledger', 5, 8),
    /Unavailable/,
  )
  assert.deepEqual(s.snapshot().plan, suggestion)
})

test('mixed text and numeric proposals with identical labels stay distinct in decisions and review files', () => {
  const s = master([['01', 'A', null, '']])
  s.configure({ ...plain, edit: [{ name: 'Qty', rule: 'same' }] })
  const f = file('one', {
    name: 'Ledger',
    title: 'One',
    cols: [{ name: 'ID' }, { name: 'Qty' }],
    data: [['01', 12]],
  })
  const change = s.receive([f, csv('ID,Qty\n01,12')]).report!.changes[0]
  assert.equal(change.variants.length, 2)
  assert.deepEqual(
    change.variants.map((v) => v.v),
    ['12', 12],
  )
  const audit = readGrid(openBook(s.output({ ...opts, kind: 'audit' }).bytes), 'Changes')
  assert.deepEqual(
    audit.rows.slice(3).map((r) => r.cells.get(16)?.v),
    ['Text', 'Number'],
  )
  const written = readGrid(
    openBook(s.output({ ...opts, kind: 'merged', decisions: { [change.id]: 2 } }).bytes),
    'Ledger',
  )
  assert.equal(written.rows[3].cells.get(4)?.v, 12)
})
test('ambiguous precision and numeric underflow are flagged rather than rounded', () => {
  const s = master([
    ['01', 'A', 5, ''],
    ['02', 'A', 6, ''],
    ['03', 'A', 7, ''],
    ['04', 'A', 8, ''],
  ])
  s.configure({ ...plain, edit: [{ name: 'Qty', rule: 'number' }] })
  const { report } = s.receive([
    csv('ID,Qty\n01,0.12345678901234567\n02,1e-999\n03,1.2300000000000000000\n04,0.0'),
  ])
  assert.equal(report!.warnings, 2)
  assert.deepEqual(
    report!.changes.map((c) => c.variants[0].v),
    [1.23, 0],
  )
})
