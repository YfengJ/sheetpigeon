import {
  blank,
  coord,
  headingKey,
  need,
  limits,
  digest,
  TAG,
  display,
  isoSerial,
  dateISO,
  describe,
  valueText,
  type Field,
  type Value,
  type Grid,
  type FileData,
  type Cell,
  type Row,
  type Source,
  type Words,
} from './common.ts'
import { openBook, readGrid } from './read.ts'
import { csvGrid } from './csv.ts'
import { keyValue, labels, type Batch } from './plan.ts'
import { unpack } from './archive.ts'

export type Reason =
  | 'wrongForm'
  | 'unknown'
  | 'duplicate'
  | 'invalidKey'
  | 'hidden'
  | 'formula'
  | 'error'
  | 'invalidValue'
  | 'readonly'
  | 'group'
  | 'missing'
  | 'empty'
  | 'badFile'
  | 'duplicateFile'
  | 'noRows'
  | 'columns'
  | 'otherSheet'
export const reasons: Record<Reason, Words> = {
  wrongForm: { en: 'Row ID missing or from another collection', zh: '回表标识缺失或来自其他批次' },
  unknown: { en: 'ID not found in the master', zh: '编号不在总表中' },
  duplicate: {
    en: 'Duplicate ID in this file. All copies of this row skipped',
    zh: '本文件内编号重复，已跳过同编号的全部行',
  },
  invalidKey: { en: 'Missing or invalid ID', zh: '编号缺失或无效' },
  hidden: { en: 'Hidden or merged data skipped', zh: '已跳过隐藏或合并的数据' },
  formula: { en: 'A formula cannot be submitted', zh: '不接收回表中的公式' },
  error: { en: 'Cell contains an error', zh: '单元格含错误值' },
  invalidValue: { en: 'Does not match the column type', zh: '与列的类型要求不符' },
  readonly: { en: 'Reference field changed. The row was skipped', zh: '参照列被改动，已跳过整行' },
  group: { en: 'Group does not match this ID', zh: '分组与编号不匹配' },
  missing: { en: 'An editable column is missing', zh: '缺少需填写的列' },
  empty: {
    en: 'Blank ignored. Original retained unless another reply updates it',
    zh: '空白不覆盖原值，其他回表仍可更新',
  },
  badFile: { en: 'Cannot use this file', zh: '文件未能读取' },
  duplicateFile: { en: 'Identical file already received', zh: '已收过内容完全相同的文件' },
  noRows: { en: 'No usable data rows', zh: '没有可用数据行' },
  columns: { en: 'Unexpected columns ignored', zh: '额外列未纳入合并' },
  otherSheet: { en: 'Only the matching sheet was used', zh: '只使用了匹配的工作表' },
}
export type Issue = {
  reason: Reason
  source: Source
  key: string
  field: string
  seen: string
  message?: Words
  info?: boolean
}
export type Proposal = { v: Value; label: string; sources: Source[] }
export type Change = {
  id: string
  ref: string
  row: number
  col: number
  key: string
  context: string
  group: string
  field: string
  old: Value
  before: string
  variants: Proposal[]
}
export type FileStat = {
  name: string
  matched: number
  proposed: number
  issues: number
  sheet: string
  state: 'ok' | 'skip' | 'partial'
}
export type Outstanding = {
  key: string
  label: string
  context: string
  group: string
  row: number
  fields: string[]
}
export type GroupStat = { group: string; rows: number; received: number; pending: number }
export type Report = {
  changes: Change[]
  issues: Issue[]
  files: FileStat[]
  pending: Outstanding[]
  groups: GroupStat[]
  received: number
  unanswered: number
  conflicts: number
  warnings: number
}
type Matched = {
  grid: Grid
  header: number
  mapping: Map<string, number>
  extra: string[]
  sheets: number
}
export type InputFile = FileData & { failure?: Words }
export function expand(files: FileData[]): InputFile[] {
  const all: InputFile[] = []
  let total = 0
  const add = (f: FileData) => {
    total += f.bytes.length
    need(
      total <= limits.batch && all.length < limits.files,
      'Use up to 200 reply files and 96 MiB in total.',
      '每批最多 200 份回表，合计 96 MiB。',
    )
    all.push(f)
  }
  for (const f of files) {
    if (!/\.zip$/i.test(f.name)) {
      add(f)
      continue
    }
    const files = unpack(f.bytes, limits.batch - total, 1000)
    const before = all.length
    for (const [name, bytes] of Object.entries(files)) {
      if (
        !/\.(xlsx|csv)$/i.test(name) ||
        name
          .split('/')
          .some((part) => part === '__MACOSX' || part.startsWith('.') || part.startsWith('~$'))
      )
        continue
      add({ name: f.name + '/' + name, bytes })
    }
    need(
      before < all.length,
      'The ZIP contains no .xlsx or CSV files.',
      '压缩包内没有 .xlsx 或 CSV 文件。',
    )
  }
  return all
}

