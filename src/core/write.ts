import { coord, colName, need, valueText, type Rule, type Value } from './common.ts'
import { pack } from './archive.ts'
import { declaration, excelText, relationships, spreadsheet, xml } from './xml.ts'

export type Column = {
  name: string
  edit?: Rule
  required?: boolean
  text?: boolean
  date?: boolean
  width?: number
}
export type Table = {
  name: string
  title: string
  subtitle?: string
  cols: Column[]
  data: Value[][]
  date1904?: boolean
}
export function cellXml(ref: string, value: Value, style: number, prefix = '') {
  const open = `<${prefix}c r="${ref}" s="${style}"`
  if (value === null) return open + '/>'
  if (typeof value === 'string')
    return (
      open +
      ` t="inlineStr"><${prefix}is><${prefix}t xml:space="preserve">${excelText(value)}</${prefix}t></${prefix}is></${prefix}c>`
    )
  if (typeof value === 'boolean')
    return open + ` t="b"><${prefix}v>${value ? 1 : 0}</${prefix}v></${prefix}c>`
  need(Number.isFinite(value), 'Invalid numeric value.', '数值无效。')
  return open + `><${prefix}v>${value}</${prefix}v></${prefix}c>`
}
const pkg = 'http://schemas.openxmlformats.org/package/2006/relationships'
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.'
const variants = [
  // font, fill, number format, alignment, bottom border
  [0, 0, 0, 'left', 0], // 0 plain
  [1, 0, 0, 'left', 1], // 1 title
  [2, 2, 0, 'center', 0], // 2 header
  [2, 3, 0, 'center', 0], // 3 input header
  [0, 3, 0, 'general', 0], // 4 input
  [0, 0, 49, 'left', 0], // 5 identifier
  [0, 3, 49, 'left', 0], // 6 input text
  [0, 0, 164, 'right', 0], // 7 date
  [0, 3, 164, 'right', 0], // 8 input date
  [0, 0, 0, 'general', 0], // 9 plain
  [3, 0, 49, 'left', 0], // 10 receipt
  [0, 3, 1, 'right', 0], // 11 count
]
const fonts = [
  [10, '233B50', false],
  [14, '132D33', true],
  [10, '162D37', true],
  [10, '677779', false],
]
const styles =
  declaration +
  `<styleSheet xmlns="${spreadsheet}">
<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts>
<fonts count="4">${fonts.map(([n, c, b]) => `<font>${b ? '<b/>' : ''}<sz val="${n}"/><color rgb="FF${c}"/><name val="Helvetica Neue"/><family val="2"/></font>`).join('')}</fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${['F2F2F2', 'FFF0BB'].map((c) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`).join('')}</fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF85ABA8"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${variants.length}">${variants.map(([ft, fill, fmt, align, b]) => `<xf numFmtId="${fmt}" fontId="${ft}" fillId="${fill}" borderId="${b}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1" applyNumberFormat="1"><alignment horizontal="${align}" vertical="center"/></xf>`).join('')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
export const HEADER = 5
function widthOf(v: Value) {
  return Array.from(valueText(v)).reduce((len, ch) => len + (ch.charCodeAt(0) > 255 ? 2 : 1), 0)
}
function sheetXml({ title, subtitle, name, cols, data }: Table) {
  const last = colName(cols.length + 1),
    bottom = data.length + HEADER
  need(
    cols.length > 0 && cols.length <= 16383 && bottom <= 1048576,
    'Too much data for one Excel worksheet.',
    '数据量超过单张工作表的容量。',
  )
  const widths = cols.map(
    (c, i) =>
      c.width ??
      Math.min(
        54,
        Math.max(14, widthOf(c.name) + 6, ...data.slice(0, 100).map((row) => widthOf(row[i]) + 3)),
      ),
  )
  const columnXml = widths
    .map((w, i) => `<col min="${i + 2}" max="${i + 2}" width="${w}" customWidth="1"/>`)
    .join('')
  const style = cols.map((c) =>
    c.date ? (c.edit ? 8 : 7) : c.text ? (c.edit ? 6 : 5) : c.edit === 'count' ? 11 : c.edit ? 4 : 9,
  )
  const rows = [
    `<row r="2" ht="23" customHeight="1">${cols.map((_, i) => cellXml(coord(2, i + 2), i === 0 ? title : null, 1)).join('')}</row>`,
    `<row r="3">${cellXml('B3', subtitle ?? name, 0)}</row>`,
    `<row r="5" ht="18" customHeight="1">${cols.map((c, i) => cellXml(coord(5, i + 2), c.name, c.edit ? 3 : 2)).join('')}</row>`,
  ]
  data.forEach((row, i) => {
    const r = i + HEADER + 1
    rows.push(
      `<row r="${r}" ht="16" customHeight="1">${cols.map((_, j) => cellXml(coord(r, j + 2), row[j] ?? null, style[j])).join('')}</row>`,
    )
  })
  const checks = cols.flatMap((c, i) => {
    const col = colName(i + 2)
    const kind = c.edit === 'count' ? 'whole' : c.edit === 'number' ? 'decimal' : ''
    if (!kind || !data.length) return []
    const op = kind === 'whole' ? 'greaterThanOrEqual' : 'between'
    const bounds =
      kind === 'whole'
        ? '<formula1>0</formula1>'
        : '<formula1>-1E+307</formula1><formula2>1E+307</formula2>'
    return [
      `<dataValidation type="${kind}" operator="${op}" allowBlank="${c.required ? 0 : 1}" showErrorMessage="1" sqref="${col}6:${col}${bottom}">${bounds}</dataValidation>`,
    ]
  })
  return (
    declaration +
    `<worksheet xmlns="${spreadsheet}">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="B2:${last}${bottom}"/>
<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane xSplit="2" ySplit="5" topLeftCell="C6" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="C6" sqref="C6"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols><col min="1" max="1" width="2.83203125" customWidth="1"/>${columnXml}</cols>
<sheetData>${rows.join('')}</sheetData>
<autoFilter ref="B5:${last}${bottom}"/>
${checks.length ? `<dataValidations count="${checks.length}">${checks.join('')}</dataValidations>` : ''}
<pageMargins left="0.25" right="0.25" top="0.25" bottom="0.25" header="0.1" footer="0.1"/>
<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`
  )
}
// A fresh package, never a filtered copy of the owner's workbook. The
// caller passes a projection of allowed values. No imported XML is accepted.
export function tables(sheets: Table[]) {
  need(
    sheets.length > 0 && sheets.every((s) => !!s.date1904 === !!sheets[0].date1904),
    'Check the workbook date system.',
    '请检查工作簿日期系统。',
  )
  const parts: Record<string, string> = {
    '[Content_Types].xml':
      declaration +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${mime}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${mime}styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${mime}worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels':
      declaration +
      `<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${relationships}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml':
      declaration +
      `<workbook xmlns="${spreadsheet}" xmlns:r="${relationships}"><workbookPr date1904="${sheets[0].date1904 ? 1 : 0}"/><bookViews><workbookView/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcMode="autoNoTable" iterate="1" iterateCount="100" iterateDelta="0.001"/></workbook>`,
    'xl/_rels/workbook.xml.rels':
      declaration +
      `<Relationships xmlns="${pkg}">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${relationships}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rStyles" Type="${relationships}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': styles,
  }
  sheets.forEach((sheet, i) => {
    parts['xl/worksheets/sheet' + (i + 1) + '.xml'] = sheetXml(sheet)
  })
  return pack(parts)
}
