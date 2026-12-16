import iconUrl from '../pigeon.svg?inline'
import { createContext, h, type ComponentChildren } from 'preact'
import { useContext, useLayoutEffect, useRef } from 'preact/hooks'
import { X, ArrowLeft, ArrowRight, ArrowUpRight, Info, type IconNode } from 'lucide'
import { local, type Lang } from '../core/common.ts'
export const repo = 'https://github.com/YfengJ/sheetpigeon'
export const offlineApp =
  location.protocol === 'file:'
    ? ''
    : import.meta.env.DEV
      ? repo + '/releases/latest/download/sheetpigeon.html'
      : './sheetpigeon.html'
export const Language = createContext<Lang>('en')
export const useLang = () => useContext(Language)
export const useT = () => local(useLang())
export type Children = { children?: ComponentChildren }
export function I({ icon, s = 18 }: { icon: IconNode; s?: number }) {
  return (
    <svg
      width={s}
      height={s}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.9"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {icon.map(([tag, props]) => h(tag, props))}
    </svg>
  )
}
export function IconButton({
  icon,
  label,
  click,
  disabled = false,
}: {
  icon: IconNode
  label: string
  click: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      class="iconBtn"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={click}
    >
      <I icon={icon} />
    </button>
  )
}
export function Brand() {
  return (
    <span class="brand">
      <img src={iconUrl} width="38" alt="" />
      <span>SheetPigeon</span>
    </span>
  )
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: { title: string; close?: () => void; wide?: boolean } & Children) {
  const dialog = useRef<HTMLDialogElement>(null)
  const t = useT()
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      class={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close?.()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close?.()
      }}
    >
      <div class="dialogInner">
        <div class="dialogHead">
          <h2>{title}</h2>
          {close && <IconButton icon={X} label={t('Close', '关闭')} click={close} />}{' '}
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Note({ children, warning = false }: { warning?: boolean } & Children) {
  return (
    <div class={'note ' + (warning ? 'warn' : '')}>
      <I icon={Info} s={17} />
      <div>{children}</div>
    </div>
  )
}
export function Pager({
  page,
  set,
  total,
  size,
}: {
  page: number
  set: (n: number) => void
  total: number
  size: number
}) {
  const t = useT()
  if (total <= size) return null
  return (
    <div class="pager">
      <span>
        {page * size + 1}–{Math.min(total, (page + 1) * size)} / {total}
      </span>
      <IconButton
        icon={ArrowLeft}
        click={() => set(page - 1)}
        disabled={!page}
        label={t('Previous page', '上一页')}
      />
      <IconButton
        icon={ArrowRight}
        click={() => set(page + 1)}
        disabled={(page + 1) * size >= total}
        label={t('Next page', '下一页')}
      />
    </div>
  )
}
export function Help({ close }: { close: () => void }) {
  const t = useT()
  return (
    <Modal title={t('How to collect replies', '怎么收表')} close={close} wide>
      <ol class="instructions">
        <li>
          <strong>{t('Choose a master workbook', '打开总表')}</strong>
          <p>
            {t(
              'Choose the .xlsx everyone will update. Select the sheet, header and last data row. Use a stable ID, such as a SKU. If it repeats, combine it with a store name.',
              '打开待更新的 .xlsx，确认工作表、表头和数据末行。用货号、工号等稳定字段来匹配行。如果同一货号在不同门店重复，可将门店和货号一起设为编号。',
            )}
          </p>
        </li>
        <li>
          <strong>{t('Pick what each group sees', '选择各组能看见和填写的列')}</strong>
          <p>
            {t(
              'Create fresh forms for each group, or merge copies you already have. Mark identifying fields as keys, context as reference, and fields to collect as editable. All other columns stay with you.',
              '可以按门店拆分新表，也可以合并手上已有的普通副本。编号用于匹配，参照列用于核对，填报列可以更新。未选择的列仅留在总表中。',
            )}
          </p>
        </li>
        <li>
          <strong>{t('Send only the individual forms', '逐份分发，保留项目文件')}</strong>
          <p>
            {t(
              'Unzip the forms. Send each recipient just their own .xlsx. Ask them to fill in yellow cells and keep the IDs. Save a private .pigeon project to resume later.',
              '解压分发表，只把对应的那一份 Excel 发给每个收件人。请对方填写黄色列并保留编号。将私有项目文件存到本地，之后重新打开即可继续收表。',
            )}
          </p>
        </li>
        <li>
          <strong>{t('Review and export', '核对改动并导出')}</strong>
          <p>
            {t(
              'Drop returned files together. A blank never erases a value. A returned zero counts. Resolve competing changes, review warnings, then download a merged copy and a separate audit workbook.',
              '把回表一起拖进来。空白不会覆盖原值，0 正常生效。处理冲突并核对异常后，下载合并副本和独立的核对记录。',
            )}
          </p>
        </li>
      </ol>
      <Note>
        {t(
          'Keep the original unchanged. The project contains the master and replies without encryption. Keep this file to yourself. Close the tab to release the session.',
          '请保留未改动的原始总表。项目文件含总表和回表，未加密，请仅自己留存。关闭标签页即可结束本次会话。',
        )}
      </Note>
      <div class="dialogActions">
        <a
          href={repo + t('', '/blob/main/README.zh-CN.md')}
          target="_blank"
          rel="noreferrer"
          class="quiet"
        >
          {t('Full guide & limits', '完整说明与限制')}
          <I icon={ArrowUpRight} s={16} />
        </a>
        <button class="primary" onClick={close}>
          {t('Got it', '知道了')}
        </button>
      </div>
    </Modal>
  )
}
