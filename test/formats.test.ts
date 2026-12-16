import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openBook, readGrid } from '../src/core/read.ts'
import {
  dateISO,
  isoSerial,
  enc,
  digest,
  address,
  coord,
  display,
  type Value,
} from '../src/core/common.ts'
import { pack, unpack, text } from '../src/core/archive.ts'
import { patchBook } from '../src/core/patch.ts'
import { parseXml } from '../src/core/xml.ts'
import { csvGrid } from '../src/core/csv.ts'
import { formData, inspect, prepare } from '../src/core/plan.ts'
import { reconcile } from '../src/core/replies.ts'
import { tables } from '../src/core/write.ts'

const sheetPath = 'xl/worksheets/sheet1.xml'
const raw = () =>
  tables([
    {
      name: 'A',
      title: 'Test',
      cols: ['ID', 'Name', 'Value', 'State', 'Amount'].map((name) => ({ name })),
      data: [
        ['001', 'Will & Kit', 7, true, 45],
        ['002', 'Work', 4, false, null],
      ],
    },
  ])
function modify(bytes: Uint8Array, fn: (xml: string) => string, path = sheetPath) {
  const parts = unpack(bytes)
  parts[path] = enc.encode(fn(text(parts[path])))
  return pack(parts)
}

test('Excel references, serial dates and 1904 epoch stay explicit', () => {
  for (const col of [1, 26, 27, 703, 16384])
    assert.deepEqual(address(coord(1048576, col)), { row: 1048576, col })
  assert.throws(() => address('XFE1'))
  assert.equal(dateISO(60), '1900-02-29')
  assert.equal(isoSerial('1900-02-29'), undefined)
  assert.equal(isoSerial('1904-01-01', true), 0)
  assert.equal(isoSerial('2024-02-29')! - isoSerial('2024-02-29', true)!, 1462)
  assert.equal(isoSerial('2025-02-29'), undefined)
  assert.equal(display({ v: 43831, date: true }), '2020-01-01')
  assert.equal(display({ v: 7, format: '0000' }), '0007')
})
test('UTF-8 CSV, quoted lists, embedded newlines, doubled quotes, semicolon, tabs, GB18030', () => {
  const row = csvGrid(enc.encode('ID,Name,Note\r\n001,"one, two","will ""write""\r\nmore"\r\n')).rows[1]
  assert.deepEqual(
    [...row.cells.values()].map((c) => c.v),
    ['001', 'one, two', 'will "write"\r\nmore'],
  )
  for (const sep of [';', '\t'])
    assert.equal(csvGrid(enc.encode('A' + sep + 'B\nz' + sep + '9')).rows[1].cells.get(2)?.v, '9')
  assert.equal(csvGrid(new Uint8Array([0xd6, 0xd0, 0xce, 0xc4, 44, 65])).rows[0].cells.get(1)?.v, '中文')
  assert.throws(() => csvGrid(enc.encode('A,B\n1,"bad')), /quote/)
})
test('literal text, emitted XML and empty strings survive without introducing formulas', () => {
  const cases: Value[] = [
    '001',
    '0',
    ' + 12 ',
    '=SUM(A1:B5)',
    '<x>hello& 💌',
    '_x005F_',
    'a\rb\nc\t',
    'a\u0001b',
    true,
    false,
    0,
    -3.5,
    null,
  ]
  const file = tables([
    {
      name: 'A',
      title: 'Literal values',
      cols: [{ name: 'ID' }, { name: 'Value' }],
      data: cases.map((v, i) => [i, v]),
    },
  ])
  const list = readGrid(openBook(file), 'A')
    .rows.slice(3)
    .map((row) => row.cells.get(3))
  assert.ok(list.every((c) => c?.formula === undefined))
  assert.deepEqual(
    list.map((c) => c?.v),
    cases,
  )
})
test('only replace target values, add sparse cells in order, drop stale caches and keep other package parts', () => {
  const content = modify(raw(), (s) =>
    s
      .replace('<v>7</v>', '<f>F6-38</f><v>7</v>')
      .replace(/<c r="C7".*?<\/c>/, '')
      .replace(/<c r="F7"[^/]*\/>/, ''),
  )
  const zip = unpack(content)
  zip['xl/drawings/custom.bin'] = new Uint8Array([0x01, 0xff, 0x40])
  const book = openBook(pack(zip))
  const before = readGrid(book, 'A')
  const info = inspect(before)
  assert.equal(info.header, 5)
  assert.equal(info.headers[2].reason, 'formula')
  assert.throws(() => patchBook(book, 'A', [{ row: 6, col: 4, v: 4 }]), /formula/)
  const fresh = openBook(
    patchBook(book, 'A', [
      { row: 6, col: 6, v: 102 },
      { row: 7, col: 3, v: '👋' },
      { row: 7, col: 6, v: '=2+3' },
    ]),
  )
  const after = readGrid(fresh, 'A')
  assert.deepEqual(after.rows[4].cells.get(6)?.v, '=2+3')
  assert.equal(after.rows[4].cells.get(3)?.v, '👋')
  assert.equal(after.rows[3].cells.get(4)?.formula, 'F6-38')
  assert.equal(after.rows[3].cells.get(4)?.v, null)
  assert.deepEqual(fresh.parts['xl/drawings/custom.bin'], zip['xl/drawings/custom.bin'])
  assert.match(text(fresh.parts['xl/workbook.xml']), /fullCalcOnLoad="1"/)
})
test('read rich-text shared strings without phonetic annotations', () => {
  const z = unpack(raw())
  z['xl/_rels/workbook.xml.rels'] = enc.encode(
    text(z['xl/_rels/workbook.xml.rels']).replace(
      '</Relationships>',
      '<Relationship Id="r3" Type="urn:ooxml/sharedStrings" Target="/xl/sharedStrings.xml"/></Relationships>',
    ),
  )
  z['xl/sharedStrings.xml'] = enc.encode(
    '<sst><si><r><t>北</t></r><r><t>岸</t></r><rPh><t>phonetic</t></rPh></si></sst>',
  )
  z[sheetPath] = enc.encode(
    text(z[sheetPath]).replace(/<c r="C6".*?<\/c>/, '<c r="C6" t="s"><v>0</v></c>'),
  )
  assert.equal(readGrid(openBook(pack(z)), 'A').rows[3].cells.get(3)?.v, '北岸')
})
test('hidden rows, hidden columns, merged areas, macros and unsafe ZIP paths are refused or excluded', () => {
  const altered = modify(raw(), (s) =>
    s
      .replace('<row r="7"', '<row hidden="true" r="7"')
      .replace('<col min="3"', '<col hidden="1" min="3"')
      .replace('</sheetData>', '</sheetData><mergeCells><mergeCell ref="E6:F6"/></mergeCells>'),
  )
  const data = readGrid(openBook(altered), 'A')
  const catalog = inspect(data)
  assert.equal(catalog.count, 1)
  assert.deepEqual(
    catalog.headers.map((h) => h.reason),
    ['', 'hidden', '', 'merged', 'merged'],
  )
  const plan = {
    sheet: 'A',
    header: 5,
    keys: ['ID'],
    mode: 'tagged' as const,
    show: [],
    edit: [{ name: 'Value', rule: 'number' as const }],
  }
  assert.throws(() => prepare(data, { ...plan, show: ['Name'] }, digest(altered)), /Unavailable/)
  const form = formData(prepare(data, plan, digest(altered)), '')
  assert.equal(form.data.length, 1)
  assert.ok(!JSON.stringify(form).includes('Will'))
  assert.throws(() => openBook(pack({ ...unpack(raw()), 'xl/vbaProject.bin': 'macro' })), /macro/)
  assert.throws(() => unpack(pack({ '../other': 'a' })), /ZIP/)
  assert.throws(() => unpack(raw(), 8), /size/)
  const bad = pack({ file: 'abc' }, 0)
  bad[34] ^= 1
  assert.throws(() => unpack(bad), /damaged/)
  assert.throws(() => parseXml('<!DOCTYPE x><x/>', {}), /DTD/)
})
test('formula submissions do not merge from a cached value', () => {
  const source = raw(),
    grid = readGrid(openBook(source), 'A')
  const batch = prepare(
    grid,
    {
      sheet: 'A',
      mode: 'plain',
      keys: ['ID'],
      header: 5,
      edit: [{ name: 'Value', rule: 'number' }],
      show: [],
    },
    digest(source),
  )
  const data = modify(source, (s) => s.replace('<v>7</v>', '<f>1+1</f><v>2</v>'))
  const review = reconcile(batch, [{ name: 'edited.xlsx', bytes: data }])
  assert.equal(review.issues.find((i) => !i.info)?.reason, 'formula')
  assert.equal(review.changes.length, 0)
})

