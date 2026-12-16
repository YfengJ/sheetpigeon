import { enc, local, type Lang, type Plan, type FileData } from './core/common.ts'
import { tables, type Column } from './core/write.ts'
import { Session } from './core/session.ts'
import { formData } from './core/plan.ts'
import { pack, unpack, text } from './core/archive.ts'
import { xml } from './core/xml.ts'

// Only the built-in fictional master gets formulas. The outgoing form writer
// accepts values only, including for text that starts with an equals sign.
function calculatedSample(bytes: Uint8Array, lang: Lang) {
  const parts = unpack(bytes)
  const inventory = 'xl/worksheets/sheet1.xml',
    summary = 'xl/worksheets/sheet2.xml'
  const sheet = local(lang)('Inventory', '库存')
  const formula = (ref: string, expression: string, cached: number | null) =>
    '<c r="' +
    ref +
    '" s="9"' +
    (cached === null ? ' t="str"' : '') +
    '><f>' +
    xml(expression) +
    '</f><v>' +
    (cached ?? '') +
    '</v></c>'
  let items = text(parts[inventory]),
    stats = text(parts[summary])
  for (let r = 6; r <= 17; r++) {
    const ref = 'I' + r
    items = items.replace(
      '<c r="' + ref + '" s="9"/>',
      formula(ref, 'IF(ISNUMBER(F' + r + '),F' + r + '-E' + r + ',"")', r === 6 ? 0 : null),
    )
  }
  for (let group = 0; group < 4; group++) {
    const r = group + 6,
      lo = group === 3 ? 6 : 6 + group * 4,
      hi = group === 3 ? 17 : lo + 3
    const range = (c: string) => sheet + '!' + c + lo + ':' + c + hi
    const perStore = group === 3 ? 12 : 4
    const reported = group === 0 || group === 3 ? 1 : 0
    const fixed: [string, string, number][] = [
      ['C', 'COUNT(' + range('F') + ')', reported],
      ['D', 'SUM(' + range('F') + ')', reported * 24],
      ['E', perStore + '-C' + r, perStore - reported],
      ['F', 'SUM(' + range('I') + ')', 0],
    ]
    for (const [col, expr, cache] of fixed) {
      const ref = col + r
      stats = stats.replace('<c r="' + ref + '" s="9"/>', formula(ref, expr, cache))
    }
  }
  parts[inventory] = enc.encode(items)
  parts[summary] = enc.encode(stats)
  return pack(parts)
}

// Real XLSX bytes travel through the very same path as an uploaded collection.
export function example(lang: Lang) {
  const t = local(lang)
  const title = t('Weekly stocktake', '每周门店盘点')
  const sheet = t('Inventory', '库存')
  const fields = t(
    'Stock ID|Store|Product|Expected|Counted|Note|Buyer notes|Difference',
    '货号|门店|品名|账面数|实盘数|备注|采购内部信息|差异',
  ).split('|')
  const [id, store, product, expected, count, note] = fields
  const items = t(
    'Canvas tote|Pocket notebook|Ink pen|Kraft folder',
    '帆布袋|口袋笔记本|墨水笔|牛皮纸夹',
  ).split('|')
  const locations = t('Harbor|Maple|Lakeside', '北岸店|枫林店|湖畔店').split('|')
  const qty = [24, 35, 80, 9, 7, 26, 31, 15, 20, 32, 16, 18]
  const totals = [21, 33, 80, 0, 6, 26, 28, 16, 19, 30, 22, 17]
  const cols: Column[] = fields.map((name, i) => ({
    name,
    text: i === 0,
    edit: i === 4 ? 'count' : i === 5 ? 'text' : undefined,
  }))
  const data = qty.map((q, i) => [
    String(101 + i).padStart(5, '0'),
    locations[Math.floor(i / 4)],
    items[i % 4],
    q,
    i === 0 ? 24 : null,
    '',
    'PRIVATE-' + (800 + i),
  ])
  const totalsSheet = {
    name: t('Summary', '汇总'),
    title: t('Stocktake by store', '各门店盘点汇总'),
    subtitle: t('Differences include counted items only.', '差异仅统计已填报的货品。'),
    cols: t(
      'Store|Rows counted|Units counted|Missing rows|Net difference',
      '门店|已盘点行|实盘总数|待盘点行|数量差异',
    )
      .split('|')
      .map((name) => ({ name, width: 20 })),
    data: [...locations, t('All stores', '全部门店')].map((name) => [name, null, null, null, null]),
  }
  const master = {
    name: title + '.xlsx',
    bytes: calculatedSample(tables([{ name: sheet, title, cols, data }, totalsSheet]), lang),
  }
  const plan: Plan = {
    sheet,
    header: 5,
    keys: [id],
    group: store,
    show: [product, expected],
    edit: [
      { name: count, rule: 'count', required: true },
      { name: note, rule: 'text' },
    ],
    mode: 'tagged',
  }
  const session = new Session(master)
  session.configure(plan)
  const replies: FileData[] = []
  for (const [i, group] of locations.entries()) {
    const table = formData(session.batch!, group, lang)
    table.data.forEach((row, j) => (row[4] = totals[i * 4 + j]))
    if (i === 0) table.data[3][5] = t('Awaiting delivery', '待到货')
    if (i === 1) {
      table.data.reverse()
      const order = [1, 2, 0, 4, 3, 5, 6]
      table.cols = order.map((j) => table.cols[j])
      table.data = table.data.map((row) => order.map((j) => row[j]))
    }
    if (i === 2) table.data.pop()
    replies.push({ name: group + (i ? '' : t('-first', '-初盘')) + '.xlsx', bytes: tables([table]) })
    if (i === 0) {
      const second = { ...table, data: table.data.slice(0, 2).map((row) => row.slice()) }
      second.data[0][4] = 23
      replies.push({ name: group + t('-recount', '-复盘') + '.xlsx', bytes: tables([second]) })
    }
  }
  return { master, plan, replies, session }
}
export function exampleFiles(lang: Lang) {
  const { master, plan, replies, session } = example(lang)
  return pack(
    {
      [master.name]: master.bytes,
      'sheetpigeon.json': JSON.stringify(plan, null, 2),
      'collection.pigeon': session.project({}),
      ...Object.fromEntries(replies.map((file) => ['replies/' + file.name, file.bytes])),
    },
    0,
  )
}
