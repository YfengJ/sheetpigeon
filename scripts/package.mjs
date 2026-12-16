import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { build } from 'vite'
import assert from 'node:assert/strict'
import { exampleFiles } from '../src/demo.ts'
import { existingCopies } from './copies.mjs'

const read = (name) => readFileSync(name, 'utf8')
const write = (name, value) => writeFileSync('dist/' + name, value)
const pkg = JSON.parse(read('package.json'))
const hash = (s) => "'sha256-" + createHash('sha256').update(s).digest('base64') + "'"
let notices = read('LICENSE')
for (const dep of [...Object.keys(pkg.dependencies), 'xmlchars']) {
  const path = 'node_modules/' + dep + '/'
  // saxes 6's npm package omits LICENSE. Both files are from its published
  // gitHead, lddubeau/saxes@211fa0ebec9b628affc09219199639887174bfc3.
  const license =
    dep === 'saxes'
      ? read('docs/licenses/saxes-LICENSE') + '\n' + read('docs/licenses/saxes-AUTHORS')
      : read(path + 'LICENSE')
  notices += '\n\n' + dep + ' ' + JSON.parse(read(path + 'package.json')).version + '\n' + license
}

assert.equal(read('src/pigeon.svg'), read('dist/pigeon.svg'), 'Brand and favicon mismatch')
const html = read('dist/index.html')
const stylesheet = html.match(/<link rel="stylesheet"[^>]*href="(.+?)"[^>]*>/)
const scriptTag = html.match(/<script type="module"[^>]*src="(.+?)"><\/script>/)
assert(stylesheet && scriptTag, 'Unexpected Vite output')
const css = read('dist/' + stylesheet[1]).replace(/\r\n?/g, '\n')
const js = read('dist/' + scriptTag[1]).replace(/\r\n?/g, '\n')
assert(!css.match(/url\(["']?(?!data:)[^"')]+\)/), 'Found an external asset')
assert(!/<\/script/i.test(js) && !/<\/style/i.test(css))
const favicon = 'data:image/svg+xml;base64,' + readFileSync('dist/pigeon.svg').toString('base64')
const head = (portable) => {
  const policy = [
    "default-src 'none'",
    "base-uri 'none'",
    "connect-src 'none'",
    "form-action 'none'",
    "object-src 'none'",
    'worker-src blob: data:',
    'img-src ' + (portable ? '' : "'self' ") + 'data: blob:',
    'font-src data:',
    'script-src ' + (portable ? hash(js) : "'self'"),
    'style-src ' + (portable ? hash(css) : "'self'"),
  ].join('; ')
  return '<head>\n    <meta http-equiv="Content-Security-Policy" content="' + policy + '">'
}
const portable = html
  .replace(stylesheet[0], () => '<style>' + css + '</style>')
  .replace(scriptTag[0], () => '<script type="module">' + js + '</script>')
  .replace('./pigeon.svg', favicon)
  .replace('<head>', head(true))
  .replace(
    '</body>',
    () => '<pre hidden>' + notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;') + '</pre></body>',
  )
write('sheetpigeon.html', portable)
write('index.html', html.replace('<head>', head(false)))
write('licenses.txt', notices)
write('.nojekyll', '')
console.log('Offline application ' + (Buffer.byteLength(portable) / 1024).toFixed(1) + ' KiB')
for (const lang of ['en', 'zh']) {
  write('SheetPigeon-' + lang + '.zip', exampleFiles(lang))
  write('SheetPigeon-copies-' + lang + '.zip', existingCopies(lang))
}

// One Node module, with only built-in imports. No package installation needed.
mkdirSync('dist', { recursive: true })
const bundle = await build({
  configFile: false,
  publicDir: false,
  define: { __VERSION__: JSON.stringify(pkg.version) },
  build: {
    lib: { entry: 'src/cli.ts', formats: ['es'], fileName: () => 'sheetpigeon.mjs' },
    target: 'node22',
    emptyOutDir: false,
    minify: false,
    rolldownOptions: {
      platform: 'node',
      external: /^node:/,
      output: {
        banner:
          '#!/usr/bin/env node\n' +
          notices
            .split('\n')
            .map((line) => '// ' + line)
            .join('\n') +
          '\n',
      },
    },
  },
})
const cli = read('dist/sheetpigeon.mjs')
assert(!cli.includes(process.cwd()), 'Local path in release')
for (const result of [bundle].flat())
  for (const chunk of result.output) {
    if (chunk.type === 'chunk')
      assert(
        [...chunk.imports, ...chunk.dynamicImports].every((id) => id.startsWith('node:')),
        'Runtime dependency in CLI',
      )
  }

const assets = [
  'sheetpigeon.html',
  'sheetpigeon.mjs',
  'SheetPigeon-en.zip',
  'SheetPigeon-zh.zip',
  'SheetPigeon-copies-en.zip',
  'SheetPigeon-copies-zh.zip',
]
write(
  'SHA256SUMS',
  assets
    .map(
      (name) =>
        createHash('sha256')
          .update(readFileSync('dist/' + name))
          .digest('hex') +
        '  ' +
        name +
        '\n',
    )
    .join(''),
)
