// Rebuild the social preview with the app's own pigeon artwork and local fonts.
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser = await chromium.launch()
const url = pathToFileURL('dist/sheetpigeon.html').href
try {
  await mkdir('docs', { recursive: true })
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  })
  await page.goto(url + '#en')
  const { style, brand, art, safety } = await page.evaluate(() => ({
    style: document.querySelector('style').textContent,
    brand: document.querySelector('.brand').outerHTML,
    art: document.querySelector('.art').outerHTML,
    safety: document.querySelector('.safety svg').outerHTML,
  }))
  const poster = await browser.newPage({ offline: true, viewport: { width: 1280, height: 640 } })
  await poster.setContent(`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <style>${style}
    body{background:#fafbf6;color:#102f27}
    main{height:640px;padding:0 52px 0 62px;display:grid;align-items:center;grid-template-columns:602px 554px;gap:6px}
    .brand{font-size:35px;gap:13px;margin-bottom:46px}
    .brand img{width:52px}
    h1{font-size:64px;line-height:1.13;letter-spacing:-.068em;font-weight:790}
    h1 span{color:#09744f}
    p{font-weight:510;font-size:23px;color:#425d53;line-height:1.5;margin:28px 0 42px;max-width:552px;letter-spacing:-.014em}
    .safety{gap:10px;font-size:19px;font-weight:690;margin:0}
    .safety svg{width:23px;height:23px}
    .safety i{width:4px;height:4px;background:#639e81;border-radius:50%;margin:0 4px}
    .stamp{bottom:0;font-size:18px;padding:14px 21px;gap:14px}
    .art{margin-top:10px}
    </style></head><body><main>
      <section>${brand}
      <h1>Split Excel by team.<br/><span>Merge the replies.</span></h1>
      <p>Match rows by ID, review conflicting edits and keep your original formulas.</p>
      <div class="safety">${safety}Works offline <i></i> No uploads <i></i> Browser + CLI</div>
      </section>${art}
    </main></body></html>`)
  await poster.evaluate(() => document.fonts.ready)
  assert.equal(await poster.locator('h1').evaluate((e) => e.clientHeight <= 150), true)
  await poster.screenshot({ path: 'public/social.png' })
  for (const lang of ['en', 'zh']) {
    const sample = await browser.newPage({ offline: true, viewport: { width: 1280, height: 780 } })
    await sample.goto(url + '#demo-' + lang)
    await sample.locator('.decisionCard').waitFor()
    await sample.evaluate(() => document.fonts.ready)
    await sample.screenshot({ path: 'docs/review-' + lang + '.png' })
    await sample.close()
  }
} finally {
  await browser.close()
}