test('decimal zeros in row heights or column widths do not disclose invisible data', () => {
  const bytes = modify(raw(), (s) =>
    s
      .replace('r="7" ht="16"', 'r="7" ht="0.00"')
      .replace(/min="3" max="3" width="[0-9.]+"/, 'min="3" max="3" width="0.00"'),
  )
  const info = inspect(readGrid(openBook(bytes), 'A'))
  assert.equal(info.count, 1)
  assert.equal(info.hiddenRows, 1)
  assert.equal(info.headers[1].reason, 'hidden')
  assert.deepEqual(info.headers[1].sample, [])
})

test('CSV uses field structure and declared separators even when punctuation dominates a note', () => {
  for (const [sep, note] of [
    [';', '1,2,3,4,5,6,7'],
    ['\t', '1,2,3,4,5,6,7'],
    [',', 'a;b;c;d;e;f;g'],
  ]) {
    for (const directive of ['', 'sep=' + sep + '\r\n']) {
      const csv = directive + ['ID', 'Value', 'Note'].join(sep) + '\r\n' + ['001', '0', note].join(sep)
      const row = csvGrid(enc.encode(csv)).rows.at(-1)!
      assert.deepEqual(
        [...row.cells.values()].map((c) => c.v),
        ['001', '0', note],
      )
      assert.equal(row.n, directive ? 3 : 2)
    }
  }
  assert.throws(() => csvGrid(enc.encode('ID,Value\n1,"broken"x')), /closing CSV quote/)
})

