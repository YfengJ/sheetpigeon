import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'

export type Lang = 'en' | 'zh'
export type FileData = { name: string; bytes: Uint8Array }
export type Words = { en: string; zh: string }
export class Problem extends Error {
  zh: string
  constructor(en: string, zh: string) {
    super(en)
    this.name = 'Problem'
    this.zh = zh
  }
}
export function need(ok: unknown, en: string, zh: string): asserts ok {
  if (!ok) throw new Problem(en, zh)
}
export function describe(error: unknown): Words {
  return error instanceof Problem
    ? { en: error.message, zh: error.zh }
    : {
        en: 'Could not read this file. Try saving a fresh .xlsx copy.',
        zh: '无法读取文件。请另存为新的 .xlsx 后重试。',
      }
}

export const MiB = 1024 * 1024
export const limits = {
  file: 32 * MiB,
  batch: 96 * MiB,
  expanded: 144 * MiB,
  files: 200,
  rows: 50000,
  columns: 256,
  cells: 650000,
}
export const enc = new TextEncoder()
export const digest = (bytes: Uint8Array | string) =>
  bytesToHex(sha256(typeof bytes === 'string' ? enc.encode(bytes) : bytes))
export const local = (lang: Lang) => (en: string, zh: string) => (lang === 'zh' ? zh : en)
export function safeName(text: string) {
  const s = Array.from(
    text.normalize('NFC').replace(/[\/\\:*?"<>|\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, '_'),
  )
    .slice(0, 62)
    .join('')
    .trim()
    .replace(/^\.+|\.+$/g, '')
    .trim()
  return !s || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s) ? 'Sheet' : s
}
export const cleanHeading = (s: string) =>
  s
    .replace(/^\uFEFF/, '')
    .trim()
    .normalize('NFC')
export const headingKey = (s: string) => cleanHeading(s).toLowerCase()
export function colName(n: number) {
  let out = ''
  while (n > 0) {
    n--
    out = String.fromCharCode(65 + (n % 26)) + out
    n = Math.floor(n / 26)
  }
  return out
}
export const coord = (row: number, col: number) => colName(col) + row
export function address(ref: string) {
  const m = /^\$?([A-Z]{1,3})\$?([1-9]\d{0,6})$/i.exec(ref)
  need(m, 'Invalid Excel cell address.', '单元格地址无效。')
  let c = 0
  for (const ch of m[1].toUpperCase()) c = c * 26 + ch.charCodeAt(0) - 64
  need(c <= 16384 && +m[2] <= 1048576, 'Cell outside worksheet bounds.', '单元格超出了工作表范围。')
  return { row: +m[2], col: c }
}

export type Value = string | number | boolean | null
export const blank = (v: Value | undefined) => v == null || (typeof v === 'string' && !v.trim())
export const valueText = (v: Value | undefined) =>
  v == null ? '' : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v)
export function storageType(value: Value, lang: Lang) {
  const t = local(lang)
  if (value === null) return t('Blank', '空白')
  if (typeof value === 'number') return t('Number', '数字')
  if (typeof value === 'boolean') return t('Boolean', '布尔值')
  return t('Text', '文本')
}
export type Cell = {
  v: Value
  style?: number
  formula?: string
  error?: boolean
  date?: boolean
  format?: string
}
export type Row = { n: number; cells: Map<number, Cell>; hidden?: boolean }
export type Tab = { name: string; path: string; hidden: boolean }
export type Range = { first: number; last: number; left: number; right: number }
export type Grid = {
  name: string
  rows: Row[]
  hiddenCols: Set<number>
  protected: boolean
  blocks: Range[]
  date1904: boolean
}
export type Rule = 'same' | 'text' | 'number' | 'count' | 'date'
export type Field = { name: string; rule: Rule; required?: boolean }
export type Plan = {
  sheet: string
  header: number
  end?: number
  keys: string[]
  group?: string
  show: string[]
  edit: Field[]
  mode: 'tagged' | 'plain'
}
export type Source = { file: string; sheet: string; cell: string }
export type Edit = { row: number; col: number; v: Value; style?: number }
export const TAG = 'SheetPigeon ID'
export const dateISO = (n: number, date1904 = false) => {
  const days = Math.floor(n)
  if (!date1904 && days === 60) return '1900-02-29'
  const d = new Date((days - 25569 + (date1904 ? 1462 : days < 60 ? 1 : 0)) * 86400000)
  return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : ''
}
export function isoSerial(s: string, date1904 = false): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return
  const dt = new Date(s + 'T00:00:00Z')
  if (!Number.isFinite(dt.getTime()) || dt.toISOString().slice(0, 10) !== s) return
  const value = dt.getTime() / 86400000 + 25569
  const n = value - (date1904 ? 1462 : value <= 60 ? 1 : 0)
  return n >= (date1904 ? 0 : 1) && n < 2958466 - (date1904 ? 1462 : 0) ? n : undefined
}
export function display(cell: Cell | undefined, date1904 = false) {
  if (!cell) return ''
  if (cell.formula !== undefined && cell.v === null) return '=' + cell.formula
  if (cell.date && typeof cell.v === 'number') {
    const days = dateISO(cell.v, date1904)
    const seconds = Math.round((cell.v - Math.floor(cell.v)) * 86400)
    if (seconds)
      return (
        days +
        ' ' +
        [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
          .map((n) => String(n).padStart(2, '0'))
          .join(':')
      )
    return days
  }
  if (
    typeof cell.v === 'number' &&
    /^0{2,30}$/.test(cell.format ?? '') &&
    Number.isInteger(cell.v) &&
    cell.v >= 0
  )
    return String(cell.v).padStart(cell.format!.length, '0')
  return valueText(cell.v)
}
