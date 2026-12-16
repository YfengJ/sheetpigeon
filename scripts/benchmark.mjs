// Repeatable end-to-end check. No input files, network or store data needed.
// node --experimental-strip-types scripts/benchmark.mjs [groups=100] [rowsPerGroup=100]
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { Session } from '../src/core/session.ts'
import { formData } from '../src/core/plan.ts'
import { tables } from '../src/core/write.ts'
import { unpack, text, pack } from '../src/core/archive.ts'
import { openBook, readGrid } from '../src/core/read.ts'
import { totals } from '../src/core/output.ts'
const groups = Number(process.argv[2] ?? 100)
const size = Number(process.argv[3] ?? 100)
const count = groups * size
assert.ok(Number.isInteger(groups) && groups >= 2 && groups <= 199)
assert.ok(Number.isInteger(size) && size >= 4 && count <= 50000)
const id = (i) => String(i + 1).padStart(6, '0')
const location = (i) => 'Store ' + String((i % groups) + 1).padStart(3, '0')
const quantity = (i) => (i * 3) % 95
const head = ['SKU', 'Store', 'Item', 'Stock', 'Private']
const master = {
  name: 'Inventory.xlsx',
  bytes: tables([
    {
      name: 'Inventory',
      title: 'End-of-day stocktake',
      cols: head.map((name) => ({ name })),
      data: Array.from({ length: count }, (_, i) => [
        id(i),
        location(i),
        'Paper ' + i,
        i === 0 ? 42 : null,
        'DO-NOT-SEND-' + i,
      ]),
    },
  ]),
}
const timing = {}
let start = performance.now()
function measure(stage) {
  const now = performance.now()
  timing[stage] = Math.round(now - start)
  start = now
}
const session = new Session(master)
session.configure({
  sheet: 'Inventory',
  header: 5,
  keys: ['SKU'],
  group: 'Store',
  show: ['Item'],
  edit: [{ name: 'Stock', rule: 'count', required: true }],
  mode: 'tagged',
})
const opts = { lang: 'en', decisions: {}, acknowledged: false }
measure('openAndConfigure')
const forms = unpack(session.output({ ...opts, kind: 'forms' }).bytes)
measure('split')
assert.equal(Object.keys(forms).length, groups)
const returns = {}
for (const [k, g] of [...session.batch.groups.keys()].entries()) {
  const form = formData(session.batch, g)
  const raw = openBook(forms[Object.keys(forms)[k]])
  const xml = Object.values(raw.parts).map(text).join('')
  assert.ok(!xml.includes('DO-NOT-SEND-'))
  assert.equal(readGrid(raw, 'Reply').rows.filter((r) => r.n > 5).length, size)
  // All groups reorder columns and reverse row order.
  const order = [2, 4, 3, 1, 0]
  const data = form.data
    .map((row) => {
      const i = Number(row[0]) - 1
      row[3] = quantity(i)
      return order.map((pos) => row[pos])
    })
    .reverse()
  // Last store misses one row. First store sends a recount for one item.
  if (k === groups - 1) data.shift()
  const sheet = { ...form, cols: order.map((pos) => form.cols[pos]), data }
  returns[g + '.xlsx'] = tables([sheet])
  if (!k) {
    const first = data.at(-1).slice()
    first[2] = 7
    returns['recount.xlsx'] = tables([{ ...sheet, data: [first] }])
  }
}
const bytes = pack(returns, 0)
measure('verifyOutboundAndSimulateReplies')
const { report } = session.receive([{ name: 'replies.zip', bytes }])
measure('readAndMatch')
assert.equal(report.pending.length, 1)
assert.equal(report.pending[0].label, id(count - 1))
assert.equal(report.changes.length, count - 1)
assert.equal(report.received, count - 1)
assert.equal(report.conflicts, 1)
assert.equal(report.warnings, 0)
assert.equal(report.changes[0].variants[0].v, 0)
assert.equal(report.changes[0].variants[1].v, 7)
assert.equal(totals(report, {}).unresolved, 1)
const decisions = { [report.changes[0].id]: 1 }
const results = unpack(session.output({ ...opts, kind: 'bundle', decisions }).bytes)
measure('writeResultsAndAudit')
const book = openBook(results['Inventory-merged.xlsx'])
const rows = readGrid(book, 'Inventory').rows.filter((r) => r.n > 5)
assert.equal(rows.length, count)
for (const [i, row] of rows.entries()) {
  assert.equal(row.cells.get(2).v, id(i))
  assert.equal(row.cells.get(5).v, i === count - 1 ? null : quantity(i))
  assert.equal(row.cells.get(6).v, 'DO-NOT-SEND-' + i)
}
const audit = openBook(results['Inventory-review.xlsx'])
const changes = audit.tabs
  .filter((t) => t.name.startsWith('Changes'))
  .reduce((n, tab) => n + readGrid(audit, tab.name).rows.filter((r) => r.n > 5).length, 0)
assert.equal(changes, count)
measure('independentReadback')
console.log(
  JSON.stringify(
    {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      rows: count,
      groups,
      files: report.files.length,
      changes: report.changes.length,
      conflicts: report.conflicts,
      pending: report.pending.length,
      warnings: report.warnings,
      milliseconds: timing,
      peakRSSMiB: Math.round(process.resourceUsage().maxRSS / 1024),
    },
    null,
    2,
  ),
)
