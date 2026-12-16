import { render } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import {
  Languages,
  ArrowUpRight,
  Download,
  FileLock2,
  FolderOpen,
  ChevronRight,
  HelpCircle,
  Save,
  CloudOff,
  TriangleAlert,
  Check,
} from 'lucide'
import type { Snapshot, ExportKind } from './core/session.ts'
import type { Decisions } from './core/output.ts'
import { stage, type Request, type Response } from './protocol.ts'
import { local, describe, type FileData, type Lang } from './core/common.ts'
import { Language, I, Brand, Modal, Help, repo, offlineApp } from './ui/common.tsx'
import { Setup } from './ui/setup.tsx'
import { Collect } from './ui/collect.tsx'
import { Review, Confirmation, type Section } from './ui/review.tsx'
import { Home } from './ui/home.tsx'
import Processor from './worker.ts?worker&inline'
import './ui/site.css'
import './ui/app.css'

type View = 'setup' | 'collect' | 'review'
type Dialog = 'help' | 'export' | 'close' | null
type Selection = { id: string; from: number | undefined; to: number }
function download({ name, bytes }: FileData) {
  const type = name.endsWith('.xlsx')
    ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    : name.endsWith('.zip')
      ? 'application/zip'
      : 'application/octet-stream'
  const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
function App() {
  const [lang, setLang] = useState<Lang>(() =>
    /(?:#|-)zh$/i.test(location.hash) ||
    (!/(?:#|-)en$/i.test(location.hash) && navigator.language.startsWith('zh'))
      ? 'zh'
      : 'en',
  )
  const t = local(lang)
  const [view, setView] = useState<View>('setup')
  const [tab, setTab] = useState<Section>('conflicts')
  const [state, setState] = useState<Snapshot>()
  const lastCommitted = useRef<Snapshot | undefined>(undefined)
  const [example, setExample] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [decisions, setDecisions] = useState<Decisions>({})
  const past = useRef<Selection[]>([]),
    future = useRef<Selection[]>([])
  const [busy, setBusy] = useState('')
  const [failure, setFailure] = useState('')
  const [toast, setToast] = useState('')
  const [modal, show] = useState<Dialog>(null)
  const [drop, setDrop] = useState(false)
  const [setupRevision, bump] = useState(0)
  const engine = useRef<Worker | null>(null)
  const loading = useRef(false)
  const imported = useRef(false)
  const master = useRef<HTMLInputElement>(null),
    replies = useRef<HTMLInputElement>(null)
  function move(v: View) {
    setView(v)
    window.scrollTo({ top: 0 })
  }
  async function request(job: Request<File>, callback?: (s: Snapshot) => void) {
    if (loading.current) return
    loading.current = true
    let worker: Worker
    try {
      worker = engine.current ??= new Processor()
    } catch {
      setFailure(
        t(
          'This browser could not start the offline processor. Try a recent Chrome, Firefox or Safari, or open the hosted app.',
          '浏览器未能启动本地处理进程，请使用新版 Chrome、Firefox 或 Safari，或打开网页版。',
        ),
      )
      loading.current = false
      return
    }
    const msg =
      job.kind === 'export' || job.kind === 'exampleFiles'
        ? t('Preparing download…', '正在生成下载文件…')
        : job.kind === 'receive'
          ? t('Matching replies…', '正在核对回表…')
          : t('Reading workbook…', '正在读取工作簿…')
    let visible = false
    const delay = window.setTimeout(() => {
      visible = true
      setBusy(msg)
    }, 150)
    function done() {
      clearTimeout(delay)
      setBusy('')
      loading.current = false
    }
    worker.onmessage = (event: MessageEvent<Response>) => {
      const r = event.data
      if (r.progress) {
        if (visible) setBusy(msg + ' ' + r.progress)
        return
      }
      done()
      if (r.error) {
        setFailure(r.error[lang])
        return
      }
      if (r.download) {
        download(r.download)
        if (job.kind === 'export' && job.options.kind === 'project') setDirty(false)
        setToast(t('Download started', '已开始下载') + ' · ' + r.download.name)
      }
      if (r.snapshot) {
        if (r.snapshot.plan) lastCommitted.current = r.snapshot
        setState(r.snapshot)
        callback?.(r.snapshot)
      }
    }
    worker.onerror = (e) => {
      done()
      e.preventDefault()
      setFailure(
        t(
          'The worker stopped. Reopen the saved project or original with a smaller batch.',
          '处理进程已停止。请打开已保存的项目或原表，减小批量后重试。',
        ),
      )
      engine.current?.terminate()
      engine.current = null
    }
    try {
      const payload = await stage(job)
      if (engine.current === worker) worker.postMessage(payload.request, payload.transfer)
    } catch (error) {
      done()
      setFailure(describe(error)[lang])
    }
  }
  function choose(id: string, n: number) {
    if (n === decisions[id]) return
    past.current.push({ id, from: decisions[id], to: n })
    if (past.current.length > 300) past.current.shift()
    future.current = []
    setDecisions({ ...decisions, [id]: n })
    setDirty(true)
  }
  function history(redo = false) {
    const item = (redo ? future : past).current.pop()
    if (!item) return
    ;(redo ? past : future).current.push(item)
    const copy = { ...decisions }
    const next = redo ? item.to : item.from
    if (next == null) delete copy[item.id]
    else copy[item.id] = next
    setDecisions(copy)
    setDirty(true)
  }
  function start(files: File[]) {
    if (!files.length) return
    if (files.length !== 1) {
      setFailure(
        t(
          'Start with one master .xlsx or .pigeon project. Add the replies on the next screen.',
          '请先打开一份 .xlsx 总表或 .pigeon 项目，下一步再添加多份回表。',
        ),
      )
      return
    }
    request({ kind: 'open', file: files[0] }, (s) => {
      setDecisions(s.decisions ?? {})
      setDirty(false)
      setExample(false)
      move(s.plan ? 'collect' : 'setup')
    })
  }
  function demo() {
    request({ kind: 'example', lang }, () => {
      setExample(true)
      setDirty(false)
      setTab('conflicts')
      move('review')
    })
  }
  function update(files: File[], remove?: number) {
    if (!files.length && remove == null) return
    request({ kind: 'receive', files, remove }, () => {
      if (files.length) imported.current = true
      past.current = []
      future.current = []
      setDirty(true)
      if (view !== 'collect') move('collect')
    })
  }
  function save(kind: ExportKind, group?: string, acknowledged = false) {
    show(null)
    request({ kind: 'export', options: { kind, lang, decisions, group, acknowledged } })
  }
  function exit() {
    show(null)
    engine.current?.terminate()
    engine.current = null
    lastCommitted.current = undefined
    imported.current = false
    if (/^#demo/.test(location.hash))
      try {
        window.history.replaceState(null, '', '#' + lang)
      } catch {
        /* file URL restrictions */
      }
    setState(undefined)
    setDirty(false)
    setExample(false)
    setDecisions({})
    past.current = []
    future.current = []
    setToast('')
    move('setup')
  }
  function home() {
    if (loading.current) return
    if (state && dirty && lastCommitted.current) show('close')
    else exit()
  }
  function review() {
    const r = state?.report
    setTab(r?.conflicts ? 'conflicts' : r?.warnings ? 'issues' : 'changes')
    move('review')
  }
  function toggle() {
    const next = lang === 'zh' ? 'en' : 'zh'
    setLang(next)
    try {
      window.history.replaceState(null, '', '#' + next)
    } catch {
      /* file URL restrictions */
    }
  }
  useEffect(() => {
    if (/^#demo(?:-(?:zh|en))?$/.test(location.hash)) demo()
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
    document.title = t(
      'SheetPigeon — Split Excel by team and reconcile replies',
      '收表鸽 SheetPigeon — 拆分 Excel，回收并核对各组修改',
    )
  }, [lang])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 3800)
    return () => clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    function before(e: BeforeUnloadEvent) {
      if (dirty && (!example || imported.current)) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    function over(e: DragEvent) {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault()
        if (!busy && !failure && !modal) setDrop(true)
      }
    }
    function leave(e: DragEvent) {
      if (e.relatedTarget === null) setDrop(false)
    }
    function dropped(e: DragEvent) {
      e.preventDefault()
      setDrop(false)
      if (busy || failure || modal || !e.dataTransfer) return
      const files = Array.from(e.dataTransfer.files)
      if (!state) start(files)
      else if (view === 'setup')
        setFailure(
          t(
            'Confirm the ID and editable columns before dropping replies.',
            '请先确认编号和填报列，再拖入回表。',
          ),
        )
      else update(files)
    }
    function key(e: KeyboardEvent) {
      if (!state || busy || failure || modal || document.querySelector('dialog[open]')) return
      if (!(e.ctrlKey || e.metaKey)) return
      if (e.key.toLowerCase() === 's' && state.plan && view !== 'setup') {
        e.preventDefault()
        save('project')
      }
      if (e.key.toLowerCase() === 'z' && view === 'review' && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault()
        history(e.shiftKey)
      }
    }
    window.addEventListener('dragover', over)
    window.addEventListener('drop', dropped)
    window.addEventListener('dragleave', leave)
    window.addEventListener('beforeunload', before)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', dropped)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('beforeunload', before)
      window.removeEventListener('keydown', key)
    }
  })
  const steps: [View, string][] = [
    ['setup', t('Setup', '设置')],
    ['collect', t('Collect', '收表')],
    ['review', t('Review', '核对')],
  ]
  return (
    <Language.Provider value={lang}>
      <input
        type="file"
        hidden
        ref={master}
        accept=".xlsx,.pigeon"
        aria-label={t('Master or project', '总表或项目')}
        onChange={(e) => {
          start(Array.from(e.currentTarget.files ?? []))
          e.currentTarget.value = ''
        }}
      />
      <input
        type="file"
        hidden
        ref={replies}
        multiple
        accept=".xlsx,.csv,.zip"
        aria-label={t('Reply files', '回表文件')}
        onChange={(e) => {
          update(Array.from(e.currentTarget.files ?? []))
          e.currentTarget.value = ''
        }}
      />
      <header class={'top' + (state ? ' active' : '')}>
        <div class="wrap topInner">
          <button class="brandBtn" onClick={home} aria-label={t('SheetPigeon home', '收表鸽首页')}>
            <Brand />
          </button>
          {state && (
            <div class="docTitle">
              {example && <span class="tag honey">{t('Sample', '样例')}</span>}
              <span title={state.master}>{state.master}</span>
            </div>
          )}
          <nav>
            {!state && offlineApp && (
              <a class="offlineLink" href={offlineApp} download="sheetpigeon.html">
                <I icon={Download} s={16} />
                {t('Offline app', '离线版')}
              </a>
            )}
            {state?.plan && view !== 'setup' && (
              <button
                class="saveBtn"
                onClick={() => save('project')}
                title={t('Save private project', '保存私有项目')}
              >
                <I icon={Save} s={17} />
                <span>{t('Save project', '保存项目')}</span>
              </button>
            )}
            <button class="helpBtn" title={t('How it works', '使用帮助')} onClick={() => show('help')}>
              <I icon={HelpCircle} s={17} />
              <span>{t('How it works', '使用帮助')}</span>
            </button>
            <button onClick={toggle} title={t('Switch language', '切换语言')}>
              <I icon={Languages} s={17} />
              {t('中文', 'EN')}
            </button>
            {!state && (
              <a class="git" href={repo} target="_blank" rel="noreferrer">
                GitHub
                <I icon={ArrowUpRight} s={16} />
              </a>
            )}
            {state && (
              <button class="secondary new" onClick={home} aria-label={t('Start over', '重新开始')}>
                <I icon={FolderOpen} s={16} />
                <span>{t('Start over', '重新开始')}</span>
              </button>
            )}
          </nav>
        </div>
      </header>
      {!state ? (
        <Home
          open={() => master.current?.click()}
          demo={demo}
          sample={() => request({ kind: 'exampleFiles', lang })}
        />
      ) : (
        <main class="wrap workspace">
          <div class="trail">
            <nav aria-label={t('Workflow', '收表流程')}>
              {steps.map(([v, name], i) => (
                <>
                  {i > 0 && <I icon={ChevronRight} s={14} />}
                  <button
                    aria-current={view === v ? 'step' : undefined}
                    disabled={
                      (view === 'setup' && v !== 'setup') ||
                      (v === 'review' && !state.report?.files.length)
                    }
                    onClick={() => {
                      if (v !== view) {
                        if (v === 'review') review()
                        else move(v)
                      }
                    }}
                  >
                    <span>{i + 1}</span>
                    {name}
                  </button>
                </>
              ))}
            </nav>
            <span class="local">
              <I icon={CloudOff} s={15} />
              {t('On this device', '本机处理')}
            </span>
          </div>
          {view === 'setup' && (
            <Setup
              key={setupRevision}
              state={state}
              previous={lastCommitted.current}
              cancel={() => {
                if (lastCommitted.current) {
                  setState(lastCommitted.current)
                  move('collect')
                }
              }}
              update={(sheet, header, end) =>
                request({ kind: 'inspect', sheet, header, end }, () => bump(setupRevision + 1))
              }
              reuse={(file) =>
                request(
                  {
                    kind: 'suggest',
                    file,
                    sheet: state.sheet,
                    header: state.catalog!.header,
                    end: state.catalog!.end,
                  },
                  () => bump(setupRevision + 1),
                )
              }
              commit={(plan) =>
                request({ kind: 'configure', plan }, () => {
                  past.current = []
                  future.current = []
                  setDirty(true)
                  move('collect')
                })
              }
            />
          )}
          {view === 'collect' && (
            <Collect
              state={state}
              save={save}
              add={() => replies.current?.click()}
              remove={(i) => update([], i)}
              review={review}
              back={() => move('setup')}
            />
          )}
          {view === 'review' && (
            <Review
              state={state}
              decisions={decisions}
              canUndo={past.current.length > 0}
              canRedo={future.current.length > 0}
              choose={choose}
              undo={() => history()}
              redo={() => history(true)}
              save={save}
              back={() => move('collect')}
              section={tab}
              switchTo={setTab}
              exportReady={() => show('export')}
            />
          )}
        </main>
      )}
      {modal === 'help' && <Help close={() => show(null)} />}
      {modal === 'export' && state?.report && (
        <Confirmation
          report={state.report}
          decisions={decisions}
          close={() => show(null)}
          download={(k, ack) => save(k, undefined, ack)}
          jump={(s) => {
            show(null)
            setTab(s)
          }}
        />
      )}
      {modal === 'close' && (
        <Modal title={t('Close this collection?', '关闭当前收表项目？')} close={() => show(null)}>
          <p>
            {t(
              'Work is kept only in this tab. Save a private project to keep the original, replies and decisions. Anyone with this file can read them.',
              '数据只保存在当前标签页。保存项目可以保留原表、回表和核对结果。拿到项目文件的人能读取这些内容，请不要外发。',
            )}
          </p>
          {view === 'setup' && (
            <p>
              {t(
                'Saving keeps your last confirmed setup. Apply any changes before saving.',
                '保存的是上次确认的设置，如需修改，请先进入收表页再保存。',
              )}
            </p>
          )}
          <div class="dialogActions">
            <button class="secondary" onClick={exit}>
              {t('Discard & close', '放弃并关闭')}
            </button>
            <button class="primary" onClick={() => save('project')}>
              <I icon={FileLock2} />
              {t('Save project', '保存项目')}
            </button>
          </div>
        </Modal>
      )}
      {failure && (
        <Modal title={t('Please check the file', '需要检查')} close={() => setFailure('')}>
          <div class="errorText">
            <I icon={TriangleAlert} />
            {failure}
          </div>
          <div class="dialogActions">
            <button class="primary" onClick={() => setFailure('')}>
              {t('Got it', '知道了')}
            </button>
          </div>
        </Modal>
      )}
      {busy && (
        <Modal title={busy}>
          <progress aria-label={busy} />
          <p>{t('Processing locally', '正在本机处理')}</p>
        </Modal>
      )}
      {toast && (
        <div class="toast" role="status">
          <I icon={Check} s={17} />
          {toast}
        </div>
      )}
      {drop && (
        <div class="dropOverlay">
          <I icon={FolderOpen} s={42} />
          {!state
            ? t('Drop a master or project', '放入总表或项目文件')
            : view === 'setup'
              ? t('Finish setup to add replies', '完成设置后即可导入回表')
              : t('Drop your replies', '松开以添加回表')}
        </div>
      )}
    </Language.Provider>
  )
}
render(<App />, document.getElementById('app')!)
