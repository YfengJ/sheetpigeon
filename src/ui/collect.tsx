import { useState } from 'preact/hooks'
import {
  ArrowLeft,
  ArrowRight,
  Download,
  FolderOpen,
  FileSpreadsheet,
  FileLock2,
  Undo2,
  Check,
  TriangleAlert,
  X,
  FileArchive,
  Inbox,
} from 'lucide'
import { IconButton, I, Note, useT, useLang } from './common.tsx'
import type { Snapshot, ExportKind } from '../core/session.ts'
import { reasons } from '../core/replies.ts'
export type Save = (kind: ExportKind, group?: string) => void
type Props = {
  state: Snapshot
  add: () => void
  remove: (index: number) => void
  save: Save
  review: () => void
  back: () => void
}
export function Collect({ state, add, remove, save, review, back }: Props) {
  const t = useT(),
    lang = useLang()
  const r = state.report!,
    p = state.plan!
  const [at, set] = useState(0)
  const active = r.groups[at] ?? r.groups[0]
  const has = r.files.length > 0
  const label = active.group || p.sheet
  const [confirm, ask] = useState(-1)
  const firstProblem = new Map<string, (typeof r.issues)[number]>()
  for (const issue of r.issues)
    if (!firstProblem.has(issue.source.file) || firstProblem.get(issue.source.file)!.info)
      firstProblem.set(issue.source.file, issue)
  return (
    <section class="view">
      <div class="viewTitle">
        <div>
          <h1>{t('Forms & replies', '分发和回收')}</h1>
          <p>
            {p.sheet} · {t('Match by ', '匹配编号为 ')}
            {p.keys.join(' + ')} ·{' '}
            {p.mode === 'tagged' ? t('Tagged forms', '带回表标识') : t('Existing copies', '普通副本')}
          </p>
        </div>
        <div class="actions">
          <button
            class="quiet recipe"
            onClick={() => save('recipe')}
            title={t(
              'Reuse the column settings on a new workbook. No row data.',
              '导出列名和用途，可用于下次收表。不包含行数据。',
            )}
          >
            <I icon={Download} s={15} />
            {t('Plan JSON', '导出配置')}
          </button>
          <button class="secondary" onClick={() => save('project')}>
            <I icon={FileLock2} s={17} />
            {t('Save private project', '保存私有项目')}
          </button>
        </div>
      </div>
      <div class={'twoPanels ' + p.mode}>
        <section class="panel outbox">
          <div class="panelTitle">
            <h2>
              <I icon={FileArchive} s={21} />
              {t('Outgoing forms', '分发表')}
            </h2>
            <span class="tag">
              {r.groups.length}
              {t(r.groups.length === 1 ? ' group' : ' groups', ' 组')}
            </span>
          </div>
          <p class="muted">
            {p.mode === 'tagged'
              ? t(
                  'Unzip and send each group just its own workbook. Ask them to fill the yellow cells and keep the IDs.',
                  '解压后给每组单独发送对应的 Excel。请对方填写黄色列，并保留编号和回表标识。',
                )
              : t(
                  'Already sent files? You can go straight to adding replies. These forms are optional.',
                  '已有回表可以直接导入，无需重新分发。',
                )}
          </p>
          <div class="switcher">
            <label>
              {t('Preview group', '预览分组')}
              <select
                aria-label={t('Preview group', '预览分组')}
                value={String(at)}
                onChange={(e) => set(+e.currentTarget.value)}
              >
                {r.groups.map((g, i) => (
                  <option value={String(i)}>
                    {g.group || p.sheet} ({g.rows})
                  </option>
                ))}
              </select>
            </label>
            <IconButton
              icon={Download}
              label={t('Download this group', '下载当前分组')}
              click={() => save('single', active.group)}
            />
          </div>
          <div
            class="sheetPreview scroll"
            tabIndex={0}
            role="region"
            aria-label={t('Form preview', '分发表预览')}
          >
            <table>
              <thead>
                <tr>
                  {state.columns!.map((col) => (
                    <th title={col} class={p.edit.some((e) => e.name === col) ? 'inputCol' : ''}>
                      {col}
                    </th>
                  ))}
                  {p.mode === 'tagged' && <th>SheetPigeon ID</th>}
                </tr>
              </thead>
              <tbody>
                {state.previews![at]?.map((row) => (
                  <tr>
                    {row.map((v, i) => (
                      <td
                        title={v}
                        class={p.edit.some((e) => e.name === state.columns![i]) ? 'inputCol' : ''}
                      >
                        {v}
                      </td>
                    ))}
                    {p.mode === 'tagged' && <td class="code">P-••••••</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p class="legend">
            <span class="yellowSwatch" />
            {t('Editable', '填报列')} · {label} · {active.rows}
            {t(active.rows === 1 ? ' row' : ' rows', ' 行')}
            {active.rows > 5 ? t(' (first 5 shown)', '（预览前 5 行）') : ''}
          </p>
          <div class="outBottom">
            <button class="primary block" onClick={() => save('forms')}>
              <I icon={Download} />
              {t('Download all forms', '下载全部分发表')} · ZIP
            </button>
            <Note>
              {t(
                'Keep your original and .pigeon file private. The ZIP contains forms for every group.',
                '总表和 .pigeon 项目仅自己保留。ZIP 包含所有组的文件，请拆开分发。',
              )}
            </Note>
          </div>
        </section>
        <section class="panel inbox">
          <div class="panelTitle">
            <h2>
              <I icon={Inbox} s={21} />
              {t('Returned files', '收到的回表')}
            </h2>
            <span class="tag">
              {r.files.length}
              {t(r.files.length === 1 ? ' file' : ' files', ' 份')}
            </span>
          </div>
          <button class={'dropzone' + (has ? ' compact' : '')} onClick={add}>
            <I icon={FolderOpen} s={has ? 24 : 34} />
            <span>
              <b>{t('Add or drop replies', '选择或拖入回表')}</b>
              <small>.xlsx, CSV, ZIP · {t('up to 200 files', '最多 200 个文件')}</small>
            </span>
          </button>
          {has ? (
            <div
              class="inList"
              tabIndex={0}
              role="region"
              aria-label={t('Reply file list', '回表文件列表')}
            >
              {r.files.map((f, i) => {
                const bad = f.issues || f.state === 'skip' ? firstProblem.get(f.name) : undefined
                return (
                  <div class="inItem">
                    <span class={'fileBadge ' + (bad ? 'warn' : '')}>
                      <I icon={bad ? TriangleAlert : FileSpreadsheet} s={19} />
                    </span>
                    <div class="fileLabel">
                      <b title={f.name}>{f.name}</b>
                      {confirm === i ? (
                        <span class="removeChoice">
                          <button
                            onClick={() => {
                              ask(-1)
                              remove(i)
                            }}
                          >
                            {t('Remove reply', '移除此回表')}
                          </button>
                          <button onClick={() => ask(-1)}>{t('Cancel', '取消')}</button>
                        </span>
                      ) : (
                        <>
                          <small>
                            {f.matched}
                            {t(' matched · ', ' 行匹配 · ')}
                            {f.proposed}
                            {t(f.proposed === 1 ? ' edit' : ' edits', ' 处改动')}
                            {f.issues
                              ? ' · ' +
                                f.issues +
                                t(f.issues === 1 ? ' warning' : ' warnings', ' 项异常')
                              : ''}
                          </small>
                          {bad && (
                            <small class="amber">{(bad.message ?? reasons[bad.reason])[lang]}</small>
                          )}
                        </>
                      )}
                    </div>
                    <IconButton
                      icon={X}
                      label={t('Remove ', '移除 ') + f.name}
                      click={() => ask(i === confirm ? -1 : i)}
                    />
                  </div>
                )
              })}
            </div>
          ) : (
            <p class="inHint">
              {t(
                'The file names can change. Rows and columns can move. Existing values are never erased by blank replies.',
                '文件可以改名，行列可以重排。回表中的空白不会擦除总表原有的内容。',
              )}
            </p>
          )}
          <div class="inBottom">
            <div class="progressRow">
              <span>{t('Matched records', '已匹配记录')}</span>
              <b>
                {r.received} / {state.catalog!.count}
              </b>
            </div>
            <progress
              aria-label={t('Matched records', '已匹配记录')}
              max={state.catalog!.count}
              value={r.received}
            />
            <small>
              {r.conflicts}
              {t(r.conflicts === 1 ? ' conflict' : ' conflicts', ' 处冲突')} · {r.warnings}
              {t(r.warnings === 1 ? ' warning' : ' warnings', ' 项异常')} · {r.pending.length}
              {t(' outstanding', ' 条待收')}
            </small>
          </div>
        </section>
      </div>
      <div class="stickyControls">
        <button class="quiet" onClick={back}>
          <I icon={ArrowLeft} s={16} />
          {t('Edit setup', '修改设置')}
        </button>
        <span class="push" />
        {has && r.pending.length > 0 && (
          <button class="quiet secondaryAction" onClick={() => save('chase')}>
            <I icon={Undo2} s={16} />
            {t('Outstanding forms', '下载补收表')}
          </button>
        )}
        <button class="primary" disabled={!has} onClick={review}>
          {t('Review changes', '核对改动')}
          <I icon={ArrowRight} />
        </button>
      </div>
      {has && (
        <section class="panel roll">
          <div class="panelTitle">
            <h2>{t('Collection by group', '各组回收进度')}</h2>
          </div>
          <div class="scroll" tabIndex={0} role="region" aria-label={t('Group progress', '各组进度')}>
            <table>
              <thead>
                <tr>
                  <th>{t('Group', '分组')}</th>
                  <th>{t('Matched rows', '已匹配')}</th>
                  <th>{t('Outstanding', '待收')}</th>
                  <th>{t('Form', '分发表')}</th>
                </tr>
              </thead>
              <tbody>
                {r.groups.map((g) => (
                  <tr>
                    <td>
                      <b>{g.group || p.sheet}</b>
                    </td>
                    <td>
                      {g.received} / {g.rows}
                    </td>
                    <td>
                      {g.pending ? <span class="amber">{g.pending}</span> : <I icon={Check} s={16} />}
                    </td>
                    <td>
                      <button class="quiet" onClick={() => save('single', g.group)}>
                        <I icon={Download} s={16} />
                        Excel
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </section>
  )
}
