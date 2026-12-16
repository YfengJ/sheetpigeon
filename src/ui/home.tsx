import {
  FolderOpen,
  ShieldCheck,
  Download,
  ArrowRight,
  Layers3,
  GitMerge,
  Sheet,
  CornerDownRight,
  FileCheck2,
  Play,
  FileArchive,
} from 'lucide'
import { I, useT, repo, offlineApp } from './common.tsx'

function Page({ variant = false }: { variant?: boolean }) {
  const t = useT()
  return (
    <g
      transform={
        variant ? 'translate(287 221) rotate(8 130 95)' : 'translate(29 183) rotate(-10 130 98)'
      }
    >
      <path
        d="M6 9H216L264 51V202Q264 210 256 210H8Q0 210 0 202V15Q0 9 6 9Z"
        fill="#123f32"
        opacity=".14"
      />
      <path
        d="M8 0H217L262 44V192Q262 201 253 201H8Q0 201 0 192V8Q0 0 8 0Z"
        fill="#fffef8"
        stroke="#133f37"
        stroke-width="2.2"
      />
      <path d="M217 0V36Q217 44 224 44H262" stroke="#133f37" stroke-width="2.2" fill="#e3ede4" />
      <rect x="20" y="20" width="31" height="31" rx="6" fill="#137454" />
      <path d="M29 29L41 42M41 29 29 42" stroke="white" stroke-width="3" />
      <text fill="#15382e" x="62" y="41" font-size="16" font-weight="800">
        {variant ? t('Recount.xlsx', '复盘.xlsx') : t('First count.xlsx', '初盘.xlsx')}
      </text>
      <rect x="20" y="68" width="219" height="24" rx="2" fill="#dfece3" />
      <path
        d="M20 68H239V182H20ZM20 92H239M20 122H239M20 152H239M93 68V182M165 68V182"
        stroke="#b2c8bb"
        stroke-width="1.5"
        fill="none"
      />
      <path
        d="M30 80H62M103 80H146M175 80H219M30 107H78M104 107H144M175 107H212M30 137H59M103 137H141M30 167H74M104 167H131M176 167H219"
        stroke="#91ad9f"
        stroke-width="5"
        stroke-linecap="round"
      />
      <rect x="164" y="120" width="76" height="34" fill="#ffe397" stroke="#16392e" stroke-width="2" />
      <text
        fill="#123e32"
        x="202"
        y="145"
        text-anchor="middle"
        font-family="monospace"
        font-weight="700"
        font-size="22"
      >
        {variant ? '23' : '21'}
      </text>
    </g>
  )
}

