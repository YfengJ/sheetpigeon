import { SaxesParser } from 'saxes'
import { need, Problem } from './common.ts'

export const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
export const spreadsheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
export const relationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
export type Attrs = Record<string, string>
export const yes = (s?: string) => s === '1' || s === 'true'
export const xml = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
export function excelText(s: string) {
  need(
    s.length <= 32767,
    'Cell text exceeds Excel’s 32,767 character limit.',
    '单元格文本超过 Excel 的 32767 字符限制。',
  )
  return xml(
    s
      .replace(/_x[0-9a-f]{4}_/gi, (m) => '_x005F_' + m.slice(1))
      .replace(
        /[\u0000-\u0008\u000b-\u000d\u000e-\u001f\ufffe\uffff]/g,
        (c) => '_x' + c.charCodeAt(0).toString(16).padStart(4, '0') + '_',
      ),
  )
}
export const unescapeText = (s: string) =>
  s.replace(/_x([0-9a-f]{4})_/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
type Events = {
  open?: (name: string, attrs: Attrs, parent: string, end: number, full: string, empty: boolean) => void
  close?: (name: string, parent: string, end: number, full: string, empty: boolean) => void
  content?: (value: string, name: string, parent: string) => void
}
export function parseXml(source: string, events: Events) {
  try {
    const parser = new SaxesParser({ xmlns: false })
    const stack: string[] = []
    const chars = (s: string) => {
      events.content?.(s, stack.at(-1) ?? '', stack.at(-2) ?? '')
    }
    parser.on('doctype', () => {
      throw new Problem('XML with a DTD is not supported.', '不支持含 DTD 的 XML。')
    })
    parser.on('opentag', (tag) => {
      need(stack.length < 96, 'The XML structure is too deep.', 'XML 层级过深。')
      const name = tag.name.slice(tag.name.lastIndexOf(':') + 1)
      events.open?.(
        name,
        tag.attributes,
        stack.at(-1) ?? '',
        parser.position,
        tag.name,
        tag.isSelfClosing,
      )
      stack.push(name)
    })
    parser.on('closetag', (tag) => {
      const name = stack.pop()!
      events.close?.(name, stack.at(-1) ?? '', parser.position, tag.name, tag.isSelfClosing)
    })
    if (events.content) {
      parser.on('text', chars)
      parser.on('cdata', chars)
    }
    parser.write(source).close()
  } catch (err) {
    if (err instanceof Problem) throw err
    throw new Problem('Malformed or unsupported workbook XML.', '工作簿 XML 损坏或格式不受支持。')
  }
}
export type Replacement = { start: number; end: number; content: string }
// All positions refer to the unmodified XML, in UTF-16 code units.
export function replaceText(source: string, replacements: Replacement[]) {
  const pieces: string[] = []
  let cursor = 0
  for (const change of replacements.sort((a, b) => a.start - b.start || a.end - b.end)) {
    need(
      change.start >= cursor && change.end >= change.start,
      'Overlapping edits. No file was written.',
      '检测到重叠修改，没有写入文件。',
    )
    pieces.push(source.slice(cursor, change.start), change.content)
    cursor = change.end
  }
  pieces.push(source.slice(cursor))
  return pieces.join('')
}
