import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync(new URL('evidence/', import.meta.url), {recursive:true})
const browser = await chromium.launch({
  args: ['--disable-gpu', '--disable-webgl'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.setDefaultTimeout(2800)
let errors = []
page.on('pageerror', (e) => {
  console.log(e)
  errors.push(e)
})
await page.goto(new URL(process.argv[2] || 'index.html', import.meta.url).href)
const click = (a) => page.click('[data-action="' + a + '"]'),
  snap = async (name) => {
    await page.waitForTimeout(260)
    await page.screenshot({ path: 'design/evidence/' + name + '.png' })
  },
  ev = (s) => page.evaluate(s)
await snap('first')
console.log(
  await ev(
    '[document.body.scrollWidth,...["#side","#media","#tracks","#lanes"].map(x=>[$(x).scrollHeight,$(x).clientHeight])]',
  ),
)
for (const [width, height] of [
  [1280, 720],
  [1440, 900],
  [1920, 1080],
]) {
  await page.setViewportSize({ width, height })
  assert(
    await ev(
      'document.body.scrollWidth<=innerWidth && document.body.scrollHeight<=innerHeight && $("#tracks").scrollWidth<=$("#tracks").clientWidth && $("#stage").clientHeight>210',
    ),
  )
  console.log(
    width,
    height,
    await ev(
      '[$("#stage").clientHeight,$("#side").scrollHeight-$("#side").clientHeight]',
    ),
  )
}
await page.setViewportSize({ width: 1280, height: 720 })
await click('src1')
await click('insert')
await click('gap')
assert(await ev('sel().insert && sel().a===384'))
await click('undo')
const handle = await page.locator('.sel .right').boundingBox()
await page.mouse.move(handle.x + 3, handle.y + 6)
await page.mouse.down()
await page.mouse.move(handle.x - 26, handle.y + 6, { steps: 5 })
await page.mouse.up()
assert(await ev('sel().b<432&&sel().b>380'))
await click('undo')
assert(await ev('sel().b===432'))
await click('play')
await page.waitForTimeout(300)
await click('play')
assert(await ev('p.f>296'))
await page.keyboard.press('ArrowRight')
await click('adjust')
await click('before')
assert(await ev('before'))
await click('before')
await page.locator('[data-prop=Saturation]').press('ArrowLeft')
assert(await ev('sel().Saturation===113'))
await click('undo')
await click('tabNotes')
await page.fill('#comment', 'Cool the sky. Hold the light.')
await page.selectOption('#range', '48')
await click('post')
assert(await ev('sel().notes[0].b-sel().notes[0].a===48'))
await click('use0')
await page.waitForSelector('[data-action=accept]')
assert.equal(await page.locator('.frame').count(), 2)
await click('compare')
assert.equal(await page.locator('.frame').count(), 1)
await click('compare')
assert.equal(await page.locator('.frame').count(), 2)
await page.waitForTimeout(1250)
await snap('pair')
await click('accept')
assert(await ev('sel().take===1&&sel().notes[0].done'))
await click('undo')
assert(await ev('!sel().take&&!sel().notes[0].done'))
await click('reject')
await click('tabNotes')
const scrub = async (f) => {
  const b = await page.locator('.ruler').boundingBox()
  await page.mouse.click(b.x + ((f + 0.3) / 768) * b.width, b.y + 8)
}
await scrub(370)
await page.keyboard.press('q')
assert(await ev('sel().a===370'))
assert((await page.innerText('#side')).includes('Outside cut'))
await click('undo')
await scrub(168)
await click('library')
await click('import')
await click('sample')
await click('insert')
assert(await ev('sel().insert'))
await click('undo')
await click('mute3')
assert(await ev('p.mute[3]'))
await page.setViewportSize({ width: 1440, height: 900 })
await click('project')
await click('project1')
await snap('lotus')
assert.equal(await page.locator('.ink').count(), 1)
await click('mute1')
assert.equal(await page.locator('.ink').count(), 0)
await click('undo')
await page.click('.clip[data-id="8"]')
await page.fill('#caption', 'Hold still')
await click('text')
assert.equal(await page.innerText('.cap'), 'Hold still')
await click('ai')
await page.fill('#message', 'Cool the sky and preserve the ink')
await page.keyboard.press('Enter')
await page.waitForSelector('[data-action=accept]')
await page.waitForTimeout(1250)
await snap('vertical')
assert(
  await ev("all('.ink').length===2 && all('.ink')[0].src===all('.ink')[1].src"),
)
await click('accept')
assert(await ev("sel().take===1&&current(0).n==='Hold still'"))
await click('export')
await click('proof')
await click('close')
assert.equal(errors.length, 0)
console.log('Original workflows PASS')
assert(await ev('sel().take===1'))
await page.locator('[data-chat=expand]').click()
await snap('expanded')
assert(await ev("document.body.classList.contains('chatFocus')"))
await page.keyboard.press('Escape')
assert(await ev("!document.body.classList.contains('chatFocus')"))
const send = async (text) => {
  await page.fill('#message', text)
  await page.keyboard.press('Enter')
}
await send('Lower saturation by 15')
assert(await ev('sel().Saturation===114 && compare'))
await click('accept')
assert(await ev('sel().Saturation===99'))
await click('undo')
assert(await ev('sel().Saturation===114'))
await click('reject')
await send('How long is this clip?')
assert.match(await page.innerText('#thread'), /192 frames/)
await send('Raise contrast by 10')
await scrub(370)
await page.keyboard.press('q')
assert(await ev('sel().a===370'))
assert.equal(await page.locator('[data-action=accept]').count(), 0)
assert.match(await page.innerText('#thread'), /Out of date/)
await click('undo')
await click('reject')
await click('project')
await click('project0')
assert(!(await page.innerText('#thread')).includes('preserve the ink'))
await click('toggleChat')
assert.equal(await page.locator('#chat').isVisible(), false)
await click('toggleChat')
await page.reload()
const dispatch = async (cmd) =>
  page.evaluate(
    (cmd) => SpliceNote.dispatch({ base: SpliceNote.read().base, ...cmd }),
    cmd,
  )
const read = () => dispatch({ op: 'read' })
assert.equal((await read()).selected, 2)
await assert.rejects(dispatch({ op: 'select', id: 888 }))
await assert.rejects(dispatch({ op: 'accept' }))
await assert.rejects(
  dispatch({ op: 'propose', plan: { kind: 'grade', values: { Gain: 500 } } }),
)
await assert.rejects(dispatch({ op: 'ask', text: 'Cool the sky', base: 'old' }))
await dispatch({ op: 'seek', frame: 300 })
await dispatch({ op: 'note', text: 'API test', frames: 12 })
assert.equal((await read()).clips[2].notes[0].in, 300)
const resp = await dispatch({
  op: 'propose',
  plan: { kind: 'grade', values: { Exposure: 20 } },
})
await dispatch({ op: 'compare', id: resp.clips[2].proposals[0].id })
assert.equal(await page.locator('.frame').count(), 2)
await click('accept')
assert.equal((await read()).clips[2].grade.Exposure, 20)
await click('undo')
await click('reject')
await page.click('#connection')
await page.fill('#apiUrl', 'https://example.invalid/chat')
await page.click('[data-chat=link]')
assert.match(await page.innerText('#apiError'), /loopback/)
await page.fill('#apiUrl', 'http://127.0.0.1:8765/chat')
await page.click('[data-chat=link]')
let calls = 0,
  received
await page.route('http://127.0.0.1:8765/chat', async (route) => {
  const req = route.request()
  if (req.method() === 'OPTIONS')
    return route.fulfill({
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'content-type',
      },
    })
  const body = req.postDataJSON()
  received = body
  ++calls
  const json = {
    base: calls === 2 ? 'stale' : body.base,
    reply: 'Test response <b>text</b>',
    plan:
      calls === 3
        ? { kind: 'delete' }
        : { kind: 'grade', values: { Contrast: 130 } },
  }
  await route.fulfill({ json, headers: { 'Access-Control-Allow-Origin': '*' } })
})
await send('Can you improve contrast?')
await page.waitForSelector('[data-action=accept]')
assert.equal(received.clip.id, 2)
assert.equal(received.messages.at(-1).content, 'Can you improve contrast?')
assert(!JSON.stringify(received).includes('data:image'))
assert.equal((await read()).clips[2].grade.Contrast, 106)
assert.match(await page.innerText('#thread'), /<b>text<\/b>/)
await click('accept')
assert.equal((await read()).clips[2].grade.Contrast, 130)
await send('Stale response')
await page.getByText(/Wrong clip revision/).waitFor()
await send('Invalid operation')
await page.getByText(/Unrecognized proposal/).waitFor()
assert.equal(calls, 3)
assert.equal(await page.locator('[data-action=accept]').count(), 0)
assert.equal(errors.length, 0)

const beforeUndo = (await read()).base
await dispatch({ op: 'undo' })
await dispatch({ op: 'redo' })
await assert.rejects(dispatch({ op: 'seek', frame: 5, base: beforeUndo }))
await dispatch({ op: 'visibility', track: 1, enabled: false })
assert.equal((await read()).tracks[1].disabled, true)
await dispatch({ op: 'select', id: 6 })
await dispatch({ op: 'caption', text: 'Fresh test caption' })
assert.equal((await read()).clips[6].label, 'Fresh test caption')
await dispatch({ op: 'sequence', index: 1 })
await dispatch({ op: 'seek', frame: 301 })
await dispatch({ op: 'trim', edge: 'start' })
assert.equal((await read()).clips[2].in, 301)
await dispatch({ op: 'undo' })
assert.equal((await read()).clips[2].in, 240)
await dispatch({ op: 'seek', frame: 174 })
await dispatch({ op: 'overlay', source: 1 })
assert.equal((await read()).clips.at(-1).in, 174)
await dispatch({ op: 'property', key: 'Opacity', value: 35 })
assert.equal((await read()).clips.at(-1).opacity, 35)
await assert.rejects(dispatch({ op: 'property', key: 'Opacity', value: 240 }))
assert.equal(errors.length, 0)
console.log('Chat, API, explicit review, stale rejection PASS')
await browser.close()
