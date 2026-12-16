// Capture the actual offline application and its exported bytes.
// Requires npm run build, Playwright Chromium, and ffmpeg on PATH.
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { openBook, readGrid } from '../src/core/read.ts'
import { unpack } from '../src/core/archive.ts'

const video = process.argv.includes('--video')
const stills = process.argv.includes('--stills')
const languages = process.argv.includes('--zh') ? ['zh'] : ['en', 'zh']
const root = 'output/story'
mkdirSync(root, { recursive: true })
mkdirSync('docs', { recursive: true })
const browser = await chromium.launch()
const url = pathToFileURL('dist/sheetpigeon.html').href
const dataUrl = (b) => 'data:image/png;base64,' + b.toString('base64')
async function capture(lang) {
  const zh = lang === 'zh'
  const t = (en, cn) => (zh ? cn : en)
  const sample = unpack(readFileSync('dist/SheetPigeon-' + lang + '.zip'))
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 1280, height: 870 },
    deviceScaleFactor: 1.5,
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(9000)
  await page.goto(url + '#' + lang)
  await page.evaluate(() => document.fonts.ready)
  const resources = await page.evaluate(() => ({
    css: document.querySelector('style').textContent,
    brand: document.querySelector('.brand img').src,
    art: document.querySelector('.art').innerHTML,
  }))
  const at = (q) => page.locator(q).first()
  const click = (q) => at(q).click()
  const box = async (q) => {
    const l = at(q)
    await l.waitFor()
    return l.boundingBox()
  }
  async function shot(start, end, target, frames = 0, pad = 8) {
    await page.mouse.move(0, 0)
    const a = await box(start),
      b = await box(end)
    const top = Math.max(0, Math.floor(a.y - pad))
    const left = Math.max(0, Math.floor(Math.min(a.x, b.x) - pad))
    const width = Math.min(1280 - left, Math.ceil(Math.max(a.x + a.width, b.x + b.width) - left + pad))
    const height = Math.min(870 - top, frames || Math.ceil(b.y + b.height - top + pad))
    const png = await page.screenshot({
      clip: { x: left, y: top, width, height },
      animations: 'disabled',
    })
    const button = target && (await box(target))
    const pointer = button
      ? [
          (button.x + button.width * 0.68 - left) / width,
          (button.y + button.height * 0.61 - top) / height,
        ]
      : null
    return { img: dataUrl(png), pointer }
  }
  const input = (n, payload) => page.locator('input[type=file]').nth(n).setInputFiles(payload)
  const files = Object.entries(sample)
    .filter(([k]) => k.startsWith('replies/'))
    .map(([k, b]) => ({
      name: k.split('/')[1],
      buffer: Buffer.from(b),
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }))
  await input(0, {
    name: 'collection.pigeon',
    buffer: Buffer.from(sample['collection.pigeon']),
    mimeType: 'application/octet-stream',
  })
  await at('.outbox').waitFor()
  const intro = await shot('.twoPanels', '.twoPanels', '.outBottom button')
  const [all] = await Promise.all([page.waitForEvent('download'), click('.outBottom button')])
  const groups = unpack(readFileSync(await all.path()))
  assert.equal(Object.keys(groups).length, 3)
  await input(1, files)
  await page.locator('.inItem').nth(3).waitFor()
  const incoming = await shot('.twoPanels', '.twoPanels', '.inBottom')
  await click('.stickyControls .primary')
  await at('.decisionCard').waitFor()
  const pick = '.proposal:last-child button'
  const values = await page.locator('.proposal strong').allTextContents()
  assert.deepEqual(values, ['24', '21', '23'])
  const introCard = await browser.newPage({
    offline: true,
    viewport: { width: 1140, height: 548 },
    deviceScaleFactor: 1.5,
  })
  await introCard.setContent(`<!doctype html><html lang="${lang}"><head><style>${resources.css}
    body{height:548px;display:grid;grid-template-columns:515px 515px;align-items:center;justify-content:center;gap:21px}
    .art{display:block;width:505px}
    .stamp{padding:14px 20px;font-size:17px;bottom:0}
    .row{display:flex;align-items:center;justify-content:space-between;background:white;border:2px solid #dde6d9;margin:13px 0;padding:14px 26px;border-radius:17px}
    .row:first-of-type{background:#f0f5ee}
    .row strong{font-size:53px;letter-spacing:-.04em;line-height:1.2}
    .row:nth-child(n+3) strong{color:#86470a;background:#ffebbb;border-radius:12px;padding:1px 10px}
    .row span{font-weight:700;font-size:27px}
    h2{font-size:31px;margin-bottom:29px;color:#0b674c}
  </style></head><body>
    <section><h2>${t('Harbor  /  00101  ·  Canvas tote', '北岸店  /  00101  ·  帆布袋')}</h2>
    ${values.map((v, i) => '<div class="row"><span>' + t(['Master', 'First count.xlsx', 'Recount.xlsx'][i], ['总表', '初盘.xlsx', '复盘.xlsx'][i]) + '</span><strong>' + v + '</strong></div>').join('')}
    </section><div class="art">${resources.art}</div>
  </body></html>`)
  await introCard.evaluate(() => document.fonts.ready)
  const question = { img: dataUrl(await introCard.screenshot()) }
  await introCard.close()
  const before = await shot('.tabs', '.decisionCard', pick)
  await click(pick)
  await at('.proposal.picked').waitFor()
  const after = await shot('.tabs', '.decisionCard', null)
  await click('.tabs button:nth-child(2)')
  await at('.resultTable.changes').waitFor()
  const changes = await shot(
    '.tabs',
    '.resultTable tbody tr:nth-child(5)',
    '.resultTable tbody tr:nth-child(4) td:nth-child(4)',
  )
  await click('.tabs button:nth-child(4)')
  const pending = await shot('.tabs', '.resultTable', '.filters button')
  const [chase] = await Promise.all([page.waitForEvent('download'), click('.filters button')])
  const missing = Object.values(unpack(readFileSync(await chase.path())))
  assert.equal(missing.length, 1)
  const sheet = openBook(missing[0])
  assert.equal(readGrid(sheet, sheet.tabs[0].name).rows.at(-1).cells.get(2).v, '00112')
  await click('.stickyControls .primary')
  await at('dialog[open]').waitFor()
  const confirm = await shot('dialog', 'dialog', '.columnActions .primary', 0, 1)
  const [download] = await Promise.all([page.waitForEvent('download'), click('.columnActions .primary')])
  const result = unpack(readFileSync(await download.path()))
  const [mergedName, reviewName] = Object.keys(result)
  const merged = openBook(result[mergedName])
  const rows = readGrid(merged, merged.tabs[0].name)
    .rows.filter((r) => r.n >= 5 && r.n <= 9)
    .map((r) => [2, 4, 5, 6, 7].map((i) => r.cells.get(i).v ?? ''))
  assert.equal(rows[1][3], 23)
  assert.equal(rows[4][3], 0)
  assert.equal(openBook(result[reviewName]).tabs.length, 4)
  const receipt = await browser.newPage({
    offline: true,
    viewport: { width: 1096, height: 530 },
    deviceScaleFactor: 1.5,
  })
  await receipt.setContent(`<!doctype html><html lang="${lang}"><head><style>${resources.css}
    html,body{background:#fff;height:530px}
    body{padding:40px 44px}
    section{display:flex;align-items:center;gap:14px;margin-bottom:28px;font-weight:740;font-size:23px}
    i{color:#fff;background:#08764e;border-radius:8px;padding:7px 12px;font-weight:800;font-size:17px;font-style:normal}
    small{display:inline-block;margin-left:auto;font-size:18px;color:#496558}
    table{width:100%;font-size:22px;border:1px solid #d7e3da;border-radius:14px;overflow:hidden}
    th,td{padding:15px 20px}
    th{background:#edf4eb;color:#35584b;font-weight:690}
    td:nth-child(4),th:nth-child(4){background:#fff4d1;font-weight:800}
    tr:nth-child(2) td:nth-child(4),tr:nth-child(5) td:nth-child(4){background:#ffdf8a}
    footer{margin-top:24px;border:none;padding:0;font-size:18px;font-weight:620;gap:12px;display:flex}
    footer b{font-size:19px;padding:2px 7px;color:#08764e}
  </style></head><body>
   <section><i>XLSX</i>${mergedName}<small>${t('Exported cells', '导出结果摘录')}</small></section>
   <table>${rows.map((row, i) => '<tr>' + row.map((v) => (i ? '<td>' + v + '</td>' : '<th>' + v + '</th>')).join('') + '</tr>').join('')}</table>
   <footer><b>+</b>${reviewName}</footer>
  </body></html>`)
  await receipt.evaluate(() => document.fonts.ready)
  const actual = { img: dataUrl(await receipt.screenshot()) }
  await receipt.close()
  await page.close()
  const scene = (title, caption, picture, seconds, action = 'none') => ({
    title,
    caption,
    ...picture,
    seconds,
    action,
  })
  const list = [
    scene(
      t('Same cell. Two different counts.', '同一格，初盘 21，复盘 23'),
      t('The master says 24. Both files came from Harbor.', '总表原来是 24。两份回表来自同一家店。'),
      question,
      2.6,
    ),
    scene(
      t('One Excel file for each store', '把总表拆成 3 份 Excel'),
      t(
        'Each store receives its own rows. The buyer notes stay private.',
        '一家门店只拿到自己的行。采购内部信息留在总表里。',
      ),
      intro,
      3.2,
      'click',
    ),
    scene(
      t('Match the returns by stock ID', '收回 4 份表，按货号对齐'),
      t(
        'Four workbooks, reordered rows and columns, 11 matching records.',
        '有的表打乱了行列。12 条记录里，匹配到了 11 条。',
      ),
      incoming,
      3.3,
      'point',
    ),
    scene(
      t('Choose the recount of 23', '看清来源，选复盘的 23'),
      t(
        'Compare each value with its source file, sheet and cell.',
        '每个答案都能看到来源文件、工作表和单元格。',
      ),
      before,
      2.15,
      'click',
    ),
    scene(
      t('Choose the recount of 23', '看清来源，选复盘的 23'),
      t(
        'Compare each value with its source file, sheet and cell.',
        '每个答案都能看到来源文件、工作表和单元格。',
      ),
      after,
      1.05,
    ),
    scene(
      t('Zero is a real answer', '填 0 就写 0，留空保留原值'),
      t(
        'The kraft folder is out of stock. A blank keeps the original value.',
        '牛皮纸夹的实盘数为 0，备注「待到货」也一起写回。',
      ),
      changes,
      3.1,
      'point',
    ),
    scene(
      t('Follow up on just one row', '只补收漏掉的那一行'),
      t(
        'The follow-up ZIP contains only the missing record, 00112.',
        '湖畔店的 00112 还缺实盘数，可以单独生成补收表。',
      ),
      pending,
      3.1,
      'click',
    ),
    scene(
      t('Download a copy and a log', '下载合并副本和核对记录'),
      t('The original workbook stays untouched.', '保留原表的公式和其他工作表，另存副本。'),
      confirm,
      2.7,
      'click',
    ),
    scene(
      t('Check the exported workbook', '打开合并文件，核对结果'),
      t(
        '23 in F6 and 0 in F9. The log records both submitted counts.',
        'F6 写入 23，F9 写入 0。两份盘点数据都留在核对记录里。',
      ),
      actual,
      3.1,
    ),
  ]
  return { list, resources }
}

