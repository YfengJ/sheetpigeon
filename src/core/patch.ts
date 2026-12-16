import { address, coord, enc, need, type Edit } from './common.ts'
import { pack } from './archive.ts'
import { part, type Book } from './read.ts'
import { cellXml } from './write.ts'
import { parseXml, replaceText, type Replacement } from './xml.ts'

function prefix(tag: string) {
  return tag.slice(0, tag.lastIndexOf(':') + 1)
}
function patchSheet(source: string, targets: Map<number, Edit[]>) {
  const changes: Replacement[] = []
  let active: Edit[] = []
  let row = 0,
    col = 0,
    next = 0,
    start = -1,
    meta = false,
    fx = false,
    style = 0,
    p = '',
    valueStart = -1
  function insertBefore(end: number, limit: number) {
    const items: string[] = []
    while (next < active.length && active[next].col < limit) {
      const e = active[next++]
      items.push(cellXml(coord(row, e.col), e.v, e.style ?? 0, p))
    }
    if (items.length) changes.push({ start: end, end, content: items.join('') })
  }
  parseXml(source, {
    open(tag, a, parent, end, full) {
      if (tag === 'row' && parent === 'sheetData') {
        row = a.r ? Number(a.r) : row + 1
        active = targets.get(row) ?? []
        p = prefix(full)
        next = col = 0
      }
      if (tag === 'c' && parent === 'row') {
        col = a.r ? address(a.r).col : col + 1
        start = source.lastIndexOf('<', end - 1)
        style = Number(a.s ?? 0)
        meta = a.cm != null || a.vm != null
        fx = false
        valueStart = -1
        insertBefore(start, col)
      }
      if (tag === 'extLst' && parent === 'c') meta = true
      if (tag === 'f' && parent === 'c') fx = true
      if (tag === 'v' && parent === 'c') valueStart = source.lastIndexOf('<', end - 1)
    },
    close(tag, parent, end, full, empty) {
      // A changed input can affect calculations on any sheet. Don't leave
      // previously cached answers in formula cells for non-calculating readers.
      if (tag === 'v' && parent === 'c' && fx && valueStart >= 0)
        changes.push({ start: valueStart, end, content: '' })
      if (tag === 'c' && parent === 'row' && active[next]?.col === col) {
        const ref = coord(row, col)
        need(
          !fx && !meta,
          'Cannot replace a formula or linked cell at ' + ref + '.',
          '无法替换含公式或关联数据的单元格 ' + ref + '。',
        )
        const item = active[next++]
        changes.push({ start, end, content: cellXml(ref, item.v, style, prefix(full)) })
      }
      if (tag === 'row' && parent === 'sheetData' && active.length) {
        need(!empty, 'Missing target row.', '缺少目标行。')
        insertBefore(source.lastIndexOf('<', end - 1), Infinity)
        targets.delete(row)
        active = []
      }
    },
  })
  need(!targets.size, 'Some target rows were not found.', '部分目标行不存在。')
  return changes.length ? replaceText(source, changes) : null
}

function requestRecalc(source: string) {
  let found = false,
    p = '',
    insert = -1
  const changes: Replacement[] = []
  const afterCalc = [
    'oleSize',
    'customWorkbookViews',
    'pivotCaches',
    'smartTagPr',
    'smartTagTypes',
    'webPublishing',
    'fileRecoveryPr',
    'webPublishObjects',
    'extLst',
  ]
  parseXml(source, {
    open(tag, _, parent, end, full) {
      if (tag === 'workbook') p = prefix(full)
      if (parent !== 'workbook') return
      if (insert < 0 && afterCalc.includes(tag)) insert = source.lastIndexOf('<', end - 1)
      if (tag === 'calcPr') {
        found = true
        const start = source.lastIndexOf('<', end - 1)
        const content = source
          .slice(start, end)
          .replace(/\s+(?:fullCalcOnLoad|forceFullCalc)\s*=\s*(?:"[^"]*"|'[^']*')/g, '')
          .replace(/(\/?>)$/, ' fullCalcOnLoad="1" forceFullCalc="1"$1')
        changes.push({ start, end, content })
      }
    },
    close(tag, _, end) {
      if (tag === 'workbook' && !found) {
        if (insert < 0) insert = source.lastIndexOf('<', end - 1)
        changes.push({
          start: insert,
          end: insert,
          content: `<${p}calcPr fullCalcOnLoad="1" forceFullCalc="1"/>`,
        })
      }
    },
  })
  return replaceText(source, changes)
}
export function patchBook(book: Book, sheet: string, edits: Edit[]) {
  const original = book.tabs.find((tab) => tab.name === sheet && !tab.hidden)
  need(original, 'No writable worksheet.', '工作表无法写入。')
  const targets = new Map<number, Edit[]>()
  const seen = new Set<string>()
  for (const e of edits) {
    const ref = coord(e.row, e.col)
    need(
      !seen.has(ref) && e.col > 0 && e.row > 0,
      'Duplicate or invalid target ' + ref,
      '目标单元格重复或无效 ' + ref,
    )
    seen.add(ref)
    const list = targets.get(e.row) ?? []
    list.push(e)
    targets.set(e.row, list)
  }
  for (const list of targets.values()) list.sort((a, b) => a.col - b.col)
  const parts = { ...book.parts }
  if (edits.length) {
    for (const tab of book.tabs) {
      const newText = patchSheet(part(parts, tab.path), original === tab ? targets : new Map())
      if (newText !== null) parts[tab.path] = enc.encode(newText)
    }
    parts['xl/workbook.xml'] = enc.encode(requestRecalc(part(parts, 'xl/workbook.xml')))
  }
  return pack(parts)
}
