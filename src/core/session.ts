import {
  digest,
  display,
  local,
  limits,
  need,
  Problem,
  safeName,
  type FileData,
  type Lang,
  type Plan,
  type Grid,
} from './common.ts'
import { openBook, readGrid, type Book } from './read.ts'
import { formData, forms, inspect, prepare, type Batch, type Catalog } from './plan.ts'
import { tables } from './write.ts'
import { expand, reconcile, type Report } from './replies.ts'
import { audit, result, selected, type Decisions } from './output.ts'
import { pack, text, unpack } from './archive.ts'

export type Snapshot = {
  master: string
  size: number
  external: boolean
  tabs: string[]
  hiddenSheets: number
  sheet: string
  catalog?: Catalog
  problem?: { en: string; zh: string }
  plan?: Plan
  suggestion?: Plan
  report?: Report
  columns?: string[]
  previews?: string[][][]
  decisions?: Decisions
}
export type ExportKind =
  'forms' | 'chase' | 'single' | 'project' | 'merged' | 'audit' | 'bundle' | 'recipe'
export type ExportRequest = {
  kind: ExportKind
  lang: Lang
  decisions: Decisions
  acknowledged: boolean
  group?: string
}

export class Session {
  master: FileData
  hash: string
  book: Book
  grid: Grid
  batch?: Batch
  report?: Report
  files: FileData[] = []
  catalog?: Catalog
  constructor(master: FileData, sheet?: string) {
    this.master = master
    this.book = openBook(master.bytes)
    this.hash = digest(master.bytes)
    const chosen = sheet ?? this.book.tabs.find((t) => !t.hidden)!.name
    this.grid = readGrid(this.book, chosen)
  }
  setup(sheet?: string, header?: number, end?: number): Snapshot {
    // Previewing another sheet or range must never discard a live collection.
    // Commit the new setup only after configure() has successfully rechecked it.
    const grid = sheet && this.grid.name !== sheet ? readGrid(this.book, sheet) : this.grid
    let problem, catalog
    try {
      need(
        !grid.protected,
        'This sheet is protected. Select another sheet or unprotect it first.',
        '工作表已受保护，请换一张工作表或先取消保护。',
      )
      catalog = inspect(grid, header, end)
    } catch (err) {
      if (!(err instanceof Problem)) throw err
      problem = { en: err.message, zh: err.zh }
    }
    if (!this.batch) {
      this.grid = grid
      this.catalog = catalog
    }
    return { ...this.baseSnapshot(grid, catalog), problem }
  }
  suggest(bytes: Uint8Array, sheet: string, header: number, end: number): Snapshot {
    let source: Plan
    try {
      source = JSON.parse(text(bytes))
    } catch {
      throw new Problem(
        'Use a valid SheetPigeon plan in JSON format.',
        '请使用 JSON 格式的收表配置文件。',
      )
    }
    const grid = sheet === this.grid.name ? this.grid : readGrid(this.book, sheet)
    // Only reuse roles and validation rules. A recurring collection often
    // changes length. Never silently apply last week's row bounds.
    const draft = { ...source, sheet, header, end }
    prepare(grid, draft, this.hash)
    const { mode, keys, group, show, edit } = draft
    const clean = edit.map(({ name, rule, required }) => ({ name, rule, required }))
    return {
      ...this.baseSnapshot(grid, inspect(grid, header, end)),
      suggestion: { sheet, header, end, mode, keys, group, show, edit: clean },
    }
  }
  configure(plan: Plan, progress?: (i: number) => void) {
    const grid = this.grid.name === plan.sheet ? this.grid : readGrid(this.book, plan.sheet)
    const batch = prepare(grid, plan, this.hash)
    const report = reconcile(batch, this.files, progress)
    this.grid = grid
    this.catalog = inspect(grid, plan.header, plan.end)
    this.batch = batch
    this.report = report
    return this.snapshot()
  }
  receive(input: FileData[], progress?: (i: number) => void, remove?: number) {
    need(this.batch, 'Choose columns first.', '请先选择要使用的列。')
    const additions = expand(input)
    const names = new Set<string>()
    const files = [...this.files.filter((_, i) => i !== remove), ...additions].map((f) => {
      let name = f.name,
        n = 1
      while (names.has(name)) {
        n++
        name = f.name.replace(/(\.[^/.]+)?$/, (suffix) => ' (' + n + ')' + suffix)
      }
      names.add(name)
      return { name, bytes: f.bytes }
    })
    const report = reconcile(this.batch, files, progress)
    this.files = files
    this.report = report
    return this.snapshot()
  }
  private baseSnapshot(grid: Grid, catalog?: Catalog): Snapshot {
    const visible = this.book.tabs.filter((t) => !t.hidden)
    return {
      master: this.master.name,
      size: this.master.bytes.length,
      external: this.book.external,
      tabs: visible.map((t) => t.name),
      hiddenSheets: this.book.tabs.length - visible.length,
      sheet: grid.name,
      catalog,
    }
  }
  snapshot(): Snapshot {
    const s = this.baseSnapshot(this.grid, this.catalog)
    if (this.batch && this.report) {
      s.plan = this.batch.plan
      s.report = this.report
      const batch = this.batch
      s.columns = batch.names
      s.previews = Array.from(batch.groups.values(), (records) =>
        records
          .slice(0, 5)
          .map(({ row }) =>
            batch.names.map((name) =>
              display(row.cells.get(batch.cols.get(name)!), batch.grid.date1904).slice(0, 140),
            ),
          ),
      )
    }
    return s
  }
  output({ kind, lang, group, decisions, acknowledged }: ExportRequest): FileData {
    const t = local(lang),
      batch = this.batch,
      report = this.report
    need(batch && report, 'Configure this collection first.', '请先配置收表。')
    const base = safeName(this.master.name.replace(/\.xlsx$/i, ''))
    const data = (name: string, bytes: Uint8Array) => ({ name, bytes })
    if (kind === 'project')
      return data(base + t('-private.pigeon', '-仅自己保留.pigeon'), this.project(decisions))
    if (kind === 'recipe')
      return data('sheetpigeon.json', new TextEncoder().encode(JSON.stringify(batch.plan, null, 2)))
    if (kind === 'forms') return data(t('forms.zip', '待分发.zip'), forms(batch, lang))
    if (kind === 'chase')
      return data(
        t('outstanding.zip', '补收.zip'),
        forms(batch, lang, new Set(report.pending.map((p) => p.key))),
      )
    if (kind === 'single')
      return data(
        safeName(group || batch.grid.name) + '.xlsx',
        tables([formData(batch, group ?? '', lang)]),
      )
    const auditName = base + t('-review.xlsx', '-核对记录.xlsx')
    if (kind === 'audit') return data(auditName, audit(batch, report, decisions, lang))
    need(kind === 'merged' || kind === 'bundle', 'Unknown export.', '未知的导出选项。')
    const mergedName = base + t('-merged.xlsx', '-合并结果.xlsx')
    const bytes = result(this.book, batch, report, decisions, acknowledged)
    return kind === 'merged'
      ? data(mergedName, bytes)
      : data(
          base + t('-results.zip', '-合并结果.zip'),
          pack({ [mergedName]: bytes, [auditName]: audit(batch, report, decisions, lang) }, 0),
        )
  }
  project(decisions: Decisions) {
    need(this.batch && this.report, 'No collection.', '尚未配置收表。')
    const parts: Record<string, Uint8Array | string> = Object.create(null)
    const file = (item: FileData, index: number) => {
      const key = 'files/' + index
      parts[key] = item.bytes
      return { name: item.name, hash: digest(item.bytes) }
    }
    const picks = this.report.changes.flatMap((change) =>
      Object.hasOwn(decisions, change.id) && selected(change, decisions) >= 0
        ? [[change.id, selected(change, decisions)]]
        : [],
    )
    parts['project.json'] = JSON.stringify({
      version: 1,
      plan: this.batch.plan,
      master: file(this.master, 0),
      files: this.files.map((f, i) => file(f, i + 1)),
      picks,
    })
    return pack(parts, 0)
  }
}

