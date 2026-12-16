import { chromium, firefox, webkit } from 'playwright'
import { pathToFileURL } from 'node:url'
import { readFileSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { unpack, text } from '../src/core/archive.ts'
import { openBook, readGrid } from '../src/core/read.ts'
import { resume } from '../src/core/session.ts'

const name = process.argv[2] || 'chromium'
const root = mkdtempSync(join(tmpdir(), 'sheetpigeon-e2e-'))
const input = join(root, 'demo')
const first = join(root, 'review')
const cli = (args, status = 0) => {
  const run = spawnSync(process.execPath, ['dist/sheetpigeon.mjs', ...args], { encoding: 'utf8' })
  assert.equal(run.status, status, run.stderr)
  return run.stdout
}
const browser = await { chromium, webkit, firefox }[name].launch()
const ctx = await browser.newContext({
  offline: true,
  locale: 'en-US',
  acceptDownloads: true,
  viewport: { width: 1280, height: 830 },
})
const issues = []
ctx.on('request', (r) => {
  if (/^https?:/i.test(r.url())) issues.push('Network request ' + r.url())
})
const url = pathToFileURL('dist/sheetpigeon.html').href
async function open(lang = 'en') {
  const page = await ctx.newPage()
  page.setDefaultTimeout(12000)
  page.on('console', (msg) => {
    if (msg.type() === 'error') issues.push(msg.text().slice(0, 260))
  })
  page.on('pageerror', (e) => issues.push(e.message))
  await page.goto(url + '#' + lang)
  const button = (text) => page.getByRole('button', { name: text, exact: typeof text === 'string' })
  // Exercise keyboard interaction in WebKit and pointer navigation elsewhere.
  const act = async (target) => {
    const control = typeof target === 'string' || target instanceof RegExp ? button(target) : target
    await control.waitFor({ state: 'visible' })
    if (name === 'webkit') await control.press('Space')
    else await control.click()
  }
  const get = async (target) => {
    const [d] = await Promise.all([page.waitForEvent('download'), act(target)])
    const path = await d.path()
    assert.equal(await d.failure(), null)
    return readFileSync(path)
  }
  const file = (i, path) => page.locator('input[type=file]').nth(i).setInputFiles(path)
  return { page, button, act, get, file }
}
async function withDemo() {
  const { page, button, act, get } = await open()
  await act('Try sample replies')
  await button(/Use reply 2.*23/).waitFor()
  assert.equal(await page.locator('.waiting').count(), 1)
  await act(/Use reply 2.*23/)
  await act('Undo decision')
  assert.equal(await button(/Use reply 2/).getAttribute('aria-pressed'), 'false')
  await act('Redo decision')
  assert.equal(await button(/Use reply 2/).getAttribute('aria-pressed'), 'true')
  const state = resume(await get('Save project')).snapshot
  assert.equal(Object.values(state.decisions)[0], 2)
  await act(/^Changes/)
  const search = page.getByRole('searchbox')
  await search.fill('00104')
  assert.equal(await page.locator('tbody tr').count(), 2)
  await act(page.locator('tbody button').first())
  await page.getByRole('dialog').waitFor()
  await act(/Keep master/)
  await act('Done')
  await act('Undo decision')
  await act(/^Outstanding/)
  const missed = unpack(await get('Outstanding forms'))
  assert.equal(Object.keys(missed).length, 1)
  const pending = readGrid(openBook(Object.values(missed)[0]), 'Reply')
  assert.equal(pending.rows.at(-1).cells.get(2).v, '00112')
  await act('Export results')
  await page.getByRole('dialog').waitFor()
  const parts = unpack(await get(/^Merged file \+/))
  const [merged, audit] = Object.values(parts)
  assert.equal(openBook(audit).tabs.length, 4)
  await page.close()
  return merged
}
async function withProject() {
  const { page, act, file, get } = await open('zh')
  await file(0, join(first, 'review.pigeon'))
  await act('核对改动')
  await act(/采用回表 2.*23/)
  await act('返回收表')
  await act('修改设置')
  await page.getByLabel('数据末行').fill('15')
  await act('应用范围')
  await page.locator('.fieldRow').first().waitFor()
  await act('取消修改')
  const kept = resume(await get('保存项目'))
  assert.equal(kept.snapshot.report.received, 11)
  assert.equal(kept.snapshot.catalog.end, 17)
  assert.equal(Object.values(kept.snapshot.decisions)[0], 2)
  await act('核对改动')
  await act('导出结果')
  await page.getByRole('dialog').waitFor()
  const merged = await get(/^仅下载合并总表/)
  await page.close()
  return merged
}
async function withOwnFile() {
  const { page, act, file, get, button } = await open()
  await file(0, {
    name: 'bad.xlsx',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('Not a workbook'),
  })
  await page.getByRole('dialog').waitFor()
  await act('Got it')
  await file(0, join(input, 'Weekly stocktake.xlsx'))
  await page.getByLabel('Counted role').waitFor()
  const uploadedPlan = page.getByLabel('Saved plan')
  await uploadedPlan.setInputFiles(join(input, 'sheetpigeon.json'))
  await page.getByText(/Column settings loaded/).waitFor()
  assert.equal(await page.getByLabel('Counted role').inputValue(), 'edit')
  assert.equal(await page.getByLabel('Counted type').inputValue(), 'count')
  await page.getByLabel('Counted role').selectOption('omit')
  await page.getByLabel('Counted role').selectOption('edit')
  assert.ok(await page.getByLabel('Counted required').isChecked())
  await act(page.getByLabel('Counted required'))
  assert.equal(await page.getByLabel('Stock ID role').inputValue(), 'key')
  assert.equal(await page.getByLabel('Buyer notes role').inputValue(), 'omit')
  for (const [field, role] of Object.entries({
    Product: 'show',
    Expected: 'show',
    Counted: 'edit',
    Note: 'edit',
  }))
    await page.getByLabel(field + ' role', { exact: true }).selectOption(role)
  await page.getByLabel('Counted type').selectOption('count')
  await act(page.getByLabel('Counted required'))
  await page.getByLabel('Note type').selectOption('text')
  await act('Continue to collection')
  await page.getByLabel('Preview group').waitFor()
  const plan = JSON.parse(text(await get('Plan JSON')))
  assert.equal(plan.edit[0].required, true)
  assert.deepEqual(plan.show, ['Product', 'Expected'])
  const forms = unpack(await get(/^Download all forms/))
  assert.equal(Object.keys(forms).length, 3)
  for (const [name, book] of Object.entries(forms)) {
    const whole = Object.values(unpack(book)).map(text).join('')
    assert.doesNotMatch(whole, /PRIVATE-|Buyer notes|private\.pigeon/)
    assert.equal(whole.includes('Lakeside'), name.includes('Lakeside'))
  }
  const zip = join(root, 'files.zip')
  const { pack } = await import('../src/core/archive.ts')
  const sample = unpack(readFileSync('dist/SheetPigeon-en.zip'))
  writeFileSync(
    zip,
    pack(Object.fromEntries(Object.entries(sample).filter(([n]) => n.startsWith('replies/')))),
  )
  await file(1, zip)
  await page.locator('.inItem').nth(3).waitFor()
  await file(1, {
    name: 'corrupt.xlsx',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('bad'),
  })
  await page.getByText('corrupt.xlsx', { exact: true }).waitFor()
  await act('Review changes')
  await act(/Use reply 2.*23/)
  await act('Export results')
  await page.getByRole('dialog').waitFor()
  assert.ok(await button(/^Merged file \+/).isDisabled())
  await act(/^Check skipped items/)
  await page.locator('.resultTable').waitFor()
  assert.match(await page.locator('tbody').innerText(), /corrupt\.xlsx/)
  await act('Back to files')
  await act('Remove corrupt.xlsx')
  await act('Remove reply')
  await page.getByText('corrupt.xlsx', { exact: true }).waitFor({ state: 'hidden' })
  await act('Review changes')
  await act('Export results')
  await page.getByRole('dialog').waitFor()
  const merged = await get(/^Merged workbook only/)
  await page.close()
  return merged
}
async function existingCopies() {
  // Use Chinese data in the English UI to exercise Unicode throughout both paths.
  const { page, act, file, get } = await open()
  const sample = unpack(readFileSync('dist/SheetPigeon-copies-zh.zip'))
  const upload = (path) => ({
    name: path.split('/').at(-1),
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(sample[path]),
  })
  await file(0, upload('master.xlsx'))
  await page.getByLabel('Saved plan').setInputFiles(upload('sheetpigeon.json'))
  await page.getByText(/Column settings loaded/).waitFor()
  assert.equal(await page.getByLabel('园区 role').inputValue(), 'key')
  assert.equal(await page.getByLabel('资产号 role').inputValue(), 'key')
  await act('Continue to collection')
  await page.getByLabel('Preview group').waitFor()
  await file(1, [upload('replies/north.xlsx'), upload('replies/south.csv')])
  await page.locator('.inItem').nth(1).waitFor()
  const saved = resume(await get('Save project'))
  assert.equal(saved.snapshot.report.pending.length, 1)
  assert.deepEqual(saved.snapshot.report.pending[0].fields, ['核对日期'])
  await file(1, upload('late.csv'))
  await page.locator('.inItem').nth(2).waitFor()
  await act('Review changes')
  await act('Export results')
  await page.getByRole('dialog').waitFor()
  const copy = await get(/^Merged workbook only/)
  const rows = readGrid(openBook(copy), '设备归还').rows.filter((r) => r.n > 5)
  assert.deepEqual(
    rows.map((r) => r.cells.get(5).v),
    [2, 0, 1, 1],
  )
  assert.equal(rows[3].cells.get(6).v, Date.UTC(2026, 5, 14) / 86400000 + 25569)
  await page.close()
}

async function plainCSV() {
  const { page, act, file, get } = await open()
  await file(0, join(input, 'Weekly stocktake.xlsx'))
  await act(/^Existing copies/)
  await page.getByLabel('Counted role').selectOption('edit')
  await page.getByLabel('Counted type').selectOption('count')
  await act('Continue to collection')
  await page.getByLabel('Preview group').waitFor()
  const csv = {
    name: 'read.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Counted,Stock ID\r\n0,00101\r\n-9,00102\r\n'),
  }
  await file(1, csv)
  await page.locator('.inItem').first().waitFor()
  await act('Review changes')
  await page.getByText('Does not match the column type').waitFor()
  await act('Export results')
  await page.getByRole('dialog').waitFor()
  await act(page.getByRole('dialog').getByRole('checkbox'))
  const merged = await get(/^Merged workbook only/)
  const rows = readGrid(openBook(merged), 'Inventory').rows
  assert.equal(rows[3].cells.get(6).v, 0)
  assert.equal(rows[4].cells.get(6).v, null)
  await page.close()
}
try {
  cli(['example', '--out', input])
  cli(['merge', join(input, 'collection.pigeon'), join(input, 'replies'), '--out', first], 2)
  assert.equal(existsSync(join(first, 'merged.xlsx')), false)
  const picks = JSON.parse(readFileSync(join(first, 'picks.json'), 'utf8'))
  const id = Object.keys(picks)[0]
  const choices = join(root, 'chosen.json')
  writeFileSync(choices, JSON.stringify({ [id]: 2 }))
  cli(['merge', join(first, 'review.pigeon'), '--out', join(root, 'result'), '--picks', choices])
  const reference = readFileSync(join(root, 'result', 'merged.xlsx'))
  const rows = readGrid(openBook(reference), 'Inventory').rows.filter((r) => r.n > 5)
  assert.deepEqual(
    rows.map((r) => r.cells.get(6).v),
    [23, 33, 80, 0, 6, 26, 28, 16, 19, 30, 22, null],
  )
  for (const fn of [withDemo, withProject, withOwnFile]) {
    const merged = await fn()
    assert.ok(reference.equals(merged), fn.name + ' differed from CLI output')
    console.log(name, fn.name, 'identical to CLI')
  }
  await plainCSV()
  await existingCopies()
  console.log(name, 'two campuses, UTF-16 CSV and a late confirmation passed')
  assert.deepEqual(issues, [])
  console.log(name, 'offline workflow and CSV warnings passed. Zero HTTP requests.')
} finally {
  await browser.close()
  rmSync(root, { recursive: true, force: true })
}
