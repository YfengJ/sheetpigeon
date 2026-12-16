import { chromium } from 'playwright'
import { AxeBuilder } from '@axe-core/playwright'
import { preview } from 'vite'
import { strict as assert } from 'node:assert'
import { tables } from '../src/core/write.ts'
import { mkdirSync, readFileSync } from 'node:fs'
const server = await preview({ preview: { port: 5406, host: '127.0.0.1' }, logLevel: 'error' })
const url = server.resolvedUrls.local[0]
const browser = await chromium.launch()
const widths = [
  320, 360, 375, 390, 445, 499, 540, 600, 640, 700, 760, 768, 820, 852, 920, 1024, 1280, 1440, 1920,
]
const problems = []
let checks = 0,
  views = 0
const dir = 'output/quality'
mkdirSync(dir, { recursive: true })
async function suite(language) {
  const ctx = await browser.newContext({
    locale: language === 'zh' ? 'zh-CN' : 'en-US',
    reducedMotion: 'reduce',
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('request', (r) => {
    if (/^https?:/i.test(r.url()) && !r.url().startsWith(url)) problems.push(r.url())
  })
  await page.goto(url)
  await page.evaluate(() => document.fonts.ready)
  const click = (sel) => page.locator(sel).first().click()
  async function check(view, axe = true) {
    view = language + ' ' + view
    if (axe) {
      const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
      for (const v of audit.violations)
        problems.push([view, v.id, v.nodes[0].target, v.nodes[0].failureSummary])
      views++
    }
    for (const width of widths) {
      await page.setViewportSize({ width, height: width <= 360 ? 610 : width <= 760 ? 812 : 860 })
      const failed = await page.evaluate(() => {
        const issues = []
        if (document.documentElement.scrollWidth > innerWidth + 1)
          issues.push('page width ' + document.documentElement.scrollWidth)
        const controls = document.querySelectorAll(
          document.querySelector('dialog[open]')
            ? 'dialog[open] button,dialog[open] a'
            : 'button,a,input,select',
        )
        for (const node of controls) {
          const r = node.getBoundingClientRect()
          if (r.width < 1 || node.closest('.scroll,.inList')) continue
          if (
            r.x < -1 ||
            r.right > innerWidth + 1 ||
            (node.matches('button,a') && node.scrollWidth > node.clientWidth + 2)
          )
            issues.push([
              node.tagName,
              node.className,
              node.innerText.slice(0, 40),
              Math.floor(r.left),
              Math.ceil(r.right),
              node.scrollWidth,
              node.clientWidth,
            ])
        }
        return issues
      })
      if (failed.length) problems.push([view, width, failed.slice(0, 4)])
      if ([320, 390, 1280].includes(width))
        await page.screenshot({ path: dir + '/' + view.replaceAll(' ', '-') + '-' + width + '.png' })
      checks++
    }
    await page.setViewportSize({ width: 1280, height: 845 })
  }
  await check('home')
  for (const selector of ['header .offlineLink', 'footer a[download]']) {
    const [d] = await Promise.all([page.waitForEvent('download'), page.locator(selector).click()])
    assert.equal(d.suggestedFilename(), 'sheetpigeon.html')
    assert.deepEqual(readFileSync(await d.path()), readFileSync('dist/sheetpigeon.html'))
  }
  await page.evaluate(() => window.scrollTo(0, 0))
  await click('.helpBtn')
  await check('help')
  await page.keyboard.press('Escape')
  await click('.pitch .secondary')
  await page.locator('.decisionCard').waitFor()
  await check('conflicts')
  // Especially on short phones the export bar must not cover the recount.
  for (const [width, height] of [
    [360, 640],
    [375, 667],
    [375, 710],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => window.scrollTo(0, 0))
    const choices = await page.locator('.proposal button').evaluateAll((buttons) =>
      buttons.map((button) => {
        const box = button.getBoundingClientRect()
        const target = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
        return {
          value: button.querySelector('strong')?.textContent,
          visible: box.y >= 0 && box.bottom <= innerHeight && button.contains(target),
        }
      }),
    )
    assert.deepEqual(
      choices,
      ['24', '21', '23'].map((value) => ({ value, visible: true })),
      language + ' ' + width + 'x' + height + ' should show all choices without scrolling',
    )
  }
  await page.setViewportSize({ width: 1280, height: 845 })
  await click('.proposal:last-child button')
  await click('.stickyControls .primary')
  await check('export')
  await page.keyboard.press('Escape')
  await click('.tabs button:nth-child(2)')
  await check('changes')
  await click('tbody button')
  await check('decision')
  await page.keyboard.press('Escape')
  await click('.tabs button:nth-child(4)')
  await check('outstanding')
  await click('.stickyControls .quiet')
  await check('collect')
  await click('.stickyControls .quiet')
  await check('setup')
  if (language === 'en') {
    await click('.new')
    await click('dialog .secondary')
    const long = 'ExtraLongColumnWithoutSpaces'.repeat(4)
    const workbook = tables([
      {
        name: 'Stock',
        title: 'Weekly inventory',
        cols: [{ name: 'ID' }, { name: 'Store' }, { name: long }],
        data: [
          ['001', 'Harbor', 4],
          ['002', 'Maple', 3],
        ],
      },
    ])
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles({
        name: long + '.xlsx',
        mimeType: 'application/octet-stream',
        buffer: Buffer.from(workbook),
      })
    await page.getByLabel(long + ' role').selectOption('edit')
    await check('long-headings', false)
    await click('.stickyControls .primary')
    await page.locator('.inbox').waitFor()
    const a = long + ',ID,Store\r\n'
    await page
      .locator('input[type=file]')
      .last()
      .setInputFiles(
        ['7', '8'].map((n) => ({
          name: long + n + '.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from(a + n + ',001,Harbor\r\n'),
        })),
      )
    await page.locator('.inItem').nth(1).waitFor()
    await check('long-files', false)
    await click('.stickyControls .primary')
    await check('skipped')
  }
  await ctx.close()
}
try {
  for (const lang of ['en', 'zh']) await suite(lang)
  if (problems.length) console.error(JSON.stringify(problems.slice(0, 45), null, 0))
  assert.equal(problems.length, 0)
  console.log(checks, 'viewport checks and', views, 'automated accessibility audits passed.')
} finally {
  await browser.close()
  await server.close()
}