export function resume(bytes: Uint8Array) {
  try {
    const parts = unpack(bytes, limits.expanded, limits.files + 2)
    const meta = JSON.parse(text(parts['project.json']))
    const check = (cond: unknown) =>
      need(cond, 'This project is damaged or has an unknown version.', '项目文件损坏或版本不受支持。')
    check(
      meta.version === 1 &&
        Array.isArray(meta.files) &&
        Array.isArray(meta.picks) &&
        meta.files.length <= limits.files,
    )
    const file = (f: { name: string; hash: string }, i: number) => {
      const data = parts['files/' + i]
      check(typeof f.name === 'string' && f.name.length <= 4096 && data && digest(data) === f.hash)
      return { name: f.name, bytes: data }
    }
    check(meta.plan && typeof meta.plan.sheet === 'string')
    const session = new Session(file(meta.master, 0), meta.plan.sheet)
    session.files = meta.files.map((f: { name: string; hash: string }, i: number) => file(f, i + 1))
    const snapshot = session.configure(meta.plan)
    const decisions: Decisions = Object.create(null)
    for (const [k, v] of meta.picks)
      if (typeof k === 'string' && /^[a-f0-9]{24}$/.test(k) && Number.isInteger(v)) decisions[k] = v
    // Only restore selections that still refer to an identical set of values.
    snapshot.decisions = Object.fromEntries(
      snapshot
        .report!.changes.filter((c) => decisions[c.id] >= 0 && decisions[c.id] <= c.variants.length)
        .map((c) => [c.id, decisions[c.id]]),
    )
    return { session, snapshot }
  } catch (err) {
    if (err instanceof Problem) throw err
    throw new Problem('Cannot read this local project.', '无法读取这个本地项目。')
  }
}
