import { basename, join, resolve } from 'node:path'
import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { Session, resume } from './core/session.ts'
import { Problem, limits, local, need, type FileData, type Plan, type Lang } from './core/common.ts'
import { totals, selected, type Decisions } from './core/output.ts'
import { exampleFiles } from './demo.ts'
import { unpack } from './core/archive.ts'

declare const __VERSION__: string
const help = `SheetPigeon v${__VERSION__}   https://github.com/YfengJ/sheetpigeon

  node sheetpigeon.mjs example --out demo
  node sheetpigeon.mjs inspect MASTER.xlsx [--sheet NAME] [--header 5] [--end 120]
  node sheetpigeon.mjs split MASTER.xlsx --plan sheetpigeon.json --out batch
  node sheetpigeon.mjs merge MASTER.xlsx REPLIES... --plan sheetpigeon.json --out review
  node sheetpigeon.mjs merge PROJECT.pigeon [REPLIES...] --out review
      [--picks picks.json] [--acknowledge-skips]

REPLIES can be .xlsx, .csv, .zip or a flat folder. Use --lang zh for Chinese
workbooks and messages. --out must be new or empty. All processing is local.
Share only individual workbooks from forms.zip. Keep all other outputs private.

Exit 0   Finished
Exit 1   Invalid command, file, plan or output
Exit 2   Review needed. Open review.pigeon in the app or edit picks.json.
         No merged workbook was written.
`

let lang: Lang = 'en'
function read(path: string, max = limits.file): FileData {
  const info = lstatSync(path)
  need(
    info.isFile() && info.size <= max,
    'Expected a regular file within size limits. Check ' + path,
    '请检查文件类型和大小 ' + path,
  )
  return { name: basename(path), bytes: new Uint8Array(readFileSync(path)) }
}
const json = (path: string) =>
  JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(read(path, 16 * 1024 * 1024).bytes))
