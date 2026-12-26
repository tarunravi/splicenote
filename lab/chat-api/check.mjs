// From the repository root run node lab/chat-api/check.mjs
// Real browser fetch from the offline design demo to a disposable JSON stub.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { chromium } from 'playwright'

const browser = await chromium.launch({
  args: ['--disable-gpu', '--disable-webgl', '--disable-background-networking'],
})
const posts = [], errors = []
const late = Promise.withResolvers()
let preflight = false
const server = createServer(async (req, res) => {
  if (req.url !== '/chat' || req.headers.origin !== 'null') return res.writeHead(403).end()
  // Only this test fixture expects a file:// origin. No data or privileged actions here.
  res.setHeader('Access-Control-Allow-Origin', 'null')
  if (req.method === 'OPTIONS') {
    preflight = true
    return res.writeHead(204, {
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'content-type',
    }).end()
  }
  if (req.method !== 'POST') return res.writeHead(405).end()
  let json = ''
  for await (const chunk of req) json += chunk
  const body = JSON.parse(json)
  const n = posts.push({ body, headers: req.headers })
  if (n === 3) await late.promise
  res.writeHead(200, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({
    base: body.base, reply: 'Review this grade',
    plan: { kind: 'grade', values: { Saturation: n === 2 ? 201 : 87 } },
  }))
})

try {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port + '/chat'
  // The local stub also refuses non-local traffic. Keep the actual request on Chromium's
  // native fetch path, since Playwright route interception can suppress CORS preflights.
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    proxy: { server: new URL(url).origin, bypass: '127.0.0.1' },
  })
  page.setDefaultTimeout(5000)
  page.on('pageerror', err => errors.push(err.message))
  page.on('request', req => {
    if (/^https?:/.test(req.url()) && req.url() !== url) errors.push('Unexpected network request')
  })
  await page.goto(new URL('../../design/Review.html', import.meta.url).href)
  const send = async text => {
    await page.fill('#message', text)
    await page.press('#message', 'Enter')
  }
  const read = () => page.evaluate(() => SpliceNote.read())
  const actions = name => page.locator('[data-action="' + name + '"]')
  await page.click('.clip[data-id="1"]')
  await send('Other clip only')
  await page.click('.clip[data-id="2"]')
  const before = await read()
  await page.click('#connection')
  await page.fill('#apiUrl', url)
  await page.click('[data-chat=link]')
  await send('Desaturate this shot')
  await actions('accept').waitFor()
  const { body, headers } = posts[0]
  assert.deepEqual(body, {
    version: 1, sequence: before.name, frame: before.frame, fps: before.fps,
    base: before.base, clip: { ...before.clips.find(c => c.id === 2), notes: [] },
    messages: [{ role: 'user', content: 'Desaturate this shot' }],
  })
  assert.equal(headers['content-type'], 'application/json')
  for (const key of ['authorization', 'cookie', 'referer']) assert.equal(headers[key], undefined)
  assert.equal(await page.locator('#stage .frame').count(), 2)
  assert.deepEqual((await read()).clips[2].grade, before.clips[2].grade)
  await actions('accept').click()
  const approved = (await read()).clips
  assert.equal(approved[2].grade.Saturation, 87)
  await send('Bad grade')
  await page.getByText(/Invalid grade/).waitFor()
  assert.deepEqual((await read()).clips, approved)
  const sent = page.waitForRequest(url)
  await send('Late reply')
  await sent
  await page.click('.clip[data-id="1"]')
  late.resolve()
  await page.getByText(/selected shot changed/i).waitFor()
  assert.deepEqual((await read()).clips, approved)
  assert.equal(await actions('accept').count(), 0)
  assert.equal(posts.length, 3)
  assert.equal(preflight, true)
  assert.deepEqual(errors, [])
  console.log('PASS 3 loopback POSTs, selected clip only, manual grade, invalid and late replies, preflight:', preflight)
} finally {
  late.resolve()
  server.close()
  server.closeAllConnections()
  await browser.close()
}
