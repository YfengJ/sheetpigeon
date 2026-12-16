import { limits, need, type Lang, type Plan, type Words, type FileData } from './core/common.ts'
import type { ExportRequest, Snapshot } from './core/session.ts'
export type Request<Input = FileData> =
  | { kind: 'open'; file: Input }
  | { kind: 'example'; lang: Lang }
  | { kind: 'exampleFiles'; lang: Lang }
  | { kind: 'inspect'; sheet: string; header?: number; end?: number }
  | { kind: 'configure'; plan: Plan }
  | { kind: 'suggest'; file: Input; sheet: string; header: number; end: number }
  | { kind: 'receive'; files: Input[]; remove?: number }
  | { kind: 'export'; options: ExportRequest }

// An offline WebKit worker cannot reliably read a File belonging to a file://
// page. Read it in its original document, then transfer the buffer exactly once.
export async function stage(job: Request<File>) {
  const transfer: Transferable[] = []
  const read = async (file: File): Promise<FileData> => {
    const data = await file.arrayBuffer()
    transfer.push(data)
    return { name: file.name, bytes: new Uint8Array(data) }
  }
  let request: Request
  switch (job.kind) {
    case 'open': {
      const isProject = /\.pigeon$/i.test(job.file.name)
      need(
        isProject || /\.xlsx$/i.test(job.file.name),
        'Open one .xlsx master or a saved .pigeon project.',
        '请选择一个 .xlsx 总表或 .pigeon 项目文件。',
      )
      need(
        job.file.size <= (isProject ? limits.expanded : limits.file),
        'That file is too large. Use a master up to 32 MiB.',
        '文件过大，请使用不超过 32 MiB 的总表。',
      )
      request = { kind: 'open', file: await read(job.file) }
      break
    }
    case 'suggest':
      need(
        /\.json$/i.test(job.file.name) && job.file.size <= 2 * 1024 * 1024,
        'Choose a SheetPigeon JSON plan up to 2 MiB.',
        '请选择小于 2 MiB 的 JSON 收表配置。',
      )
      request = { ...job, file: await read(job.file) }
      break
    case 'receive':
      need(
        job.files.length <= limits.files &&
          job.files.reduce((sum, f) => sum + f.size, 0) <= limits.batch,
        'Choose up to 200 files, 96 MiB in total.',
        '请选择至多 200 个文件，合计不超过 96 MiB。',
      )
      request = { ...job, files: await Promise.all(job.files.map(read)) }
      break
    default:
      request = job
  }
  return { request, transfer }
}
export type Response = { snapshot?: Snapshot; download?: FileData; error?: Words; progress?: number }
