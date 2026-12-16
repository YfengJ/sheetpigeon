import { storageType, type Source } from '../core/common.ts'
import { useState, useMemo } from 'preact/hooks'
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Check,
  Undo2,
  Redo2,
  Search,
  FileCheck2,
  AlertTriangle,
  FileClock,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  GitMerge,
} from 'lucide'
import { I, Note, IconButton, Modal, Pager, useT, useLang } from './common.tsx'
import type { Snapshot } from '../core/session.ts'
import { reasons, type Change, type Report } from '../core/replies.ts'
import { selected, totals, type Decisions } from '../core/output.ts'
import type { Save } from './collect.tsx'
export type Section = 'conflicts' | 'changes' | 'issues' | 'pending'
type Props = {
  state: Snapshot
  decisions: Decisions
  choose: (id: string, n: number) => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
  back: () => void
  save: Save
  section: Section
  switchTo: (s: Section) => void
  exportReady: () => void
}
const source = (s: Source) => s.file + '  ·  ' + s.sheet + '!' + s.cell
const size = 24
function DecisionCard({
  change: c,
  decisions,
  choose,
}: {
  change: Change
  decisions: Decisions
  choose: (id: string, n: number) => void
}) {
  const t = useT()
  const i = selected(c, decisions)
  const conflict = c.variants.length > 1
  const lang = useLang()
  const mixed =
    new Set([c.old, ...c.variants.map((p) => p.v)].filter((v) => v !== null).map((v) => typeof v)).size >
    1
  return (
    <article class={'decisionCard panel ' + (i < 0 ? 'waiting' : '')}>
      <div class="cardHeader">
        <div>
          <div class="subtle">
            <b>{c.group}</b>
            {c.group && ' / '}
            <span class="code">{c.key}</span> · <span>{c.ref}</span>
          </div>
          <h2>
            {c.field}
            {c.context && <small>{c.context}</small>}
          </h2>
        </div>
        <span class={'tag ' + (i < 0 ? 'alert' : '')}>
          {i < 0 ? (
            <>
              <I icon={GitMerge} s={15} />
              {t('Choose a value', '请选择')}
            </>
          ) : (
            <>
              <I icon={Check} s={14} />
              {i === 0
                ? t('Kept original', '保留原值')
                : conflict
                  ? t('Resolved', '已处理')
                  : t('Accepted', '已采用')}
            </>
          )}
        </span>
      </div>
      <div class="options" role="group" aria-label={c.key + ' ' + c.field}>
        {[{ label: c.before, v: c.old, sources: [] as Source[] }, ...c.variants].map((option, n) => (
          <div class={'proposal' + (i === n ? ' picked' : '')}>
            <button aria-pressed={i === n} onClick={() => choose(c.id, n)}>
              <span class="valueTitle">
                {!n ? t('Keep master', '保留总表') : t('Use reply ', '采用回表 ') + n}
                <span class="radioIcon">{i === n && <I icon={Check} s={13} />}</span>
              </span>
              <strong>
                {option.label || <span class="muted">{t('(empty)', '（空白）')}</span>}
                {mixed && option.v !== null && (
                  <small class="kindBadge">{storageType(option.v, lang)}</small>
                )}
              </strong>
              <span class="where">
                {!n ? t('Original cell ', '原始位置 ') + c.ref : source(option.sources[0])}
              </span>
            </button>
            {option.sources.length > 1 && (
              <details class="extra">
                <summary>
                  {t('Other sources', '其他来源')} ({option.sources.length - 1})
                </summary>
                {option.sources.slice(1).map((s) => (
                  <small>{source(s)}</small>
                ))}
              </details>
            )}
          </div>
        ))}
      </div>
    </article>
  )
}
export function Review({
  state,
  decisions,
  choose,
  undo,
  redo,
  canUndo,
  canRedo,
  back,
  save,
  section,
  switchTo,
  exportReady,
}: Props) {
  const t = useT(),
    lang = useLang()
  const report = state.report!
  const summary = useMemo(() => totals(report, decisions), [report, decisions])
  const [page, setPage] = useState(0)
  const [query, setQuery] = useState('')
  const [inspect, setInspect] = useState<Change>()
  const [group, setGroup] = useState('')
  const [onlyWarnings, setOnlyWarnings] = useState(false)
  const tabs = [
    { id: 'conflicts', name: t('Conflicts', '冲突'), value: report.conflicts, icon: GitMerge },
    { id: 'changes', name: t('Changes', '改动'), value: report.changes.length, icon: ClipboardList },
    { id: 'issues', name: t('Skipped', '跳过'), value: report.issues.length, icon: AlertTriangle },
    { id: 'pending', name: t('Outstanding', '待收'), value: report.pending.length, icon: FileClock },
  ] as const
  const normalized = query.trim().toLocaleLowerCase()
  const subset = useMemo(() => {
    const matches = (...terms: string[]) =>
      !normalized || terms.some((text) => text.toLocaleLowerCase().includes(normalized))
    const filtered =
      section === 'changes' || section === 'conflicts'
        ? report.changes.filter(
            (c) =>
              (section !== 'conflicts' || c.variants.length > 1) &&
              (!group || c.group === group) &&
              (matches(c.key, c.context, c.group, c.field, c.ref, c.before) ||
                c.variants.some(
                  (v) => matches(v.label) || v.sources.some((s) => matches(s.file, s.cell)),
                )),
          )
        : []
    const items =
      section === 'issues'
        ? report.issues.filter(
            (issue) =>
              (!onlyWarnings || !issue.info) &&
              matches(
                issue.source.file,
                issue.key,
                issue.field,
                issue.source.cell,
                issue.seen,
                (issue.message ?? reasons[issue.reason])[lang],
              ),
          )
        : []
    const missing =
      section === 'pending'
        ? report.pending.filter(
            (p) => (!group || p.group === group) && matches(p.group, p.label, p.context, ...p.fields),
          )
        : []
    return { filtered, items, missing, total: filtered.length + items.length + missing.length }
  }, [report, section, group, normalized, lang, onlyWarnings])
  const resetFilters = () => {
    setPage(0)
    setGroup('')
    setQuery('')
    setOnlyWarnings(false)
  }
  function showTab(tab: Section) {
    resetFilters()
    switchTo(tab)
  }
  function movePage(n: number) {
    setPage(n)
    document.querySelector('.tabs')?.scrollIntoView({ block: 'start' })
  }
  const { total } = subset
  const actualPage = Math.min(page, Math.max(0, Math.ceil(total / size) - 1))
  const offset = actualPage * size
  const emptyMessage = {
    changes: t(
      'No proposed updates. Check any skipped rows or missing fields.',
      '没有可写入的改动，请检查跳过记录和缺少的字段。',
    ),
    conflicts: t(
      'No competing edits. The changes are ready to review.',
      '没有互相冲突的改动，可以核对其余内容。',
    ),
    pending: t('Every record and required field received a reply.', '所有记录和必填项都已收到。'),
    issues: t('No skipped items here.', '没有符合条件的跳过记录。'),
  }[section]
  const single = section === 'conflicts' && report.conflicts === 1 && !query && !group
  return (
    <section class={'view review' + (single ? ' oneConflict' : '')}>
      <div class="viewTitle">
        <div>
          <h1>{t('Review replies', '核对回表')}</h1>
          <p>
            {report.files.length}
            {t(report.files.length === 1 ? ' file' : ' files', ' 份文件')} · {report.received} /{' '}
            {state.catalog!.count}
            {t(' records matched', ' 条记录匹配')} · {summary.written}
            {t(summary.written === 1 ? ' edit selected' : ' edits selected', ' 处待写入')}
          </p>
        </div>
        <div class="actions">
          <div class="history">
            <IconButton
              icon={Undo2}
              disabled={!canUndo}
              label={t('Undo decision', '撤销选择')}
              click={undo}
            />
            <IconButton
              icon={Redo2}
              disabled={!canRedo}
              label={t('Redo decision', '重做选择')}
              click={redo}
            />
          </div>
          <button class="secondary" onClick={() => save('audit')}>
            <I icon={Download} s={16} />
            {t('Audit log', '核对记录')}
          </button>
        </div>
      </div>
      <div class="tabs" role="group" aria-label={t('Review lists', '核对分类')}>
        {tabs.map((tab) => (
          <button aria-pressed={tab.id === section} onClick={() => showTab(tab.id)}>
            <I icon={tab.icon} s={17} />
            {tab.name}
            <span
              class={
                'badge' +
                ((tab.id === 'conflicts' && summary.unresolved) ||
                (tab.id === 'issues' && report.warnings)
                  ? ' hot'
                  : '')
              }
            >
              {tab.value}
            </span>
          </button>
        ))}
      </div>
      <div class="filters">
        <div class="search">
          <I icon={Search} s={16} />
          <input
            type="search"
            aria-label={t('Search this list', '搜索列表')}
            placeholder={t('ID, file, field or value', '搜索编号、文件、列名或值')}
            value={query}
            onInput={(e) => {
              setQuery(e.currentTarget.value)
              setPage(0)
            }}
          />
        </div>
        {section !== 'issues' && report.groups.length > 1 && (
          <select
            value={group}
            aria-label={t('Filter by group', '筛选分组')}
            onChange={(e) => {
              setGroup(e.currentTarget.value)
              setPage(0)
            }}
          >
            <option value="">{t('All groups', '全部分组')}</option>
            {report.groups.map((g) => (
              <option value={g.group}>{g.group}</option>
            ))}
          </select>
        )}
        {section === 'issues' && (
          <label>
            <input
              type="checkbox"
              checked={onlyWarnings}
              onChange={(e) => {
                setOnlyWarnings(e.currentTarget.checked)
                setPage(0)
              }}
            />
            {t('Warnings only', '只看异常')}
          </label>
        )}
        <span class="push" />
        {section === 'pending' && report.pending.length > 0 && (
          <button class="secondary" onClick={() => save('chase')}>
            <I icon={Download} s={16} />
            {t('Outstanding forms', '下载补收表')}
          </button>
        )}
        {section === 'conflicts' && report.conflicts > 0 && (
          <span class="subtle">
            {report.conflicts - summary.unresolved} / {report.conflicts}
            {t(' decided', ' 已处理')}
          </span>
        )}
        {section === 'issues' && (
          <span class="amber">
            {report.warnings}
            {t(report.warnings === 1 ? ' warning' : ' warnings', ' 项异常')}
          </span>
        )}
      </div>
      {section === 'pending' && report.pending.length > 0 && (
        <Note>
          {t(
            'These IDs have no matched reply or still need a required field. The follow-up ZIP includes these records only, using the original values.',
            '以下编号未收到匹配的回表或仍缺必填值。补收包仅包含这些行，按总表原值重新生成。',
          )}
        </Note>
      )}
      {total === 0 ? (
        <div class="empty panel">
          <I icon={query || group ? Search : FileCheck2} s={30} />
          {query || group
            ? t('No matches. Try another search.', '没有匹配的结果，请调整筛选条件。')
            : emptyMessage}
          {section === 'conflicts' && report.conflicts === 0 && (
            <button class="secondary" onClick={() => showTab('changes')}>
              {t('See all changes', '查看所有改动')}
              <I icon={ArrowRight} s={16} />
            </button>
          )}
        </div>
      ) : section === 'conflicts' ? (
        <div class="decisionList">
          <p class="muted">
            {t(
              'Each row below has different answers for the same cell. Choose the value to write, or keep the master.',
              '同一单元格收到了不同的答案。选择要写入的值，也可以保留总表原值。',
            )}
          </p>
          {subset.filtered.slice(offset, offset + size).map((c) => (
            <DecisionCard change={c} decisions={decisions} choose={choose} key={c.id} />
          ))}
        </div>
      ) : (
        <div
          class={'panel scroll resultTable ' + section}
          role="region"
          aria-label={t('Results', '核对结果')}
          tabIndex={0}
        >
          {section === 'changes' && (
            <table>
              <thead>
                <tr>
                  <th>{t('Record', '记录')}</th>
                  <th>{t('Column', '列名')}</th>
                  <th>{t('Before', '原值')}</th>
                  <th>{t('After', '处理后')}</th>
                  <th>{t('Source', '来源')}</th>
                  <th>{t('Action', '操作')}</th>
                </tr>
              </thead>
              <tbody>
                {subset.filtered.slice(offset, offset + size).map((c) => {
                  const v = selected(c, decisions),
                    picked = c.variants[v - 1]
                  return (
                    <tr key={c.id}>
                      <td data-label={t('Record', '记录')}>
                        <b>{c.key}</b>
                        <small>{[c.group, c.context].filter(Boolean).join(' / ')}</small>
                      </td>
                      <td data-label={t('Column', '列名')}>
                        {c.field}
                        <small class="code">{c.ref}</small>
                      </td>
                      <td data-label={t('Before', '原值')}>{c.before || '—'}</td>
                      <td data-label={t('After', '处理后')}>
                        {v < 0 ? (
                          <span class="tag alert">{t('Pending', '待决定')}</span>
                        ) : v === 0 ? (
                          <span class="subtle">{t('Unchanged', '未改动')}</span>
                        ) : (
                          <b class="green">{picked.label}</b>
                        )}
                      </td>
                      <td data-label={t('Source', '来源')}>
                        {picked
                          ? source(picked.sources[0]) +
                            (picked.sources.length > 1 ? ' +' + (picked.sources.length - 1) : '')
                          : c.variants.length + t(' choices', ' 个选项')}
                      </td>
                      <td>
                        <button class="quiet" onClick={() => setInspect(c)}>
                          {t('Review', '核对')}
                          <I icon={ChevronRight} s={15} />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          {section === 'issues' && (
            <table>
              <thead>
                <tr>
                  <th>{t('Status', '状态')}</th>
                  <th>{t('Why it was skipped', '跳过原因')}</th>
                  <th>{t('Source', '来源')}</th>
                  <th>{t('Record', '记录')}</th>
                  <th>{t('Field', '列名')}</th>
                  <th>{t('Submitted', '填报值')}</th>
                </tr>
              </thead>
              <tbody>
                {subset.items.slice(offset, offset + size).map((i) => (
                  <tr>
                    <td>
                      <span class={'tag ' + (i.info ? 'plain' : 'alert')}>
                        {i.info ? t('Note', '说明') : t('Review', '异常')}
                      </span>
                    </td>
                    <td>{(i.message ?? reasons[i.reason])[lang]}</td>
                    <td data-label={t('Source', '来源')}>
                      {i.source.file}
                      <small>{[i.source.sheet, i.source.cell].filter(Boolean).join('!')}</small>
                    </td>
                    <td data-label={t('Record', '记录')}>{i.key || '—'}</td>
                    <td data-label={t('Field', '列名')}>{i.field || '—'}</td>
                    <td data-label={t('Submitted', '填报值')}>{i.seen || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {section === 'pending' && (
            <table>
              <thead>
                <tr>
                  <th>{t('Group', '分组')}</th>
                  <th>{t('Record ID', '编号')}</th>
                  <th>{t('Context', '参照信息')}</th>
                  <th>{t('Row', '总表行号')}</th>
                  <th>{t('Needed', '待收内容')}</th>
                </tr>
              </thead>
              <tbody>
                {subset.missing.slice(offset, offset + size).map((m) => (
                  <tr>
                    <td data-label={t('Group', '分组')}>{m.group || '—'}</td>
                    <td data-label={t('Record ID', '编号')}>
                      <b>{m.label}</b>
                    </td>
                    <td data-label={t('Context', '参照信息')}>{m.context || '—'}</td>
                    <td data-label={t('Row', '总表行号')}>{m.row}</td>
                    <td data-label={t('Needed', '待收内容')}>
                      {m.fields.join(', ') || t('No reply', '整行未回')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      <Pager page={actualPage} total={total} size={size} set={movePage} />
      <div class="stickyControls">
        <button class="quiet" onClick={back}>
          <I icon={ArrowLeft} s={16} />
          {t('Back to files', '返回收表')}
        </button>
        <span class="push" />
        {summary.unresolved > 0 ? (
          <button
            class="primary"
            onClick={() => {
              showTab('conflicts')
              const list = report.changes.filter((c) => c.variants.length > 1)
              const pos = list.findIndex((c) => selected(c, decisions) < 0)
              setPage(Math.floor(pos / size))
              requestAnimationFrame(() =>
                requestAnimationFrame(() =>
                  document.querySelector('.waiting')?.scrollIntoView({ block: 'center' }),
                ),
              )
            }}
          >
            {summary.unresolved}
            {t(' to resolve', ' 处待处理')}
            <I icon={ArrowRight} s={16} />
          </button>
        ) : (
          <button
            class="primary"
            onClick={() => {
              resetFilters()
              exportReady()
            }}
            disabled={!report.received}
          >
            <I icon={Download} s={17} />
            {t('Export results', '导出结果')}
          </button>
        )}
      </div>
      {inspect && (
        <Modal title={t('Choose a value', '选择写入的值')} close={() => setInspect(undefined)} wide>
          <DecisionCard change={inspect} decisions={decisions} choose={choose} />
          <div class="dialogActions">
            <button class="primary" onClick={() => setInspect(undefined)}>
              {t('Done', '完成')}
            </button>
          </div>
        </Modal>
      )}
    </section>
  )
}
export function Confirmation({
  report,
  decisions,
  close,
  download,
  jump,
}: {
  report: Report
  decisions: Decisions
  close: () => void
  download: (kind: 'bundle' | 'merged', ack: boolean) => void
  jump: (tab: Section) => void
}) {
  const t = useT()
  const [ack, accept] = useState(false)
  const { written, kept } = totals(report, decisions)
  return (
    <Modal title={t('Export a reviewed copy', '导出核对后的副本')} close={close}>
      <div class="resultStats">
        <div>
          <b>{written}</b>
          {t('Edits', '写入改动')}
        </div>
        <div>
          <b>{kept}</b>
          {t('Kept original', '保留原值')}
        </div>
        <button onClick={() => jump('pending')}>
          <b>{report.pending.length}</b>
          {t('Outstanding', '待收记录')}
        </button>
      </div>
      <p>
        {t(
          'The master is unchanged. Open the new copy in a spreadsheet app to recalculate formulas. The audit workbook includes the submitted values and file names. Keep it private.',
          '原始总表保持不变。请用表格软件打开新副本以刷新公式。核对记录包含回表值和文件名，请自己保管。',
        )}
      </p>
      {report.pending.length > 0 && (
        <Note>
          {t(
            'Some replies are still missing. Changes received so far can be exported now.',
            '仍有未收齐的记录，可以先导出当前结果。',
          )}
        </Note>
      )}
      {report.warnings > 0 && (
        <div class="warnings">
          <button class="quiet" onClick={() => jump('issues')}>
            <I icon={AlertTriangle} />
            {t('Check skipped items', '核查跳过记录')} ({report.warnings})
            <I icon={ChevronRight} s={16} />
          </button>
          <label>
            <input type="checkbox" checked={ack} onChange={(e) => accept(e.currentTarget.checked)} />
            {t(
              'I reviewed the warnings and want to export without those items.',
              '我已核查异常，同意跳过这些内容。',
            )}
          </label>
        </div>
      )}
      <div class="columnActions">
        <button
          class="primary block"
          onClick={() => download('bundle', ack)}
          disabled={!!report.warnings && !ack}
        >
          <I icon={Download} s={17} />
          {t('Merged file + audit log (.zip)', '总表和核对记录（ZIP）')}
        </button>
        <button
          class="secondary block"
          onClick={() => download('merged', ack)}
          disabled={!!report.warnings && !ack}
        >
          <I icon={FileSpreadsheet} s={17} />
          {t('Merged workbook only (.xlsx)', '仅下载合并总表（XLSX）')}
        </button>
      </div>
    </Modal>
  )
}
