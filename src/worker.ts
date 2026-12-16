import { need, describe } from './core/common.ts'
import { Session, resume } from './core/session.ts'
import { example, exampleFiles } from './demo.ts'
import type { Request, Response } from './protocol.ts'

let current: Session | undefined
const send = (response: Response) =>
  self.postMessage(response, { transfer: response.download ? [response.download.bytes.buffer] : [] })
const progress = (index: number) => send({ progress: index })
function run(job: Request): Response {
  if (job.kind === 'exampleFiles')
    return { download: { name: 'SheetPigeon-' + job.lang + '.zip', bytes: exampleFiles(job.lang) } }
  if (job.kind === 'example') {
    const { session, replies } = example(job.lang)
    const snapshot = session.receive(replies)
    current = session
    return { snapshot }
  }
  if (job.kind === 'open') {
    const isProject = /\.pigeon$/i.test(job.file.name)
    const data = job.file
    if (isProject) {
      const { session, snapshot } = resume(data.bytes)
      current = session
      return { snapshot }
    }
    const session = new Session(data)
    const snapshot = session.setup()
    current = session
    return { snapshot }
  }
  need(current, 'Open the master file again.', '请重新打开总表。')
  switch (job.kind) {
    case 'suggest':
      return { snapshot: current.suggest(job.file.bytes, job.sheet, job.header, job.end) }
    case 'inspect':
      return { snapshot: current.setup(job.sheet, job.header, job.end) }
    case 'configure':
      return { snapshot: current.configure(job.plan, progress) }
    case 'receive':
      return { snapshot: current.receive(job.files, progress, job.remove) }
    case 'export':
      return { download: current.output(job.options) }
  }
}
self.onmessage = (event: MessageEvent<Request>) => {
  try {
    send(run(event.data))
  } catch (error) {
    send({ error: describe(error) })
  }
}
