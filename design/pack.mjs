// Bundle the design-only review for offline use.
import { readFileSync, writeFileSync } from 'node:fs'
const file = (name) => new URL(name, import.meta.url)
const read = (name) => readFileSync(file(name), 'utf8')
const css = read('ui.css').replace(
  /url\(['"]?inter.woff2['"]?\)/g,
  'url(data:font/woff2;base64,' +
    readFileSync(file('inter.woff2')).toString('base64') +
    ')',
)
let html = read('index.html').replace(
  /<link [^>]+>\s*<link [^>]+>/,
  () => '<style>' + css + '\n' + read('voice.css') + '</style>',
)
html = html.replace(
  /<script src="([^"]+)"><\/script>/g,
  (_, src) => '<script>' + read(src) + '</script>',
)
html +=
  '\n<!--\n' +
  ['Inter-LICENSE.txt', 'Lucide-LICENSE.txt'].map(read).join('\n') +
  '\n-->\n'
writeFileSync(file('Review.html'), html)
