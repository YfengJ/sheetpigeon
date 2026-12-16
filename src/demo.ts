import { local, type Lang, type Plan, type FileData } from './core/common.ts'
import { tables, type Column } from './core/write.ts'
import { Session } from './core/session.ts'
import { formData } from './core/plan.ts'
import { pack } from './core/archive.ts'

// Real XLSX bytes travel through the very same path as an uploaded collection.
export function example(lang: Lang) {
  const t = local(lang)
  const title = t('Weekly stocktake', '每周门店盘点')
  const sheet = t('Inventory', '库存')
  const fields = t(
    'Stock ID|Store|Product|Expected|Counted|Note|Buyer notes',
    '货号|门店|品名|账面数|实盘数|备注|采购内部信息',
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
  const master = { name: title + '.xlsx', bytes: tables([{ name: sheet, title, cols, data }]) }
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