async function render(lang, { list, resources }) {
  const zh = lang === 'zh'
  const canvas = await browser.newPage({ viewport: { width: 1280, height: 960 }, offline: true })
  await canvas.setContent(`<!doctype html><html lang="${lang}"><head><style>${resources.css}</style></head>
     <body><canvas width="1280" height="960"></canvas></body></html>`)
  const end = await browser.newPage({ viewport: { width: 1280, height: 960 }, offline: true })
  await end.setContent(`<!doctype html><html lang="${lang}"><head><style>${resources.css}
    body{background:#f8faf4;display:flex;align-items:center;flex-direction:column;justify-content:center;height:960px}
    .art{width:525px;margin-bottom:32px}
    .stamp{font-size:18px;gap:15px;bottom:0}
    h1{font-size:75px;letter-spacing:-.05em;font-weight:800}
    p{color:#116348;font-size:32px;margin-top:22px;font-weight:690}
    b{font-size:28px;margin-top:52px;font-family:'Plex Mono'}
    </style></head><body>
    <div class="art">${resources.art}</div>
    <h1>${zh ? '收表鸽 · SheetPigeon' : 'SheetPigeon'}</h1>
    <p>${zh ? '浏览器本地处理，可下载单文件离线版。' : 'Works offline. No account. No uploads.'}</p>
    <b>github.com/YfengJ/sheetpigeon</b></body></html>`)
  await end.evaluate(() => document.fonts.ready)
  list.push({ img: dataUrl(await end.screenshot()), seconds: 2.8, end: true })
  await end.close()
  await canvas.evaluate(
    async ({ lang, list, brand }) => {
      const image = async (src) => {
        const i = new Image()
        i.src = src
        await i.decode()
        return i
      }
      const icon = await image(brand)
      for (const scene of list) scene.image = await image(scene.img)
      const font = (weight, size) =>
        weight + ' ' + size + 'px "Plus Jakarta", "PingFang SC", "Microsoft Yahei", sans-serif'
      await Promise.all([document.fonts.load(font(760, 52)), document.fonts.load(font(630, 30))])
      const el = document.querySelector('canvas'),
        ctx = el.getContext('2d')
      const card = (x, y, w, h, r) => {
        ctx.beginPath()
        ctx.roundRect(x, y, w, h, r)
      }
      const label = (text, x, y, color, weight, size, max) => {
        ctx.fillStyle = color
        ctx.font = font(weight, size)
        while (ctx.measureText(text).width > max && size > 20) ctx.font = font(weight, --size)
        ctx.fillText(text, x, y)
      }
      window.paint = (index, step) => {
        const s = list[index],
          im = s.image
        ctx.clearRect(0, 0, 1280, 960)
        if (s.end) {
          ctx.drawImage(im, 0, 0, 1280, 960)
          return el.toDataURL()
        }
        const background = ctx.createLinearGradient(0, 0, 1160, 960)
        background.addColorStop(0, '#143e33')
        background.addColorStop(1, '#072e27')
        ctx.fillStyle = background
        ctx.fillRect(0, 0, 1280, 960)
        ctx.drawImage(icon, 58, 44, 46, 46)
        label('SheetPigeon', 118, 77, '#e4f3e5', 800, 28, 350)
        ctx.textAlign = 'right'
        label(
          lang === 'zh' ? '三家门店的盘点样例' : 'A three-store stocktake',
          1222,
          76,
          '#cae2d3',
          600,
          23,
          630,
        )
        ctx.textAlign = 'left'
        label(s.title, 58, 165, '#fffef5', 755, 54, 1164)
        label(s.caption, 60, 226, '#c8e4d1', 560, 29, 1160)
        const maxW = 1164,
          maxH = 592
        const ratio = Math.min(maxW / im.width, maxH / im.height)
        const w = Math.round(im.width * ratio),
          h = Math.round(im.height * ratio),
          x = Math.round((1280 - w) / 2),
          y = Math.round(565 - h / 2)
        ctx.save()
        ctx.shadowColor = '#01191377'
        ctx.shadowBlur = 23
        ctx.shadowOffsetY = 12
        card(x, y, w, h, 20)
        ctx.fillStyle = '#f8faf6'
        ctx.fill()
        ctx.restore()
        ctx.save()
        card(x, y, w, h, 20)
        ctx.clip()
        ctx.drawImage(im, x, y, w, h)
        ctx.restore()
        const group = (i) => (i >= 4 ? i - 1 : i)
        const ix = group(index)
        const n = 8,
          gap = 12,
          segment = (1164 - (n - 1) * gap) / n
        for (let i = 0; i < n; i++) {
          ctx.fillStyle = i === ix ? '#ffdc8b' : i < ix ? '#89c7a5' : '#345a4d'
          card(58 + i * (segment + gap), 903, segment, 7, 4)
          ctx.fill()
        }
        if (s.pointer && step > 0) {
          const t = Math.min(1, step / 0.7),
            smooth = t * t * (3 - 2 * t)
          const px = x + w * s.pointer[0] + (1 - smooth) * (s.pointer[0] > 0.6 ? -174 : 133)
          const py = y + h * s.pointer[1] + (1 - smooth) * 64
          ctx.save()
          ctx.translate(px, py)
          ctx.globalAlpha = Math.min(1, step * 6)
          if (step > 0.62) {
            const progress = Math.min(1, (step - 0.62) / 0.38)
            ctx.beginPath()
            ctx.arc(0, 0, 19 + 17 * progress, 0, Math.PI * 2)
            ctx.strokeStyle = '#ef9818'
            ctx.lineWidth = 5
            ctx.stroke()
            ctx.fillStyle = '#ffcf462c'
            ctx.fill()
          }
          ctx.beginPath()
          ctx.moveTo(0, 0)
          ctx.lineTo(3, 31)
          ctx.lineTo(11, 23)
          ctx.lineTo(19, 39)
          ctx.lineTo(27, 35)
          ctx.lineTo(19, 20)
          ctx.lineTo(31, 18)
          ctx.closePath()
          ctx.lineJoin = 'round'
          ctx.lineWidth = 3
          ctx.strokeStyle = '#fff'
          ctx.stroke()
          ctx.fillStyle = '#172d27'
          ctx.fill()
          ctx.restore()
        }
        return el.toDataURL()
      }
    },
    { lang, list, brand: resources.brand },
  )
  const frame = async (i, t) =>
    Buffer.from((await canvas.evaluate(([i, t]) => window.paint(i, t), [i, t])).split(',')[1], 'base64')
  for (const i of list.keys()) writeFileSync(root + '/' + lang + '-' + i + '.png', await frame(i, 0.9))
  const encode = async (isVideo) => {
    const fps = isVideo ? 24 : 8
    const output = isVideo ? 'output/SheetPigeon-demo-' + lang + '.mp4' : 'docs/demo-' + lang + '.gif'
    const options = isVideo
      ? [
          '-c:v',
          'libx264',
          '-preset',
          'medium',
          '-crf',
          '16',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          '-g',
          '48',
          '-an',
        ]
      : [
          '-filter_complex',
          '[0:v]scale=920:690:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=full:max_colors=200[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
          '-loop',
          '0',
        ]
    const ff = spawn(
      'ffmpeg',
      [
        '-loglevel',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-framerate',
        String(fps),
        '-vcodec',
        'png',
        '-i',
        'pipe:0',
        ...options,
        output,
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] },
    )
    const done = once(ff, 'close')
    const which = isVideo ? list.map((_, i) => i) : [0, 1, 2, 3, 4, 5, 6, 7, 8]
    for (const i of which) {
      const s = list[i],
        count = Math.round(s.seconds * fps * (isVideo ? 1 : 0.68))
      const movement = Math.round((isVideo ? 0.91 : 0.65) * fps)
      const base = await frame(i, 0)
      let last
      for (let k = 0; k < count; k++) {
        const tick = k - count + movement + 1
        let data = base
        if (s.pointer && tick > 0) {
          const t = Math.min(1, tick / (movement * 0.83))
          if (t === 1) last ??= await frame(i, 1)
          data = t === 1 ? last : await frame(i, t)
        }
        if (!ff.stdin.write(data)) await once(ff.stdin, 'drain')
      }
    }
    ff.stdin.end()
    const [code] = await done
    assert.equal(code, 0)
    console.log(output)
  }
  if (!stills) {
    await encode(false)
    if (video) await encode(true)
  }
  await canvas.close()
}
try {
  for (const lang of languages) await render(lang, await capture(lang))
} finally {
  await browser.close()
}
