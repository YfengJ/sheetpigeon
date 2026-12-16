import {
  address,
  blank,
  limits,
  need,
  type Tab,
  type Row,
  type Cell,
  type Grid,
  type Range,
  type Value,
} from './common.ts'
import { unpack, text, type Parts } from './archive.ts'
import { parseXml, unescapeText, yes } from './xml.ts'

export type Book = {
  parts: Parts
  tabs: Tab[]
  shared: string[]
  styles: Style[]
  date1904: boolean
  external: boolean
}
type Style = { date: boolean; format?: string }
export function part(parts: Parts, path: string) {
  need(Object.hasOwn(parts, path), 'A required workbook component is missing.', '工作簿缺少必要文件。')
  return text(parts[path])
}
function relPath(target: string) {
  const base = target.startsWith('/') ? [] : ['xl']
  for (const seg of target.split('/')) {
    if (!seg || seg === '.') continue
    need(!seg.includes(':') && !seg.includes('\\'), 'Invalid worksheet link.', '工作表链接无效。')
    if (seg === '..') {
      need(base.length, 'Invalid workbook path.', '工作簿路径无效。')
      base.pop()
    } else base.push(seg)
  }
  return base.join('/')
}
function strings(source: string) {
  const values: string[] = []
  let run = '',
    phonetic = false
  parseXml(source, {
    open(name) {
      if (name === 'si') run = ''
      if (name === 'rPh') phonetic = true
    },
    content(s, name) {
      if (name === 't' && !phonetic) run += s
    },
    close(name) {
      if (name === 'rPh') phonetic = false
      if (name === 'si') {
        need(
          values.length < limits.cells,
          'Too many unique cell strings.',
          '不同文本过多，请缩小工作簿。',
        )
        values.push(unescapeText(run))
      }
    },
  })
  return values
}
function styles(source: string) {
  const result: Style[] = []
  const custom = new Map<number, string>()
  parseXml(source, {
    open(name, a, parent) {
      if (name === 'numFmt') custom.set(Number(a.numFmtId), a.formatCode)
      if (name === 'xf' && parent === 'cellXfs') {
        const id = Number(a.numFmtId)
        const format = custom.get(id)
        const tokens = (format ?? '').replace(/"[^"]*"|\\.|\[[^\]]+\]|_.|\*./g, '')
        const date =
          (id >= 14 && id <= 22) ||
          (id >= 27 && id <= 36) ||
          (id >= 45 && id <= 47) ||
          (id >= 50 && id <= 58) ||
          /[ydhs]|m{2,}/i.test(tokens)
        result.push({ date, format })
      }
    },
  })
  return result
}
export function openBook(bytes: Uint8Array): Book {
  need(
    bytes.length <= limits.file,
    'Each workbook must be 32 MiB or smaller.',
    '每个工作簿请控制在 32 MiB 以内。',
  )
  need(
    bytes[0] === 80 && bytes[1] === 75,
    'Use an unencrypted .xlsx workbook. Convert legacy .xls files first.',
    '请使用未加密的 .xlsx，旧版 .xls 请先另存。',
  )
  const parts = unpack(bytes)
  const types = part(parts, '[Content_Types].xml')
  need(
    !/macroEnabled|vbaProject|digital-signature|macrosheet/i.test(types) &&
      !Object.keys(parts).some((p) => /vbaProject|^_xmlsignatures\//i.test(p)),
    'Signed and macro-enabled workbooks are unsupported. Save an unsigned .xlsx copy.',
    '不支持数字签名或宏工作簿。请另存为不带签名的 .xlsx。',
  )
  need(
    /spreadsheetml\.sheet\.main\+xml/.test(types),
    'Choose an Excel .xlsx workbook.',
    '请选择 Excel .xlsx 工作簿。',
  )
  const links = new Map<string, string>()
  let sharedPath = '',
    stylePath = '',
    external = false
  parseXml(part(parts, 'xl/_rels/workbook.xml.rels'), {
    open(name, a) {
      if (name !== 'Relationship') return
      if (a.TargetMode === 'External' || a.Type?.endsWith('/externalLink')) {
        external = true
        return
      }
      if (a.Type?.endsWith('/worksheet')) links.set(a.Id, relPath(a.Target))
      if (a.Type?.endsWith('/sharedStrings')) sharedPath = relPath(a.Target)
      if (a.Type?.endsWith('/styles')) stylePath = relPath(a.Target)
    },
  })
  const tabs: Tab[] = []
  let date1904 = false
  parseXml(part(parts, 'xl/workbook.xml'), {
    open(name, a, parent) {
      if (name === 'workbookPr') date1904 = yes(a.date1904)
      if (name !== 'sheet' || parent !== 'sheets') return
      const id = a['r:id'] ?? Object.entries(a).find(([key]) => key.endsWith(':id'))?.[1]
      const path = links.get(id)
      if (path && a.name)
        tabs.push({
          name: unescapeText(a.name),
          path,
          hidden: a.state === 'hidden' || a.state === 'veryHidden',
        })
    },
  })
  need(
    tabs.some((t) => !t.hidden),
    'No visible worksheets.',
    '没有可见工作表。',
  )
  need(
    new Set(tabs.map((t) => t.name)).size === tabs.length &&
      new Set(tabs.map((t) => t.path)).size === tabs.length,
    'Duplicate worksheet identifiers.',
    '存在重复工作表。',
  )
  return {
    parts,
    tabs,
    date1904,
    external,
    shared: sharedPath ? strings(part(parts, sharedPath)) : [],
    styles: stylePath ? styles(part(parts, stylePath)) : [],
  }
}

function value(raw: string, kind: string | undefined, shared: string[]): Value {
  if (kind === 'inlineStr' || kind === 'str' || kind === 'e' || kind === 'd') return unescapeText(raw)
  if (!raw) return null
  if (kind === 's') {
    const idx = Number(raw)
    need(
      Number.isInteger(idx) && idx >= 0 && idx < shared.length,
      'Broken shared string reference.',
      '共享字符串索引无效。',
    )
    return shared[idx]
  }
  if (kind === 'b') return yes(raw)
  need(!kind || kind === 'n', 'Unsupported cell type.', '遇到无法识别的单元格类型。')
  const n = Number(raw)
  need(Number.isFinite(n), 'Malformed numeric cell.', '数字单元格格式错误。')
  return n
}
function range(s: string) {
  const [start, end] = s.split(':')
  const a = address(start),
    b = address(end ?? start)
  return { first: a.row, last: b.row, left: a.col, right: b.col }
}
export function readGrid(book: Book, name: string): Grid {
  const tab = book.tabs.find((t) => t.name === name)
  need(tab && !tab.hidden, 'Choose a visible worksheet.', '请选择可见的工作表。')
  const rows: Row[] = [],
    hiddenCols = new Set<number>(),
    blocks: Range[] = []
  let row: Row | undefined,
    cell: Cell | undefined,
    kind: string | undefined,
    raw = '',
    inText = false,
    phonetic = false
  const zero = (s?: string) => s != null && s.trim() !== '' && Number(s) === 0
  let rowsHiddenByDefault = false
  let guarded = false,
    num = 0,
    col = 0,
    count = 0
  parseXml(part(book.parts, tab.path), {
    open(tag, a, parent) {
      if (tag === 'sheetFormatPr') rowsHiddenByDefault = yes(a.zeroHeight) || zero(a.defaultRowHeight)
      if (tag === 'sheetProtection' && a.sheet !== '0' && a.sheet !== 'false') guarded = true
      if (tag === 'mergeCell' && a.ref) blocks.push(range(a.ref))
      if (tag === 'col' && parent === 'cols' && (yes(a.hidden) || zero(a.width))) {
        const lo = +a.min,
          hi = +a.max
        need(
          Number.isInteger(lo) && Number.isInteger(hi) && lo > 0 && hi <= 16384,
          'Invalid hidden column span.',
          '隐藏列范围无效。',
        )
        for (let c = lo; c <= hi; c++) hiddenCols.add(c)
      }
      if (tag === 'row' && parent === 'sheetData') {
        const n = a.r ? +a.r : num + 1
        need(
          Number.isInteger(n) && n > num && n <= 1048576,
          'Rows are not uniquely numbered.',
          '工作表行号重复或异常。',
        )
        num = n
        row = {
          n,
          cells: new Map(),
          hidden:
            yes(a.hidden) || zero(a.ht) || (rowsHiddenByDefault && a.hidden == null && a.ht == null),
        }
        col = 0
      }
      if (!row) return
      if (tag === 'c' && parent === 'row') {
        need(
          ++count <= limits.cells,
          'A worksheet can have up to 650,000 stored cells.',
          '单张表最多支持 65 万个已存储单元格。',
        )
        const ref = a.r ? address(a.r) : { row: num, col: col + 1 }
        need(
          ref.row === num && ref.col > col,
          'Unexpected cell order or duplicate addresses.',
          '单元格顺序异常或地址重复。',
        )
        col = ref.col
        const style = Number(a.s ?? 0)
        need(
          Number.isInteger(style) && style >= 0 && style <= 65535,
          'Invalid cell style.',
          '单元格样式无效。',
        )
        kind = a.t
        cell = { v: null, style }
        if (kind === 'e') cell.error = true
        if (kind === 'd' || book.styles[style]?.date) cell.date = true
        if (book.styles[style]?.format) cell.format = book.styles[style].format
        raw = ''
      }
      if (!cell) return
      if (tag === 'rPh') phonetic = true
      if (tag === 'is' && parent === 'c') inText = true
      if (tag === 'f' && parent === 'c') {
        cell.formula = ''
        if (a.ref && (a.t === 'array' || a.t === 'dataTable')) blocks.push(range(a.ref))
      }
    },
    content(s, tag, parent) {
      if (!cell) return
      if (tag === 'f' && parent === 'c') cell.formula += s
      if ((tag === 'v' && parent === 'c') || (inText && tag === 't' && !phonetic)) raw += s
    },
    close(tag, parent) {
      if (tag === 'rPh') phonetic = false
      if (tag === 'is') inText = false
      if (tag === 'c' && parent === 'row' && cell && row) {
        cell.v = value(raw, kind, book.shared)
        row.cells.set(col, cell)
        cell = undefined
      }
      if (tag === 'row' && parent === 'sheetData' && row) {
        if ([...row.cells.values()].some((c) => !blank(c.v) || c.formula !== undefined)) rows.push(row)
        row = undefined
      }
    },
  })
  return { name, rows, hiddenCols, protected: guarded, blocks, date1904: book.date1904 }
}
