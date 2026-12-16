import { inflateSync, zipSync } from 'fflate'
import { enc, limits, need, Problem } from './common.ts'

export type Parts = Record<string, Uint8Array>
const table = Uint32Array.from({ length: 256 }, (_, i) => {
  let v = i
  for (let b = 0; b < 8; b++) v = (v >>> 1) ^ (v & 1 ? 0xedb88320 : 0)
  return v >>> 0
})
function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff
  for (const byte of bytes) crc = (crc >>> 8) ^ table[(crc ^ byte) & 255]
  return (crc ^ 0xffffffff) >>> 0
}
function valid(ok: unknown): asserts ok {
  need(
    ok,
    'Invalid or damaged ZIP. Use an unencrypted .xlsx or ZIP file.',
    '压缩包无效或损坏，请使用未加密的 .xlsx 或 ZIP 文件。',
  )
}
export function text(bytes: Uint8Array) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Problem('Expected UTF-8 text.', '需要 UTF-8 编码的文本。')
  }
}
// Office files and reply collections are ordinary ZIP32 archives. Inspect the
// central directory and enforce bounds before allocating any inflated entry.
// Names are never interpreted as host filesystem paths.
export function unpack(bytes: Uint8Array, budget = limits.expanded, maxEntries = 4000): Parts {
  try {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const u16 = (i: number) => v.getUint16(i, true)
    const u32 = (i: number) => v.getUint32(i, true)
    let end = bytes.length - 22
    const min = Math.max(0, end - 65535)
    while (end >= min && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--
    valid(end >= min && u16(end + 4) === 0 && u16(end + 6) === 0 && u16(end + 8) === u16(end + 10))
    const count = u16(end + 10)
    need(count <= maxEntries, 'Too many files inside the archive.', '压缩包内文件过多。')
    let cursor = u32(end + 16)
    const directory = cursor
    valid(cursor + u32(end + 12) === end)
    const files = Object.create(null) as Parts
    for (let i = 0; i < count; i++) {
      valid(u32(cursor) === 0x02014b50)
      const flags = u16(cursor + 8),
        mode = u16(cursor + 10),
        crc = u32(cursor + 16)
      const size = u32(cursor + 20),
        raw = u32(cursor + 24),
        offset = u32(cursor + 42)
      const n = u16(cursor + 28),
        start = cursor + 46
      const name = text(bytes.subarray(start, start + n))
      cursor = start + n + u16(cursor + 30) + u16(cursor + 32)
      valid(cursor <= end && n > 0 && n <= 4096)
      valid(
        !name.startsWith('/') &&
          !/[\\\0]/.test(name) &&
          !name.split('/').some((s) => s === '..' || s === '.') &&
          !(name in files) &&
          !Object.hasOwn(Object.prototype, name),
      )
      need(
        !(flags & 1),
        'Encrypted files cannot be read. Save an unencrypted copy.',
        '文件已加密。请另存未加密的副本。',
      )
      valid((mode === 0 || mode === 8) && u32(offset) === 0x04034b50 && u16(offset + 8) === mode)
      valid(u16(offset + 26) === n && text(bytes.subarray(offset + 30, offset + 30 + n)) === name)
      const data = offset + 30 + n + u16(offset + 28)
      valid(data + size <= directory && (mode !== 0 || size === raw))
      need(raw <= budget, 'The unpacked data exceeds the size limit.', '解压后的内容超过大小限制。')
      budget -= raw
      const input = bytes.subarray(data, data + size)
      const value = mode === 0 ? input : inflateSync(input, { out: new Uint8Array(raw + 1) })
      valid(value.length === raw && crc32(value) === crc)
      files[name] = value
    }
    valid(cursor === end)
    return files
  } catch (err) {
    if (err instanceof Problem) throw err
    throw new Problem('Cannot read this ZIP file.', '无法读取此压缩包。')
  }
}
export function pack(parts: Record<string, Uint8Array | string>, level: 0 | 1 | 6 = 6) {
  const entries = Object.create(null) as Parts
  for (const [name, value] of Object.entries(parts))
    entries[name] = typeof value === 'string' ? enc.encode(value) : value
  return zipSync(entries, { level, mtime: new Date(2020, 0, 1, 0, 0, 0) })
}