function collect(paths: string[]) {
  const files: FileData[] = []
  let total = 0
  function add(path: string) {
    const file = read(path, /\.zip$/i.test(path) ? limits.batch : limits.file)
    total += file.bytes.length
    need(
      files.length < limits.files && total <= limits.batch,
      'Use up to 200 files and 96 MiB.',
      '最多 200 个文件，合计不超过 96 MiB。',
    )
    files.push(file)
  }
  for (const p of paths) {
    if (lstatSync(p).isDirectory()) {
      const count = files.length
      const names = readdirSync(p, { withFileTypes: true })
        .filter(
          (item) =>
            item.isFile() && !/^(?:\.|~\$)/.test(item.name) && /\.(xlsx|csv|zip)$/i.test(item.name),
        )
        .map((item) => item.name)
        .sort()
      for (const name of names) add(join(p, name))
      need(files.length > count, 'No replies found in ' + p, '目录中没有回表 ' + p)
    } else add(p)
  }
  return files
}
function output(dir: string, files: Record<string, string | Uint8Array>) {
  const path = resolve(dir)
  mkdirSync(path, { recursive: true, mode: 0o700 })
  need(
    lstatSync(path).isDirectory() && !readdirSync(path).length,
    'Use a new or empty output directory.',
    '请指定一个不存在或为空的输出目录。',
  )
  for (const [name, data] of Object.entries(files)) {
    // Output names are constants or built-in sample paths, never reply names.
    if (name.startsWith('replies/')) mkdirSync(join(path, 'replies'), { recursive: true, mode: 0o700 })
    writeFileSync(join(path, name), data, { flag: 'wx', mode: 0o600 })
  }
  return Object.keys(files)
}
const print = (obj: unknown) => console.log(JSON.stringify(obj, null, 2))
function run() {
  const {
    positionals: [command, master, ...paths],
    values: v,
  } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
      sheet: { type: 'string' },
      header: { type: 'string' },
      end: { type: 'string' },
      lang: { type: 'string' },
      out: { type: 'string', short: 'o' },
      plan: { type: 'string' },
      picks: { type: 'string' },
      'acknowledge-skips': { type: 'boolean' },
    },
  })
  if (v.version) {
    console.log(__VERSION__)
    return
  }
  if (v.help || !command) {
    console.log(help)
    return
  }
  need(
    v.lang === undefined || v.lang === 'en' || v.lang === 'zh',
    'Use --lang en or --lang zh.',
    '请选择 en 或 zh。',
  )
  lang = v.lang ?? 'en'
  const t = local(lang)
  const flags: Record<string, string[]> = {
    example: ['out'],
    inspect: ['sheet', 'header', 'end'],
    split: ['out', 'plan'],
    merge: ['out', 'plan', 'picks', 'acknowledge-skips'],
  }
  need(Object.hasOwn(flags, command), 'Unknown command. See --help.', '命令不存在，请查看 --help。')
  for (const k of Object.keys(v))
    need(
      k === 'lang' || flags[command].includes(k),
      'Unexpected option --' + k + ' for ' + command,
      command + ' 不支持 --' + k,
    )
  need(
    command === 'example' ? !master : master && (!paths.length || command === 'merge'),
    'Check input paths. See --help.',
    '请检查输入路径，参阅 --help。',
  )
  if (command === 'inspect') {
    const s = new Session(read(master), v.sheet)
    const info = s.setup(
      v.sheet,
      v.header ? Number(v.header) : undefined,
      v.end ? Number(v.end) : undefined,
    )
    const { catalog, problem, ...summary } = info
    print({
      ...summary,
      problem: problem?.[lang],
      catalog: catalog && { ...catalog, headers: catalog.headers.map(({ sample: _, ...meta }) => meta) },
    })
    if (problem) process.exitCode = 1
    return
  }
  need(v.out, 'Choose a new output directory with --out.', '请用 --out 指定输出目录。')
  if (command === 'example') {
    print({ files: output(v.out, unpack(exampleFiles(lang))) })
    return
  }
  let session: Session
  const decisions: Decisions = Object.create(null)
  if (/\.pigeon$/i.test(master)) {
    need(
      command === 'merge' && !v.plan,
      'Merge saved projects without --plan.',
      '已保存的项目请直接合并，无需 --plan。',
    )
    const saved = resume(read(master, limits.expanded).bytes)
    session = saved.session
    Object.assign(decisions, saved.snapshot.decisions)
  } else {
    need(
      v.plan && /\.xlsx$/i.test(master),
      'Use a master .xlsx with --plan.',
      '请指定总表 .xlsx 和 --plan 配置。',
    )
    const plan: Plan = json(v.plan)
    need(typeof plan?.sheet === 'string', 'Plan must name the worksheet.', '配置中需要指定工作表。')
    session = new Session(read(master), plan.sheet)
    session.configure(plan)
  }
  const save = (kind: 'forms' | 'chase' | 'audit' | 'merged' | 'project') =>
    session.output({ kind, decisions, lang, acknowledged: !!v['acknowledge-skips'] }).bytes
  if (command === 'split') {
    print({
      groups: session.batch!.groups.size,
      records: session.batch!.rows.size,
      files: output(v.out, { 'forms.zip': save('forms'), 'private.pigeon': save('project') }),
      note: t(
        'Share only individual workbooks from forms.zip.',
        '请解压 forms.zip 后逐份分发，项目文件不要外发。',
      ),
    })
    return
  }
  if (paths.length) session.receive(collect(paths))
  const report = session.report!
  need(report.files.length, 'Add at least one reply file.', '请至少添加一份回表。')
  if (v.picks) {
    const input = json(v.picks)
    need(
      input && typeof input === 'object' && !Array.isArray(input),
      'Expected a JSON object of picks.',
      '请选择有效的 JSON 决定文件。',
    )
    const allowed = new Map(report.changes.map((c) => [c.id, c.variants.length]))
    for (const [id, pick] of Object.entries(input)) {
      const max = allowed.get(id)
      need(
        max != null &&
          (pick === null ||
            (typeof pick === 'number' && Number.isInteger(pick) && pick >= 0 && pick <= max)),
        'Invalid or outdated decision ' + id,
        '决定无效或已过期 ' + id,
      )
      if (pick === null) delete decisions[id]
      else decisions[id] = pick
    }
  }
  const { written, kept, unresolved } = totals(report, decisions)
  const blocked = !report.received || unresolved > 0 || (report.warnings > 0 && !v['acknowledge-skips'])
  const stats = {
    received: report.received,
    outstanding: report.pending.length,
    warnings: report.warnings,
    conflicts: report.conflicts,
    selected: written,
    kept,
    unresolved,
  }
  const picks = Object.fromEntries(
    report.changes
      .filter((c) => c.variants.length > 1 || Object.hasOwn(decisions, c.id))
      .map((c) => [c.id, selected(c, decisions) < 0 ? null : selected(c, decisions)]),
  )
  const files: Record<string, Uint8Array | string> = {
    'review.pigeon': save('project'),
    'audit.xlsx': save('audit'),
    'review.json': JSON.stringify({ ...report, stats, picks }, null, 2) + '\n',
    'picks.json': JSON.stringify(picks, null, 2) + '\n',
  }
  if (report.pending.length) files['outstanding.zip'] = save('chase')
  if (!blocked) files['merged.xlsx'] = save('merged')
  print({ ...stats, merged: !blocked, files: output(v.out, files) })
  if (blocked) {
    console.error(
      t(
        'Review required. Open review.pigeon in the app, or check audit.xlsx and picks.json. No merged file was written.',
        '需要核对。请在应用中打开 review.pigeon 或检查 audit.xlsx 和 picks.json。未生成合并文件。',
      ),
    )
    process.exitCode = 2
  }
}
try {
  run()
} catch (err) {
  console.error(
    err instanceof Problem
      ? local(lang)(err.message, err.zh)
      : err instanceof Error
        ? err.message
        : 'Check your inputs.',
  )
  process.exitCode = 1
}