test('Excel Unicode text with a BOM preserves Chinese labels, punctuation and IDs in either byte order', () => {
  for (const bigEndian of [false, true]) {
    const bytes = Buffer.from('\uFEFF工号\t备注\r\n001\t"已核对 📦\n下周,再验"', 'utf16le')
    if (bigEndian) bytes.swap16()
    const grid = csvGrid(bytes)
    assert.equal(grid.rows[0].cells.get(1)?.v, '工号')
    assert.equal(grid.rows[1].cells.get(1)?.v, '001')
    assert.equal(grid.rows[1].cells.get(2)?.v, '已核对 📦\n下周,再验')
    assert.throws(() => csvGrid(bytes.subarray(0, bytes.length - 1)))
  }
})

test('CSV matching prioritizes known headers over comma-heavy preambles in a regional export', () => {
  const bytes = raw()
  const batch = prepare(
    readGrid(openBook(bytes), 'A'),
    {
      sheet: 'A',
      header: 5,
      keys: ['ID'],
      show: [],
      edit: [{ name: 'Value', rule: 'number' }],
      mode: 'plain',
    },
    digest(bytes),
  )
  const csv = enc.encode(
    'Weekly, export, section, A\nA,B,C,D\nText, text, text, text\nID;Value;Note\n001;0;red,blue,green,orange\n002;7;one,two,three,four',
  )
  const report = reconcile(batch, [{ name: 'region.csv', bytes: csv }])
  assert.equal(report.received, 2)
  assert.equal(report.warnings, 0)
  assert.deepEqual(
    report.changes.map((c) => c.variants[0].v),
    [0, 7],
  )
  assert.equal(report.changes[0].variants[0].sources[0].cell, 'B5')
})