export function Illustration() {
  return (
    <svg
      viewBox="0 0 590 456"
      fill="none"
      class="illustration"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern id="speck" width="13" height="13" patternUnits="userSpaceOnUse">
          <circle r="1.2" cx="3" cy="3" fill="#7eb99c" />
        </pattern>
        <pattern
          id="wingline"
          width="8"
          height="9"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-34)"
        >
          <path d="M1 0V9" stroke="#244b3c" stroke-width="1.6" />
        </pattern>
      </defs>
      <ellipse cx="308" cy="247" rx="250" ry="187" fill="#e1f0dd" transform="rotate(-19 308 247)" />
      <path
        d="M64 280Q57 68 302 59C229 120 95 150 95 320ZM372 414Q549 366 556 243L476 316Z"
        fill="url(#speck)"
      />
      <circle cx="447" cy="118" r="73" fill="#ffda79" />
      <path
        d="M46 224C-17 164 48 90 107 111 161 131 103 199 75 149 47 98 112 63 160 68M519 302C599 278 571 207 514 207"
        stroke="#4a8068"
        stroke-width="2.3"
        stroke-linecap="round"
        stroke-dasharray="6 9"
      />
      <Page />
      <Page variant />
      <g stroke="#123a34" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round">
        <path d="M253 128C253 87 242 47 233 23 289 42 337 91 341 130Z" fill="#5aa788" />
        <path
          d="M304 130C290 92 261 58 248 49M322 129C312 93 282 59 276 55"
          stroke="#286451"
          stroke-width="2"
        />
        <path d="m252 147-83 9-45 42 93-3 56-32" fill="#205747" />
        <path d="M238 159 175 169 146 190 211 184" stroke="#9dc5a4" stroke-width="2" />
        <path
          d="M274 188 260 205 246 202M260 205 255 211M296 191 285 210 273 210"
          stroke="#b06426"
          stroke-width="4"
        />
        <path
          d="M249 138C296 128 330 131 360 110 381 96 391 70 419 69 444 68 457 84 457 101 456 115 441 122 436 133 425 160 395 203 329 205 270 206 229 184 209 166Z"
          fill="#fffff5"
        />
        <path
          d="M352 116C368 105 373 97 384 87 380 117 401 134 436 133L426 150C394 154 361 143 352 116Z"
          fill="#07805f"
          stroke="none"
        />
        <path d="M359 122C365 132 384 148 412 149" stroke="#9dd897" stroke-width="3.8" />
        <path d="M432 140Q417 167 392 178" stroke="none" />
        <path
          d="M367 146C323 145 310 152 285 150 209 145 173 96 143 27 200 54 264 63 312 90 342 107 355 127 367 146Z"
          fill="#87cbaa"
        />
        <path
          d="M144 28Q210 57 255 64C219 70 207 75 184 80L175 91Q160 69 144 28Z"
          fill="#1a5248"
          stroke="none"
        />
        <path
          d="M174 89Q189 107 211 115L201 102Q223 120 249 124L233 110Q277 132 321 122Q300 147 256 150 201 140 174 89Z"
          fill="#307665"
          stroke="none"
        />
        <path
          d="M179 49Q221 79 246 82M187 70Q214 92 239 101M198 90Q207 98 216 102M264 83Q294 89 318 109"
          stroke="#164d3e"
          stroke-width="2"
        />
        <path
          d="M240 138C279 158 322 166 363 145L325 127 309 138 302 131 286 141Z"
          fill="url(#wingline)"
          stroke="none"
        />
        <path d="M341 157Q360 151 368 146M300 184Q321 190 349 184" stroke="#6a9e89" stroke-width="2" />
        <path d="M454 94 480 105 454 111 449 105Z" fill="#ef9f39" />
        <circle cx="427" cy="93" r="8.5" fill="#ffcf63" stroke="none" />
        <circle cx="428" cy="93" r="4.8" fill="#11352d" stroke="none" />
        <circle cx="429" cy="92" r="1.25" fill="white" stroke="none" />
        <g transform="rotate(20 469 113)">
          <rect x="468" y="106" width="96" height="65" rx="6" fill="#ffd365" />
          <path d="M470 169 510 137 561 169" fill="#ffdc7b" stroke-width="2" />
          <path d="M469 109 513 142Q516 145 520 142L563 109" fill="#ffecb3" stroke-width="2.6" />
          <circle cx="517" cy="142" r="7" fill="#115344" stroke="none" />
        </g>
        <path
          d="M135 128 193 120M159 137 212 129M103 56l12 1M103 72l25 2M299 39l15 7"
          stroke-width="2.3"
        />
        <path d="m367 32 4 13 13 4-13 4-4 13-4-13-13-4 13-4Z" fill="#ffc55a" stroke-width="2" />
        <path d="M560 185v20M550 195h20M34 302v24M22 314h24" stroke-width="3" stroke="#21624e" />
      </g>
    </svg>
  )
}

