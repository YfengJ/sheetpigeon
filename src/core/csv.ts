import { blank, limits, need, type Grid, type Row } from './common.ts'

// Quoted delimiters, CR/LF, doubled quotes and multiline fields. Deliberately
// keep all CSV values as text until a master column specifies a conversion.
export function csvGrid(bytes: Uint8Array): Grid {
  need(bytes.length <= limits.file, 'CSV exceeds 32 MiB.', 'CSV 超过 32 MiB。')
  let body = ''
  try {
    body = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    try {
      body = new TextDecoder('gb18030', { fatal: true }).decode(bytes)
    } catch {
      need(false, 'Save the CSV in UTF-8.', '请将 CSV 另存为 UTF-8。')
    }
  }
  need(!body.includes('\0'), 'Save the CSV without NUL characters.', 'CSV 中包含空字符，请转为 UTF-8。')
  const candidates = ['\t', ',', ';']
  const scores = [0, 0, 0]
  let inside = false,
    lines = 0
  for (let i = 0; i < body.length && i < 65536 && lines < 12; i++) {
    const c = body[i]
    if (c === '"') inside = !inside
    if (!inside) {
      const k = candidates.indexOf(c)
      if (k >= 0) scores[k]++
      if (c === '\n') lines++
    }
  }
  const separator = candidates[scores.indexOf(Math.max(...scores))]
  const rows: Row[] = []
  let index = 1,
    values: string[] = [],
    s = '',
    quoted = false,
    afterQuote = false,
    cells = 0
  const push = () => {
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
    values.push(s)
    s = ''
    afterQuote = false
  }
  const endRow = () => {
    push()
    if (values.some((x) => !blank(x)))
      rows.push({ n: index, cells: new Map(values.map((v, i) => [i + 1, { v }])) })
    index++
    values = []
  }
  for (let p = 0; p < body.length; p++) {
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
    } else if (!s && c === '"' && !afterQuote) quoted = true
    else {
      need(!afterQuote, 'Unexpected text after a closing CSV quote.', 'CSV 引号后有意外字符。')
      s += c
    }
  }
  need(!quoted, 'Unclosed CSV quote.', 'CSV 引号没有闭合。')
  if (values.length || s || afterQuote) endRow()
  return { name: 'CSV', rows, hiddenCols: new Set(), protected: false, blocks: [], date1904: false }
}
