import { blank, headingKey, limits, need, type Grid, type Row } from './common.ts'

function decode(bytes: Uint8Array) {
  const bom =
    bytes[0] === 255 && bytes[1] === 254
      ? 'utf-16le'
      : bytes[0] === 254 && bytes[1] === 255
        ? 'utf-16be'
        : bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191
          ? 'utf-8'
          : undefined
  for (const encoding of bom ? [bom] : ['utf-8', 'gb18030']) {
    try {
      return new TextDecoder(encoding, { fatal: true }).decode(bytes)
    } catch {
      // An explicit byte order mark is authoritative. Don't guess a second
      // encoding if the declared one has a partial or invalid character.
    }
  }
  need(false, 'Save the CSV in UTF-8.', '请将 CSV 另存为 UTF-8。')
}

// Parse quoted separators, doubled quotes and multiline fields the same way
// during detection and import. Never validate a large file under a guessed
// dialect. A sample may end before a field or an escaped pair is complete.
function records(
  body: string,
  separator: string,
  visit: (fields: string[], line: number) => void,
  sample = false,
) {
  const limit = sample ? Math.min(65536, body.length) : body.length
  let index = 1,
    values: string[] = [],
    s = '',
    quoted = false,
    afterQuote = false,
    cells = 0,
    populated = 0
  const push = () => {
    if (!sample) {
      need(
        s.length <= 32767,
        'CSV field longer than 32,767 characters.',
        'CSV 单元格文本超过 32767 字符。',
      )
      need(
        ++cells <= limits.cells * 2 && values.length < 16384,
        'CSV has too many cells.',
        'CSV 的单元格数量过多。',
      )
    }
    values.push(s)
    s = ''
    afterQuote = false
  }
  const endRow = () => {
    push()
    if (values.some((x) => !blank(x))) {
      visit(values, index)
      populated++
    }
    index++
    values = []
  }
  for (let p = 0; p < limit; p++) {
    const c = body[p]
    if (quoted) {
      if (c === '"') {
        if (body[p + 1] === '"') {
          p++
          s += '"'
        } else {
          quoted = false
          afterQuote = true
        }
      } else s += c
      continue
    }
    if (c === separator) push()
    else if (c === '\r' || c === '\n') {
      if (c === '\r' && body[p + 1] === '\n') p++
      endRow()
      if (sample && populated >= 100) return
    } else if (!s && c === '"' && !afterQuote) quoted = true
    else {
      if (sample && afterQuote) return
      need(!afterQuote, 'Unexpected text after a closing CSV quote.', 'CSV 引号后有意外字符。')
      s += c
    }
  }
  if (sample && (quoted || limit < body.length)) return
  need(!quoted, 'Unclosed CSV quote.', 'CSV 引号没有闭合。')
  if (values.length || s || afterQuote) endRow()
}

function detect(body: string, known?: ReadonlySet<string>) {
  const declared = /^sep=([,;\t])(?:\r|\n)/i.exec(body)
  if (declared) return declared[1]
  // A list of product names in a note may have more commas than the whole
  // table has separators. Prefer the actual collection headings, then the
  // number of rows that agree on a multi-column width.
  const options = ['\t', ',', ';'].map((separator) => {
    const widths = new Map<number, number>()
    let headers = 0,
      consistent = 0,
      rows = 0,
      width = 0
    records(
      body,
      separator,
      (fields) => {
        if (fields.length < 2) return
        if (known) {
          const matches = new Set(fields.map(headingKey).filter((key) => known.has(key)))
          if (matches.size >= 2) headers = Math.max(headers, matches.size)
        }
        const count = (widths.get(fields.length) ?? 0) + 1
        widths.set(fields.length, count)
        consistent = Math.max(consistent, count)
        rows++
        if (!width) width = fields.length
      },
      true,
    )
    return { separator, headers, consistent, rows, width }
  })
  return options.sort(
    (a, b) =>
      b.headers - a.headers || b.consistent - a.consistent || b.rows - a.rows || b.width - a.width,
  )[0].separator
}

// Keep CSV values as text until a master column specifies a conversion.
export function csvGrid(bytes: Uint8Array, known?: ReadonlySet<string>): Grid {
  need(bytes.length <= limits.file, 'CSV exceeds 32 MiB.', 'CSV 超过 32 MiB。')
  const body = decode(bytes)
  need(!body.includes('\0'), 'Save the CSV without NUL characters.', 'CSV 中包含空字符，请转为 UTF-8。')
  const rows: Row[] = []
  records(body, detect(body, known), (values, n) => {
    rows.push({ n, cells: new Map(values.map((v, i) => [i + 1, { v }])) })
  })
  return { name: 'CSV', rows, hiddenCols: new Set(), protected: false, blocks: [], date1904: false }
}