export function Home({
  open,
  demo,
  sample,
}: {
  open: () => void
  demo: () => void
  sample: () => void
}) {
  const t = useT()
  const steps = [
    {
      icon: Layers3,
      title: t('One file per team', '分给各组'),
      copy: t(
        'Pick a grouping column and the fields to share. Each team gets just its own rows.',
        '选分组和要分享的列，每组只拿到属于自己的行。',
      ),
    },
    {
      icon: GitMerge,
      title: t('Match by ID', '按编号对齐'),
      copy: t(
        'Sort orders can differ. Blanks keep the original value, and zero stays zero.',
        '行列打乱也能匹配。空白不覆盖已有内容，填 0 会生效。',
      ),
    },
    {
      icon: FileCheck2,
      title: t('Resolve and export', '核对后导出'),
      copy: t(
        'Choose between conflicting updates. Get a new workbook and a record of every decision.',
        '同一格收到不同答案时由你决定。下载合并总表和核对记录。',
      ),
    },
  ]
  return (
    <main class="welcome wrap">
      <div class="splash">
        <section class="pitch">
          <div class="safety">
            <ShieldCheckIcon />
            {t('Local processing. No uploads.', '本机处理，文件不上传')}
          </div>
          <h1>
            {t('Split one workbook.', '一张总表分开填，')}
            <br />
            <span>{t('Merge the replies.', '收回来一起核对。')}</span>
          </h1>
          <p class="intro">
            {t(
              'Send a spreadsheet to each store, class or team. Bring back everyone’s edits, even when the rows move or two people update the same cell.',
              '按门店、班级或部门拆分 Excel。收回的表格即使打乱了行列，也能按编号合并。遇到冲突，由你决定保留哪个值。',
            )}
          </p>
          <div class="actions">
            <button class="primary large" onClick={open}>
              <I icon={FolderOpen} s={21} />
              {t('Open master file', '打开总表')}
            </button>
            <button class="secondary large" onClick={demo}>
              <I icon={Play} s={17} />
              {t('Try sample replies', '体验盘点样例')}
            </button>
          </div>
          <span class="hint">
            <I icon={CornerDownRight} s={15} />
            {t(
              'Or drop an .xlsx or a saved .pigeon project anywhere',
              '也可以拖入 .xlsx 总表或已保存的 .pigeon 项目',
            )}
          </span>
        </section>
        <div class="art">
          <Illustration />
          <button onClick={demo} class="stamp">
            <span class="signal" />
            {t('1 conflict to review', '1 处冲突待处理')}
            <I icon={ArrowRight} s={16} />
          </button>
        </div>
      </div>
      <section class="how" aria-label={t('Workflow', '使用流程')}>
        {steps.map(({ icon, title, copy }, i) => (
          <article>
            <div class="stepIcon">
              <I icon={icon} s={24} />
            </div>
            <div>
              <h2>{title}</h2>
              <p>{copy}</p>
            </div>
            <span class="seq">0{i + 1}</span>
          </article>
        ))}
      </section>
      <section class="resources">
        <div>
          <I icon={FileArchive} s={25} />
          <div>
            <h2>{t('Follow a sample stocktake', '用一套样例文件走完全程')}</h2>
            <p>
              {t(
                'A master, three stores and four real Excel replies. All data is fictional.',
                '一份总表，三家门店，四份 Excel 回表。所有数据均为虚构。',
              )}
            </p>
          </div>
        </div>
        <button class="secondary" onClick={sample}>
          <I icon={Download} s={16} />
          {t('Download sample ZIP', '下载样例 ZIP')}
        </button>
      </section>
      <section class="faq">
        {[
          [
            t('Can I merge files I already sent out?', '总表已经发出去了，还能用吗？'),
            t(
              'Yes. Open the original and choose “Existing copies”. Select a unique ID and the columns that can change. Only use trusted copies from that original.',
              '可以。打开当时发出的原始总表，选择「普通副本」，设置唯一编号和允许变更的列。只使用从这份原表修改并返回的可信文件。',
            ),
          ],
          [
            t('Can I reuse my settings next week?', '每周都要收，有办法复用配置吗？'),
            t(
              'In Collect, choose Plan JSON. On the next workbook, select the sheet and row range, then choose Load plan. Check the proposed columns before you continue. Use the private project instead if you are still collecting the same replies.',
              '在「收表」页导出配置。打开新总表，选好工作表和行范围，在「列的用途」载入配置并核对。若仍在收同一批回表，请打开之前保存的私有项目。',
            ),
          ],
          [
            t('What happens to formulas?', '公式、颜色和其他工作表会变吗？'),
            t(
              'Original formulas stay in place. SheetPigeon updates selected cell values in a copy and requests recalculation. Open it in a spreadsheet app to refresh the results. Reply formulas are skipped.',
              '工具只替换选中单元格的值，保留原有公式和样式，并请求重新计算。请用表格软件打开合并副本以刷新公式结果。回表中的公式不会被导入。',
            ),
          ],
          [
            t('Which files can I use?', '可以用哪些文件？'),
            t(
              'Start with an unencrypted .xlsx up to 32 MiB. One table at a time, up to 50,000 visible rows and 200 groups. Import .xlsx, CSV or ZIP replies up to 96 MiB total. New records, deletions and merged input cells are outside this workflow.',
              '总表支持未加密的 .xlsx，最大 32 MiB。一次处理一个数据表，最多 5 万个可见数据行、200 组。回表可用 .xlsx、CSV 或 ZIP，合计不超过 96 MiB。不自动新增、删除记录或覆盖合并单元格。',
            ),
          ],
          [
            t('Can I work offline?', '能断网用吗？'),
            t(
              'Yes. Download the single-file app. Processing happens in this tab. Save a private project before leaving if you want to continue later.',
              '可以。下载单文件离线版即可。数据只在当前标签页处理，离开前请保存私有项目，以便继续。',
            ),
          ],
        ].map(([q, a]) => (
          <details>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <footer>
        <span>
          <I icon={Sheet} s={16} />
          SheetPigeon
        </span>
        {offlineApp && (
          <a href={offlineApp} download="sheetpigeon.html">
            {t('Offline app', '离线版')}
          </a>
        )}
        <a href={repo + '/issues'} target="_blank" rel="noreferrer">
          {t('Report a problem', '问题反馈')}
        </a>
        <a href={repo + '/blob/main/LICENSE'} target="_blank" rel="noreferrer">
          MIT
        </a>
      </footer>
    </main>
  )
}
function ShieldCheckIcon() {
  return <I icon={ShieldCheck} s={17} />
}
