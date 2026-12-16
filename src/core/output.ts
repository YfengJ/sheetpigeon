import { local, need, storageType, type Edit, type Lang, type Value } from './common.ts'
import { reasons, type Change, type Report } from './replies.ts'
import type { Batch } from './plan.ts'
import { tables, type Table } from './write.ts'
import { patchBook } from './patch.ts'
import { openBook, readGrid, type Book } from './read.ts'

// 0 keeps the master, 1..N select a distinct proposed value. The change ID
// includes its proposals, so a later, different reply invalidates a decision.
export type Decisions = Record<string, number>
export function selected(change: Change, decisions: Decisions) {
  const i = decisions[change.id]
  if (Number.isInteger(i) && i >= 0 && i <= change.variants.length) return i
  return change.variants.length === 1 ? 1 : -1
}
export function totals(report: Report, decisions: Decisions) {
  let unresolved = 0,
    kept = 0,
    written = 0
  for (const c of report.changes) {
    const pick = selected(c, decisions)
    if (pick === 0) kept++
    else if (pick === -1) unresolved++
    else written++
  }
  return { unresolved, kept, written }
}
export function changesToEdits(report: Report, decisions: Decisions) {
  const edits: Edit[] = []
  for (const c of report.changes) {
    const pick = selected(c, decisions)
    need(pick !== -1, 'Decide each conflict before exporting.', '请先处理所有冲突。')
    if (pick > 0) edits.push({ row: c.row, col: c.col, v: c.variants[pick - 1].v })
  }
  return edits
}
export function result(
  book: Book,
  batch: Batch,
  report: Report,
  decisions: Decisions,
  acknowledged: boolean,
) {
  need(report.received, 'No matching rows were returned.', '还没有能匹配的回表行。')
  need(
    !report.warnings || acknowledged,
    'Review the skipped items before exporting.',
    '导出前请检查已跳过的异常。',
  )
  const edits = changesToEdits(report, decisions)
  const bytes = patchBook(book, batch.grid.name, edits)
  // Read back the actual ZIP we will return, not the input model in memory.
  const grid = readGrid(openBook(bytes), batch.grid.name)
  const index = new Map(grid.rows.map((row) => [row.n, row]))
  for (const e of edits) {
    const c = index.get(e.row)?.cells.get(e.col)
    need(
      c && c.v === e.v && c.formula === undefined,
      'The saved workbook did not pass verification.',
      '导出后的数据校验失败。',
    )
  }
  return bytes
}
export function audit(batch: Batch, report: Report, decisions: Decisions, lang: Lang) {
  const t = local(lang)
  function table(name: string, title: string, cols: string[], data: Value[][]): Table {
    return { name, title, cols: cols.map((name) => ({ name })), data }
  }
  const edits: Value[][] = []
  for (const c of report.changes) {
    const pick = selected(c, decisions)
    const final = pick === -1 ? null : pick === 0 ? c.before : c.variants[pick - 1].label
    c.variants.forEach((v, i) => {
      for (const src of v.sources)
        edits.push([
          batch.grid.name,
          c.ref,
          c.key,
          c.group,
          c.context,
          c.field,
          c.before,
          v.label,
          final,
          pick < 0
            ? t('Pending', '未决')
            : pick === 0
              ? t('Kept master', '保留总表')
              : pick === i + 1
                ? t('Applied', '采用')
                : t('Not selected', '未采用'),
          src.file,
          src.sheet,
          src.cell,
          storageType(c.old, lang),
          storageType(v.v, lang),
          pick < 0 ? '' : storageType(pick === 0 ? c.old : c.variants[pick - 1].v, lang),
        ])
    })
  }
  const props = (en: string, zh: string) => t(en, zh).split('|')
  const tablesOut = [
    table(
      t('Changes', '改动明细'),
      t('Proposed changes and decisions', '各份回表的填报值和取舍'),
      props(
        'Master sheet|Cell|ID|Group|Context|Column|Original|Submitted|Final|Decision|Source file|Source sheet|Source cell|Original type|Submitted type|Final type',
        '总表工作表|总表位置|编号|分组|参照信息|列名|原值|填报值|最终值|处理方式|来源文件|来源工作表|来源位置|原值类型|填报类型|最终类型',
      ),
      edits,
    ),
    table(
      t('Skipped', '跳过记录'),
      t('Skipped items and notes', '未采用的数据和处理说明'),
      props(
        'Level|Reason|Source file|Source sheet|Location|ID|Column|Received',
        '级别|原因|来源文件|来源工作表|位置|编号|列名|收到的值',
      ),
      report.issues.map((i) => [
        i.info ? t('Note', '说明') : t('Review', '需核查'),
        (i.message ?? reasons[i.reason])[lang],
        i.source.file,
        i.source.sheet,
        i.source.cell,
        i.key,
        i.field,
        i.seen,
      ]),
    ),
    table(
      t('Outstanding', '待收清单'),
      t('Rows missing a reply or required field', '尚未回收或缺少必填项的行'),
      props('Group|ID|Context|Master row|Missing fields', '分组|编号|参照信息|总表行号|缺少的列'),
      report.pending.map((r) => [
        r.group,
        r.label,
        r.context,
        r.row,
        r.fields.join(', ') || t('Whole row', '整行'),
      ]),
    ),
    table(
      t('Sources', '来源文件'),
      t('Reply files and matched rows', '回表文件与匹配结果'),
      props(
        'File|Sheet|Rows matched|Proposals|Warnings|Status',
        '文件|工作表|匹配行数|提出改动数|异常数|状态',
      ),
      report.files.map((f) => [
        f.name,
        f.sheet,
        f.matched,
        f.proposed,
        f.issues,
        f.state === 'ok'
          ? t('Read', '已读取')
          : f.state === 'skip'
            ? t('Skipped', '已跳过')
            : t('Partial', '部分采用'),
      ]),
    ),
  ]
  // A review record is much wider than its source row. Keep each tab readable
  // even if several recipients propose values for every row in a large batch.
  return tables(
    tablesOut.flatMap((table) => {
      const limit = 40000
      if (table.data.length <= limit) return [table]
      return Array.from({ length: Math.ceil(table.data.length / limit) }, (_, i) => ({
        ...table,
        name: table.name + ' ' + (i + 1),
        data: table.data.slice(i * limit, (i + 1) * limit),
      }))
    }),
  )
}
