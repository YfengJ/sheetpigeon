import { useState, useRef } from 'preact/hooks'
import {
  ArrowRight,
  KeyRound,
  FileLock2,
  PenLine,
  Eye,
  SlidersHorizontal,
  Layers3,
  ChevronDown,
  FileInput,
} from 'lucide'
import type { Plan, Rule, Field } from '../core/common.ts'
import type { Snapshot } from '../core/session.ts'
import { I, Note, useT, useLang } from './common.tsx'
type SetupProps = {
  state: Snapshot
  previous?: Snapshot
  reuse: (file: File) => void
  cancel: () => void
  update: (sheet: string, header?: number, end?: number) => void
  commit: (plan: Plan) => void
}
type Role = 'key' | 'show' | 'edit' | 'omit'
export function Setup({ state, previous, reuse, cancel, update, commit }: SetupProps) {
  const t = useT(),
    lang = useLang()
  const { catalog: c } = state
  const input = useRef<HTMLInputElement>(null)
  const initial =
    state.suggestion ??
    state.plan ??
    (previous?.plan?.sheet === state.sheet && previous.plan.header === c?.header
      ? previous.plan
      : undefined)
  const [header, setHeader] = useState(c ? String(c.header) : '')
  const [end, setEnd] = useState(c ? String(c.end) : '')
  const [mode, setMode] = useState<Plan['mode']>(initial?.mode ?? 'tagged')
  const [group, setGroup] = useState(
    initial?.group
      ? (c?.headers.find((f) => !f.reason && f.name === initial.group)?.name ?? '')
      : initial
        ? ''
        : (c?.suggestedGroup ?? ''),
  )
  const [roles, setRoles] = useState(
    () =>
      new Map<string, Role>(
        c?.headers.map((f) => [
          f.name,
          initial
            ? initial.keys.includes(f.name)
              ? 'key'
              : initial.edit.some((e) => e.name === f.name)
                ? 'edit'
                : initial.show.includes(f.name)
                  ? 'show'
                  : 'omit'
            : f.name === c.suggestedKey
              ? 'key'
              : 'omit',
        ]),
      ),
  )
  const [fields, setFields] = useState(
    () => new Map<string, Field>(initial?.edit.map((f) => [f.name, f])),
  )
  const reasons = {
    hidden: t('Hidden', '已隐藏'),
    formula: t('Contains formulas', '含公式'),
    merged: t('Merged range', '合并区域'),
    duplicate: t('Duplicate heading', '列名重复'),
    reserved: t('Reserved', '保留列'),
    error: t('Contains errors', '含错误值'),
    precision: t('Check long numbers', '长数字需转文本'),
    '': '',
  }
  const rules: Record<Rule, string> = {
    same: t('Match original', '沿用原类型'),
    number: t('Number', '数字'),
    count: t('Whole number ≥ 0', '非负整数'),
    text: t('Text', '文本'),
    date: t('Date', '日期'),
  }
  const valid = c?.headers.filter((f) => !f.reason) ?? []
  const names = (r: Role) => {
    const selected = valid
      .filter((f) => roles.get(f.name) === r && (r === 'key' || f.name !== group))
      .map((f) => f.name)
    if (!initial) return selected
    const order =
      r === 'key' ? initial.keys : r === 'show' ? initial.show : initial.edit.map((f) => f.name)
    return [...order.filter((n) => selected.includes(n)), ...selected.filter((n) => !order.includes(n))]
  }
  const keys = names('key'),
    show = names('show'),
    edit = names('edit').map((name) => fields.get(name) ?? { name, rule: 'same' as const })
  const setField = (name: string, patch: Partial<Field>) =>
    setFields(new Map(fields).set(name, { name, rule: 'same', ...fields.get(name), ...patch }))
  const dirty = Number(header) !== c?.header || Number(end) !== c?.end
  const rescan = () =>
    update(state.sheet, header ? Number(header) : undefined, end ? Number(end) : undefined)
  const save = () => {
    if (c)
      commit({
        sheet: state.sheet,
        header: c.header,
        end: c.end,
        mode,
        group: group || undefined,
        keys,
        show,
        edit,
      })
  }
  const status = keys.length
    ? edit.length
      ? t('Continue to collection', '进入收表页')
      : t('Select an editable column', '请选择填报列')
    : t('Select an ID column', '请选择编号列')
  return (
    <section class="view">
      <div class="viewTitle">
        <div>
          <h1>{t('Choose what to collect', '设置收表范围')}</h1>
          <p>
            {t(
              'Choose an ID and at least one editable column. Everything else stays private unless you include it.',
              '选定编号和至少一列填报内容。未选择的列仅保留在总表中。',
            )}
          </p>
        </div>
        {previous ? (
          <button class="secondary" onClick={cancel}>
            {t('Cancel setup changes', '取消修改')}
          </button>
        ) : (
          <span class="tag plain">
            <I icon={SlidersHorizontal} s={16} />
            {c
              ? c.count.toLocaleString() +
                t(c.count === 1 ? ' visible row' : ' visible rows', ' 个可见行')
              : state.sheet}
          </span>
        )}
      </div>
      {previous?.report?.files.length ? (
        <Note warning>
          {t(
            'Changing columns or range rechecks the existing replies. Tagged forms from a different setup will be skipped.',
            '修改字段或范围后将重新核对已有回表。使用其他配置生成的带标识回表会被跳过。',
          )}
        </Note>
      ) : null}
      <div class="panel controls">
        <div class="lineOptions">
          <label>
            {t('Sheet', '工作表')}
            <select value={state.sheet} onChange={(e) => update(e.currentTarget.value)}>
              {state.tabs.map((s) => (
                <option value={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            {t('Header row', '表头行')}
            <input
              type="number"
              min={1}
              max={1048576}
              value={header}
              onInput={(e) => setHeader(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') rescan()
              }}
            />
          </label>
          <label>
            {t('Last row', '数据末行')}
            <input
              type="number"
              min={2}
              max={1048576}
              value={end}
              onInput={(e) => setEnd(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') rescan()
              }}
            />
          </label>
          {dirty && (
            <button class="primary" onClick={rescan}>
              {t('Apply range', '应用范围')}
            </button>
          )}
          {!dirty && (
            <label>
              {t('Split by', '按哪列分组')}
              <select value={group} onChange={(e) => setGroup(e.currentTarget.value)}>
                <option value="">{t('One form for all', '不拆分，生成一份表')}</option>
                {valid.map((f) => (
                  <option value={f.name}>{f.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        {state.problem && <Note warning>{state.problem[lang]}</Note>}
        {c && (
          <div class="modeOptions">
            <button
              class={mode === 'tagged' ? 'chosen' : ''}
              aria-pressed={mode === 'tagged'}
              onClick={() => setMode('tagged')}
            >
              <I icon={FileLock2} s={21} />
              <span>
                <b>{t('New forms', '分发新表')}</b>
                <small>
                  {t('Adds a row tag to detect mixed-up returns.', '增加回表标识，用于发现错行或混批。')}
                </small>
              </span>
            </button>
            <button
              class={mode === 'plain' ? 'chosen' : ''}
              aria-pressed={mode === 'plain'}
              onClick={() => {
                setMode('plain')
                if (!initial) setGroup('')
              }}
            >
              <I icon={Layers3} s={21} />
              <span>
                <b>{t('Existing copies', '普通副本')}</b>
                <small>
                  {t(
                    'For files you already sent. Match by ID with no tag.',
                    '适用于已经发出的表，按编号匹配，无需标识。',
                  )}
                </small>
              </span>
            </button>
          </div>
        )}
      </div>
      {c && (
        <>
          {mode === 'plain' && (
            <Note warning>
              {t(
                'Use the exact original you sent. Ordinary copies cannot verify the collection or the identity of a sender.',
                '请用当时发出的原始总表。普通副本无法核对回表批次和提交者身份。',
              )}
            </Note>
          )}
          {state.external && (
            <Note warning>
              {t(
                'The master links to another workbook. These links stay in the merged copy. Only use trusted masters.',
                '原表含外部链接，合并副本中会保留。请确认总表来源可信。',
              )}
            </Note>
          )}
          {(c.hiddenRows > 0 || c.hiddenCols > 0 || state.hiddenSheets > 0) && (
            <Note>
              {t('Excluded from outgoing forms', '以下隐藏内容不随分发表发出')} · {state.hiddenSheets}
              {t(' sheets', ' 张工作表')} · {c.hiddenRows}
              {t(' rows', ' 行')} · {c.hiddenCols}
              {t(' columns', ' 列')}
            </Note>
          )}
          {state.suggestion && (
            <Note>
              {t(
                'Column settings loaded for the current sheet and range. Check names and roles before you continue.',
                '已套用列名和填写要求，保留当前工作表与行范围。请核对编号、分组和填报列后再继续。',
              )}
            </Note>
          )}
          <div class="panel selection">
            <div class="panelTitle">
              <div>
                <h2>{t('Column access', '列的用途')}</h2>
                <p>
                  {t(
                    'Combine multiple ID columns if one is not unique. Changed reference values cause the row to be skipped.',
                    '可选多列组成唯一编号。参照值被修改时，会跳过整行并提示核查。',
                  )}
                </p>
              </div>
              <div class="columnTools">
                <input
                  hidden
                  ref={input}
                  type="file"
                  accept=".json"
                  aria-label={t('Saved plan', '已保存的配置')}
                  onChange={(e) => {
                    const file = e.currentTarget.files?.[0]
                    if (file) reuse(file)
                    e.currentTarget.value = ''
                  }}
                />
                <button
                  class="quiet"
                  disabled={dirty}
                  onClick={() => input.current?.click()}
                  title={t(
                    'Reuse roles on this sheet and row range',
                    '将配置中的列用途套用到当前工作表和行范围',
                  )}
                >
                  <I icon={FileInput} s={15} />
                  {t('Load plan', '载入配置')}
                </button>
                <button
                  class="quiet"
                  onClick={() => {
                    setRoles(new Map())
                    setGroup('')
                    setFields(new Map())
                  }}
                >
                  {t('Reset columns', '清空选择')}
                </button>
              </div>
            </div>
            <div class="columnsHead">
              <span>{t('Column and sample', '列名和示例')}</span>
              <span>{t('Purpose', '用途')}</span>
              <span>{t('Input rules', '填写要求')}</span>
            </div>
            {c.headers.map((f) => {
              const isGroup = f.name === group && !f.reason
              const role = roles.get(f.name) ?? 'omit'
              const effective = isGroup && role !== 'key' ? 'show' : role
              const field = fields.get(f.name)
              return (
                <div class={'fieldRow ' + (f.reason ? 'off' : effective)} key={f.index}>
                  <div class="fieldName">
                    <span class="letter">{f.letter}</span>
                    <div>
                      <b>{f.name}</b>
                      {f.sample.length > 0 && (
                        <small title={f.sample.join(' / ')}>{f.sample.join(' / ')}</small>
                      )}
                    </div>
                  </div>
                  {f.reason ? (
                    <span class="unavailable">{reasons[f.reason]}</span>
                  ) : (
                    <>
                      <label class="role">
                        {effective === 'key' ? (
                          <I icon={KeyRound} s={15} />
                        ) : effective === 'show' ? (
                          <I icon={Eye} s={15} />
                        ) : effective === 'edit' ? (
                          <I icon={PenLine} s={15} />
                        ) : null}
                        <select
                          aria-label={f.name + t(' role', ' 用途')}
                          value={effective}
                          onChange={(e) =>
                            setRoles(new Map(roles).set(f.name, e.currentTarget.value as Role))
                          }
                        >
                          {!isGroup && <option value="omit">{t('Private', '不分享')}</option>}
                          <option value="key">{t('Row ID', '编号')}</option>
                          <option value="show">
                            {isGroup ? t('Group', '分组列') : t('Reference', '参照列')}
                          </option>
                          {!isGroup && <option value="edit">{t('Editable', '填报列')}</option>}
                        </select>
                        <I icon={ChevronDown} s={14} />
                      </label>
                      <div class="ruleOptions">
                        {effective === 'edit' ? (
                          <>
                            <select
                              aria-label={f.name + t(' type', ' 类型')}
                              value={field?.rule ?? 'same'}
                              onChange={(e) => setField(f.name, { rule: e.currentTarget.value as Rule })}
                            >
                              {Object.entries(rules).map(([r, title]) => (
                                <option value={r}>{title}</option>
                              ))}
                            </select>
                            <label>
                              <input
                                type="checkbox"
                                aria-label={f.name + t(' required', ' 必填')}
                                checked={field?.required ?? false}
                                onChange={(e) => setField(f.name, { required: e.currentTarget.checked })}
                              />
                              {t('Required', '必填')}
                            </label>
                          </>
                        ) : effective === 'key' ? (
                          <span class={f.empty || f.repeats ? 'amber' : 'green'}>
                            {f.repeats || f.empty
                              ? f.repeats +
                                t(' repeated, ', ' 个重复，') +
                                f.empty +
                                t(' missing', ' 个空白')
                              : t('Unique in range', '范围内唯一')}
                          </span>
                        ) : effective === 'show' ? (
                          <span>{t('Read only', '只作核对')}</span>
                        ) : (
                          <span>{t('Not included', '仅自己可见')}</span>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )
            })}
          </div>
          <div class="stickyControls">
            <span class="setupSummary">
              <I icon={KeyRound} s={16} />
              <span class="keySummary" title={keys.join(' + ')}>
                {keys.join(' + ') || t('No ID', '未设编号')}
              </span>
              <span class="divider" />
              <span>
                {edit.length}
                {t(' editable', ' 个填报列')}
              </span>
            </span>
            <button class="primary" disabled={!keys.length || !edit.length || dirty} onClick={save}>
              {dirty ? t('Apply range first', '请先应用范围') : status}
              <I icon={ArrowRight} />
            </button>
          </div>
        </>
      )}
    </section>
  )
}