function locate(batch: Batch, file: FileData): Matched {
  const { plan } = batch
  const needed = [...plan.keys, ...(plan.group && plan.mode === 'tagged' ? [plan.group] : [])]
  const names = new Set(batch.names.concat(TAG).map(headingKey))
  const candidates: Matched[] = []
  function scan(grid: Grid, sheets: number) {
    for (const row of grid.rows.slice(0, 100)) {
      if (row.hidden) continue
      const cols = labels(row, grid.date1904)
      const mapping = new Map(cols.map((c) => [headingKey(c.name), c.index]))
      if (
        !needed.every((n) => mapping.has(headingKey(n))) ||
        !plan.edit.some((e) => mapping.has(headingKey(e.name)))
      )
        continue
      need(
        cols.filter((c) => names.has(headingKey(c.name))).length ===
          [...mapping.keys()].filter((k) => names.has(k)).length,
        'Duplicate column names in the reply.',
        '回表中有重复列名。',
      )
      if (plan.mode === 'tagged' && !mapping.has(headingKey(TAG))) continue
      const extra = cols.filter((f) => !names.has(headingKey(f.name))).map((f) => f.name)
      candidates.push({ grid, header: row.n, mapping, extra, sheets })
      break
    }
  }
  if (/\.csv$/i.test(file.name)) scan(csvGrid(file.bytes, names), 1)
  else {
    need(/\.xlsx$/i.test(file.name), 'Use .xlsx, .csv or ZIP replies.', '回表支持 .xlsx、.csv 或 ZIP。')
    const b = openBook(file.bytes)
    const visible = b.tabs.filter((t) => !t.hidden)
    const named = visible.find((t) => t.name === plan.sheet)
    if (named) scan(readGrid(b, named.name), b.tabs.length)
    if (!candidates.length)
      for (const tab of visible) {
        if (tab === named) continue
        scan(readGrid(b, tab.name), b.tabs.length)
        if (candidates.length > 1) break
      }
  }
  need(
    candidates.length <= 1,
    'Multiple sheets match. Keep just the intended sheet.',
    '有多张匹配的工作表，请仅保留需合并的表。',
  )
  if (plan.mode === 'tagged')
    need(
      candidates.length,
      'Use a generated reply with the original headers and SheetPigeon ID. For pre-existing files, choose ordinary copies.',
      '请选择由本项目生成且保留表头和 SheetPigeon ID 的回表。已有文件请用「普通副本」模式。',
    )
  need(
    candidates.length,
    'Check the ID and editable column headings.',
    '未找到匹配的编号列和填报列，请核对列名。',
  )
  return candidates[0]
}
function validNumber(s: string) {
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s)) return false
  const n = Number(s)
  const significant = s
    .split(/e/i)[0]
    .replace(/[+.-]/g, '')
    .replace(/^0+|0+$/g, '')
  return (
    significant.length <= 15 && Number.isFinite(n) && Math.abs(n) < 1e15 && (!significant || n !== 0)
  )
}
function coerce(
  src: Cell,
  target: Cell | undefined,
  f: Field,
  kind: string,
  from1904: boolean,
  to1904: boolean,
  csv: boolean,
): Value | undefined {
  const raw = src.v
  const str = display(src, from1904)
  if (blank(raw) || src.error || src.formula !== undefined) return
  const typed =
    f.rule === 'same'
      ? target?.date
        ? 'date'
        : typeof target?.v === 'number'
          ? 'number'
          : typeof target?.v === 'boolean'
            ? 'bool'
            : typeof target?.v === 'string'
              ? 'text'
              : kind
      : f.rule
  if (typed === 'text') return str
  if (typed === 'date') {
    if (typeof raw === 'number' && !src.date) return
    const n = isoSerial(str, to1904)
    if (n == null) return
    return target?.date && typeof target.v !== 'string' ? n : str
  }
  if (typed === 'number' || typed === 'count') {
    if (src.date || target?.date || typeof raw === 'boolean') return
    const s = String(raw).trim()
    if (!validNumber(s)) return
    const n = Number(s)
    if (typed === 'count' && (!Number.isSafeInteger(n) || n < 0)) return
    return n
  }
  if (typed === 'bool') {
    if (typeof raw === 'boolean') return raw
    if (/^(true|false)$/i.test(str)) return str.toLowerCase() === 'true'
    return
  }
  if (src.date) return str
  if (csv) return str
  if (typeof raw === 'number' && Math.abs(raw) >= 1e15) return
  return raw
}
function analyzeFile(
  batch: Batch,
  file: InputFile,
  report: Report,
  updates: Map<string, Change>,
  received: Map<string, Set<string>>,
) {
  const { plan } = batch
  const stat: FileStat = { name: file.name, matched: 0, proposed: 0, issues: 0, sheet: '', state: 'ok' }
  const source = (cell = ''): Source => ({ file: file.name, cell, sheet: stat.sheet })
  const warn = (
    reason: Reason,
    at = '',
    key = '',
    field = '',
    seen = '',
    info = false,
    message?: Words,
  ) => {
    if (!info) {
      stat.issues++
      report.warnings++
    }
    report.issues.push({
      reason,
      source: source(at),
      key,
      field,
      seen: seen.slice(0, 400),
      info,
      message,
    })
  }
  let match
  try {
    match = locate(batch, file)
  } catch (err) {
    stat.state = 'skip'
    warn('badFile', '', '', '', '', false, describe(err))
    return stat
  }
  const { grid, header, mapping, extra, sheets } = match
  stat.sheet = grid.name
  const col = (name: string) => mapping.get(headingKey(name))
  if (extra.length) warn('columns', String(header), '', extra.join(', ').slice(0, 300), '', true)
  if (sheets > 1) warn('otherSheet', '', '', '', '', true)
  const get = (row: Row, name: string) => row.cells.get(col(name)!)
  const tagColumn = col(TAG)
  const compare = [
    ...plan.keys,
    ...(plan.group ? [plan.group] : []),
    ...plan.show,
    ...plan.edit.map((f) => f.name),
    ...(tagColumn ? [TAG] : []),
  ]
  for (const name of compare) {
    const c = col(name)
    if (!c) continue
    if (
      grid.hiddenCols.has(c) ||
      grid.blocks.some((block) => c >= block.left && c <= block.right && block.last >= header)
    ) {
      warn('hidden', coord(header, c), '', name)
      stat.state = 'skip'
      return stat
    }
  }
  const fields = plan.edit.filter((f) => col(f.name) != null)
  for (const f of plan.edit) if (!col(f.name)) warn('missing', String(header), '', f.name)
  const items = new Map<string, Row[]>()
  for (const row of grid.rows) {
    if (row.n <= header) continue
    const ids = plan.keys.map((n) => keyValue(get(row, n), grid.date1904))
    if (ids.some((x) => !x)) {
      warn('invalidKey', String(row.n), ids.join(' / '))
      continue
    }
    const key = JSON.stringify(ids)
    if (!items.has(key)) items.set(key, [])
    items.get(key)!.push(row)
  }
  const csv = /\.csv$/i.test(file.name)
  for (const [k, rows] of items) {
    const record = batch.rows.get(k)
    const row = rows[0],
      ref = (name: string) => coord(row.n, col(name)!)
    const label = record?.label ?? (JSON.parse(k) as string[]).join(' / ')
    if (rows.length > 1) {
      for (const r of rows) warn('duplicate', String(r.n), label)
      continue
    }
    if (row.hidden) {
      warn('hidden', String(row.n), label)
      continue
    }
    if (!record) {
      warn('unknown', ref(plan.keys[0]), label)
      continue
    }
    if (tagColumn && keyValue(get(row, TAG), false) !== record.tag) {
      warn('wrongForm', ref(TAG), label)
      continue
    }
    if (
      plan.group &&
      col(plan.group) &&
      keyValue(get(row, plan.group), grid.date1904) !== record.group
    ) {
      warn('group', ref(plan.group), label)
      continue
    }
    const different = plan.show.find((n) => {
      if (!col(n)) return plan.mode === 'tagged'
      const from = get(row, n)
      const original = record.row.cells.get(batch.cols.get(n)!)
      return (
        from?.formula !== undefined ||
        from?.error ||
        display(from, grid.date1904) !== display(original, batch.grid.date1904)
      )
    })
    if (different) {
      warn(
        'readonly',
        col(different) ? ref(different) : String(row.n),
        label,
        different,
        display(get(row, different), grid.date1904),
      )
      continue
    }
    stat.matched++
    if (!received.has(k)) received.set(k, new Set())
    const done = received.get(k)!
    for (const f of fields) {
      const name = f.name,
        at = ref(name)
      const index = batch.cols.get(name)!
      const cell = get(row, name),
        old = record.row.cells.get(index)
      if (cell?.formula !== undefined) {
        warn('formula', at, label, name)
        continue
      }
      if (cell?.error) {
        warn('error', at, label, name)
        continue
      }
      if (!cell || blank(cell.v)) {
        if (!blank(old?.v)) warn('empty', at, label, name, '', true)
        continue
      }
      const v = coerce(cell, old, f, batch.kinds.get(name)!, grid.date1904, batch.grid.date1904, csv)
      if (v === undefined) {
        warn('invalidValue', at, label, name, display(cell, grid.date1904))
        continue
      }
      done.add(name)
      // Re-saving an untouched form can change the storage type (e.g. 12 -> '12').
      // Do not propose a type-only edit when the visible value is unchanged.
      if (v === old?.v || (old && display(cell, grid.date1904) === display(old, batch.grid.date1904)))
        continue
      stat.proposed++
      const addr = coord(record.row.n, index)
      let change = updates.get(addr)
      if (!change) {
        change = {
          id: '',
          ref: addr,
          row: record.row.n,
          col: index,
          key: label,
          context: record.context,
          group: record.group,
          field: name,
          old: old?.v ?? null,
          before: display(old, batch.grid.date1904),
          variants: [],
        }
        updates.set(addr, change)
      }
      let proposal = change.variants.find((x) => x.v === v)
      if (!proposal) {
        proposal = {
          v,
          label: typeof v === 'number' && old?.date ? dateISO(v, batch.grid.date1904) : valueText(v),
          sources: [],
        }
        change.variants.push(proposal)
      }
      proposal.sources.push(source(at))
    }
  }
  if (!stat.matched && !stat.issues) warn('noRows')
  if (stat.issues) stat.state = stat.matched ? 'partial' : 'skip'
  return stat
}
export function reconcile(batch: Batch, files: InputFile[], progress?: (index: number) => void): Report {
  const report: Report = {
    changes: [],
    pending: [],
    issues: [],
    files: [],
    groups: [],
    received: 0,
    unanswered: 0,
    conflicts: 0,
    warnings: 0,
  }
  const updates = new Map<string, Change>(),
    received = new Map<string, Set<string>>()
  const hashes = new Set<string>()
  let total = 0,
    proposed = 0
  need(files.length <= limits.files, 'Too many reply files.', '回表文件过多。')
  for (const file of files) {
    total += file.bytes.length
    need(total <= limits.batch, 'Replies exceed 96 MiB.', '回表总计超过 96 MiB。')
    const hash = digest(file.bytes)
    if (hashes.has(hash)) {
      report.issues.push({
        reason: 'duplicateFile',
        source: { file: file.name, sheet: '', cell: '' },
        key: '',
        field: '',
        seen: '',
        info: true,
      })
      report.files.push({
        name: file.name,
        matched: 0,
        proposed: 0,
        issues: 0,
        sheet: '',
        state: 'skip',
      })
    } else {
      hashes.add(hash)
      const stats = analyzeFile(batch, file, report, updates, received)
      report.files.push(stats)
      proposed += stats.proposed
    }
    need(
      proposed + report.issues.length <= 150000,
      'More than 150,000 submitted changes and notes. Split this collection into smaller batches.',
      '本批次填报改动和提示超过 15 万项，请分批处理。',
    )
    progress?.(report.files.length)
  }
  report.changes = [...updates.values()].sort((a, b) => a.row - b.row || a.col - b.col)
  for (const change of report.changes) {
    change.variants.sort((a, b) => {
      const left = JSON.stringify(a.v),
        right = JSON.stringify(b.v)
      return left < right ? -1 : left > right ? 1 : 0
    })
    change.id = digest(
      JSON.stringify([batch.id, change.ref, change.old, change.variants.map((p) => p.v)]),
    ).slice(0, 24)
    if (change.variants.length > 1) report.conflicts++
  }
  const required = batch.plan.edit.filter((f) => f.required).map((f) => f.name)
  for (const [group, rows] of batch.groups) {
    let count = 0,
      outstanding = 0
    for (const rec of rows) {
      const answered = received.get(rec.key)
      if (answered) {
        report.received++
        count++
      } else report.unanswered++
      const fields = required.filter((f) => !answered?.has(f))
      if (!answered || fields.length) {
        outstanding++
        report.pending.push({
          key: rec.key,
          label: rec.label,
          context: rec.context,
          group,
          row: rec.row.n,
          fields,
        })
      }
    }
    report.groups.push({ group, rows: rows.length, received: count, pending: outstanding })
  }
  return report
}
