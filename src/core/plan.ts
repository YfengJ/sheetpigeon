import {
  cleanHeading,
  colName,
  coord,
  blank,
  digest,
  display,
  headingKey,
  local,
  limits,
  need,
  safeName,
  TAG,
  type Cell,
  type Grid,
  type Lang,
  type Plan,
  type Row,
  type Rule,
  type Value,
} from './common.ts'
import { type Column, tables } from './write.ts'
import { pack } from './archive.ts'

export type FieldInfo = {
  name: string
  index: number
  letter: string
  sample: string[]
  empty: number
  repeats: number
  reason: 'hidden' | 'formula' | 'merged' | 'duplicate' | 'reserved' | 'error' | 'precision' | ''
  kind: 'number' | 'text' | 'date' | 'other'
}
export type Catalog = {
  headers: FieldInfo[]
  first: number
  last: number
  end: number
  header: number
  count: number
  hiddenRows: number
  hiddenCols: number
  suggestedKey: string
  suggestedGroup: string
  candidateRows: number[]
}
export type RecordRow = {
  row: Row
  key: string
  label: string
  context: string
  group: string
  tag: string
}
export type Batch = {
  plan: Plan
  grid: Grid
  cols: Map<string, number>
  kinds: Map<string, FieldInfo['kind']>
  rows: Map<string, RecordRow>
  groups: Map<string, RecordRow[]>
  names: string[]
  id: string
}
export const rules: Rule[] = ['same', 'number', 'count', 'text', 'date']
export function labels(row: Row, date1904 = false) {
  const fields: { name: string; index: number }[] = []
  for (const [c, cell] of row.cells) {
    const name = cleanHeading(display(cell, date1904))
    if (name) fields.push({ name, index: c })
  }
  return fields
}
export function headerGuess(grid: Grid) {
  let best = -1,
    n = 0
  for (const row of grid.rows.slice(0, 40)) {
    if (row.hidden) continue
    const names = [...row.cells.values()].filter(
      (c) => typeof c.v === 'string' && !blank(c.v) && c.formula === undefined,
    )
    const score =
      Math.min(6, names.length) +
      new Set(names.map((c) => c.v)).size * 0.15 -
      Math.min(row.n, 200) * 0.035
    if (score > best) {
      n = row.n
      best = score
    }
  }
  return n
}
export function keyValue(cell: Cell | undefined, date1904: boolean) {
  if (!cell || cell.formula !== undefined || cell.error || blank(cell.v)) return ''
  return display(cell, date1904).trim().normalize('NFC')
}
export function inspect(grid: Grid, header = headerGuess(grid), end?: number): Catalog {
  const head = grid.rows.find((r) => r.n === header)
  need(head && !head.hidden, 'Choose a visible row with column names.', '请选择含列名的可见表头行。')
  const last = grid.rows.at(-1)!.n
  const stop = end ?? last
  need(
    Number.isInteger(stop) && stop > header && stop <= last,
    'The last row must be after the headers and within the table.',
    '末行必须位于表头之后且不能超过数据范围。',
  )
  const fields = labels(head, grid.date1904)
  need(
    fields.length > 0 && fields.length <= limits.columns,
    'Choose a table with up to 256 named columns.',
    '请选择列数不超过 256 的表。',
  )
  const all = grid.rows.filter((r) => r.n > header && r.n <= stop)
  const rows = all.filter((r) => !r.hidden)
  need(rows.length, 'No visible data below this row.', '表头下没有可见数据。')
  need(
    rows.length <= limits.rows,
    'Use at most 50,000 data rows per batch.',
    '每批最多使用 5 万行数据。',
  )
  need(
    fields.length * rows.length <= 2000000,
    'Too many columns for this many records. Use a smaller range.',
    '行列组合过大，请缩小范围。',
  )
  const headers: FieldInfo[] = fields.map(({ name, index }) => {
    const field: FieldInfo = {
      name,
      index,
      letter: colName(index),
      sample: [],
      empty: 0,
      repeats: 0,
      reason: '',
      kind: 'other',
    }
    if (grid.hiddenCols.has(index)) field.reason = 'hidden'
    else if (headingKey(name) === headingKey(TAG)) field.reason = 'reserved'
    else if (fields.filter((f) => headingKey(f.name) === headingKey(name)).length > 1)
      field.reason = 'duplicate'
    else if (
      grid.blocks.some((b) => index >= b.left && index <= b.right && b.first <= stop && b.last >= header)
    )
      field.reason = 'merged'
    else if (head.cells.get(index)?.formula !== undefined) field.reason = 'formula'
    if (field.reason) return field
    const seen = new Set<string>(),
      kinds = new Set<FieldInfo['kind']>()
    for (const row of rows) {
      const c = row.cells.get(index)
      if (c?.formula !== undefined) {
        field.reason = 'formula'
        break
      }
      if (c?.error) {
        field.reason = 'error'
        break
      }
      if (c?.format?.replace(/\s/g, '') === ';;;') {
        field.reason = 'hidden'
        break
      }
      if (typeof c?.v === 'number' && Math.abs(c.v) >= 1e15) {
        field.reason = 'precision'
        break
      }
      const k = keyValue(c, grid.date1904)
      if (!k) field.empty++
      else {
        if (seen.has(k)) field.repeats++
        seen.add(k)
        if (field.sample.length < 3) field.sample.push(k.slice(0, 80))
        kinds.add(
          c?.date
            ? 'date'
            : typeof c?.v === 'number'
              ? 'number'
              : typeof c?.v === 'string'
                ? 'text'
                : 'other',
        )
      }
    }
    if (kinds.size === 1) field.kind = kinds.values().next().value!
    return field
  })
  const good = headers.filter((f) => !f.reason && !f.empty)
  const unique = good.filter((f) => f.repeats === 0)
  const suggestedKey =
    unique.find((f) =>
      /(^id$|^(stock|record|student|product|item|employee|order|store)[\s_-]*(id|code|number)$|^sku$|^(编号|学号|工号|订单号|编码|序号|货号|商品编码|产品编码)$)/i.test(
        f.name,
      ),
    )?.name ?? ''
  const suggestedGroup =
    good.find(
      (f) =>
        f.name !== suggestedKey &&
        /^(门店|分部|部门|班级|学院|区域|小组|store|team|branch|department|group|location|region)$/i.test(
          f.name,
        ),
    )?.name ?? ''
  return {
    headers,
    first: rows[0].n,
    last,
    end: stop,
    header,
    count: rows.length,
    hiddenRows: all.length - rows.length,
    hiddenCols: headers.filter((f) => f.reason === 'hidden').length,
    suggestedKey,
    suggestedGroup,
    candidateRows: grid.rows
      .slice(0, 50)
      .filter((r) => !r.hidden)
      .map((r) => r.n),
  }
}
export function prepare(grid: Grid, plan: Plan, masterHash: string): Batch {
  const namesOK = (xs: unknown) =>
    Array.isArray(xs) &&
    xs.length <= limits.columns &&
    xs.every((x) => typeof x === 'string' && x.length > 0)
  need(
    plan &&
      typeof plan.sheet === 'string' &&
      Number.isInteger(plan.header) &&
      (plan.end === undefined || Number.isInteger(plan.end)) &&
      (plan.group === undefined || typeof plan.group === 'string') &&
      namesOK(plan.keys) &&
      namesOK(plan.show) &&
      Array.isArray(plan.edit) &&
      plan.edit.length <= limits.columns &&
      plan.edit.every(
        (f) =>
          f &&
          typeof f.name === 'string' &&
          (f.required === undefined || typeof f.required === 'boolean'),
      ),
    'Invalid collection plan. Check the JSON fields and data types.',
    '收表配置无效，请检查 JSON 字段和类型。',
  )
  need(
    grid.name === plan.sheet && !grid.protected,
    'Choose an unprotected sheet in the master.',
    '请选择总表中未受保护的工作表。',
  )
  need(
    plan.mode === 'tagged' || plan.mode === 'plain',
    'Choose tagged forms or ordinary copies.',
    '请选择回表模式。',
  )
  const info = inspect(grid, plan.header, plan.end)
  const { keys, group, show, edit } = plan
  need(
    keys.length > 0 && new Set(keys).size === keys.length,
    'Choose one or more distinct columns as the record ID.',
    '请选择至少一列作为唯一编号。',
  )
  need(
    edit.length > 0 && edit.every((f) => rules.includes(f.rule)),
    'Choose at least one column for replies.',
    '请至少选择一列让对方填写。',
  )
  const identity = [...new Set([...keys, ...(group ? [group] : [])])]
  const names = [...identity, ...show, ...edit.map((f) => f.name)]
  need(
    names.length === new Set(names).size,
    'A column cannot have multiple roles.',
    '同一列不能重复分配用途。',
  )
  const cols = new Map<string, number>(),
    kinds = new Map<string, FieldInfo['kind']>()
  for (const name of names) {
    const field = info.headers.find((h) => h.name === name)
    need(
      field && !field.reason,
      'Unavailable field “' + name + '”. Check its header, visibility and formulas.',
      '不能使用「' + name + '」。请检查列名、隐藏状态和公式。',
    )
    cols.set(name, field.index)
    kinds.set(name, field.kind)
  }
  const id = digest(
    JSON.stringify([
      'SP1',
      masterHash,
      grid.name,
      info.header,
      info.end,
      keys,
      group ?? '',
      show,
      edit.map((f) => [f.name, f.rule, !!f.required]),
    ]),
  )
  const rows = new Map<string, RecordRow>(),
    groups = new Map<string, RecordRow[]>()
  for (const row of grid.rows) {
    if (row.hidden || row.n <= plan.header || row.n > info.end) continue
    const item = (n: string) => keyValue(row.cells.get(cols.get(n)!), grid.date1904)
    const ids = keys.map(item)
    const at = ids.findIndex((x) => !x)
    if (at >= 0) {
      const ref = coord(row.n, cols.get(keys[at])!)
      need(
        false,
        'Missing ID at ' + ref + '. Change the row range or fill the missing ID.',
        '单元格 ' + ref + ' 缺少编号，请调整末行或补齐。',
      )
    }
    const key = JSON.stringify(ids)
    const prev = rows.get(key)
    need(
      !prev,
      'Duplicate ID at rows ' + prev?.row.n + ' and ' + row.n + '. Add another key column.',
      '第 ' + prev?.row.n + ' 和 ' + row.n + ' 行编号重复，请增加一列组成联合编号。',
    )
    const name = group ? item(group) : ''
    need(!group || name, 'Missing group at row ' + row.n + '.', '第 ' + row.n + ' 行缺少分组。')
    const record = {
      key,
      row,
      label: ids.join(' / '),
      context: show.slice(0, 2).map(item).filter(Boolean).join(' · '),
      group: name,
      tag: 'P-' + digest(id + key).slice(0, 20),
    }
    rows.set(key, record)
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name)!.push(record)
  }
  need(
    groups.size <= limits.files,
    'Choose a grouping column with at most 200 groups.',
    '最多支持 200 组，请更换分组列。',
  )
  if (plan.mode === 'tagged')
    need(
      [...groups.values()].every(
        (records) => (records.length + 2) * (names.length + 1) + 1 <= limits.cells,
      ),
      'One form would be too large to collect. Choose a grouping column or share fewer fields.',
      '某份分发表过大，无法回收。请添加分组列或减少分享的字段。',
    )
  return { grid, plan, cols, kinds, rows, groups, names, id }
}
function projected(c: Cell | undefined, col: Column, epoch: boolean): Value {
  if (!c || c.v === null) return null
  if ((c.date && !col.date) || col.text || (typeof c.v === 'number' && /^0{2,30}$/.test(c.format ?? '')))
    return display(c, epoch)
  return c.v
}
export function formData(batch: Batch, group: string, lang: Lang = 'en', only?: Set<string>) {
  const t = local(lang)
  const people = batch.groups.get(group)?.filter((r) => !only || only.has(r.key))
  need(people?.length, 'No rows to include.', '没有符合条件的行。')
  const cols: Column[] = batch.names.map((name) => {
    const field = batch.plan.edit.find((f) => f.name === name)
    const edit = field?.rule
    const kind = batch.kinds.get(name)
    return {
      name,
      edit,
      required: field?.required,
      text:
        edit === 'text' ||
        ((!edit || edit === 'same') && kind === 'text') ||
        batch.plan.keys.includes(name),
      date:
        edit === 'date' ||
        ((!edit || edit === 'same') && kind === 'date' && !batch.plan.keys.includes(name)),
    }
  })
  if (batch.plan.mode === 'tagged') cols.push({ name: TAG, text: true, width: 30 })
  const data = people.map((rec) => {
    const row: Value[] = batch.names.map((name, i) => {
      const c = rec.row.cells.get(batch.cols.get(name)!)
      if (batch.plan.keys.includes(name) || name === batch.plan.group)
        return keyValue(c, batch.grid.date1904)
      return projected(c, cols[i], batch.grid.date1904)
    })
    if (batch.plan.mode === 'tagged') row.push(rec.tag)
    return row
  })
  const title =
    (group ? group + '   /   ' : '') +
    t('Update the yellow columns and return this file', '请填写黄色列，保留编号后回传本文件')
  const required = batch.plan.edit.filter((f) => f.required).map((f) => f.name)
  const subtitle = required.length
    ? t('Required fields  ·  ', '必填列  ·  ') + required.join(' / ')
    : t(
        'Keep the ID and all column headings. Leave a cell blank to keep the original value.',
        '请保留编号和列名。留空时保留原值，填 0 会更新为零。',
      )
  return { name: t('Reply', '回表'), title, subtitle, cols, data, date1904: batch.grid.date1904 }
}
export function formFiles(batch: Batch, lang: Lang = 'en', only?: Set<string>) {
  const files: Record<string, Uint8Array> = Object.create(null)
  let i = 0
  for (const [group, rows] of batch.groups) {
    i++
    if (only && !rows.some((r) => only.has(r.key))) continue
    const name = String(i).padStart(3, '0') + '_' + safeName(group || batch.grid.name) + '.xlsx'
    files[name] = tables([formData(batch, group, lang, only)])
  }
  return files
}
export function forms(batch: Batch, lang: Lang, only?: Set<string>) {
  const files = formFiles(batch, lang, only)
  need(Object.keys(files).length, 'There are no outstanding rows.', '没有待收的行。')
  return pack(files, 0)
}
