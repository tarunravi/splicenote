// Verify one local note, its T3 draft and the exact conversation passed to each adapter model.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { once } from 'node:events'
const browser = await chromium.launch({
  args: ['--disable-gpu', '--disable-webgl'],
})
const seen = [],
  failures = []
const models = [
  { instanceId: 'test-one', model: 'a', label: 'Test A' },
  { instanceId: 'test-two', model: 'b', label: 'Test B' },
]
const server = createServer(async (req, res) => {
  if (req.url !== '/review' || req.headers.origin !== 'null')
    return res.writeHead(403).end()
  res.setHeader('Access-Control-Allow-Origin', 'null')
  if (req.method === 'OPTIONS')
    return res
      .writeHead(204, {
        'Access-Control-Allow-Headers': 'content-type',
        'Access-Control-Allow-Methods': 'POST',
      })
      .end()
  if (req.method !== 'POST') return res.writeHead(405).end()
  let raw = ''
  for await (const c of req) raw += c
  const input = JSON.parse(raw)
  seen.push(input)
  const reply =
    input.op === 'models'
      ? { models }
      : {
          base: input.base,
          reply: 'Reply from ' + input.modelSelection.model,
          plan: { kind: 'grade', values: { Saturation: 90 } },
        }
  res
    .writeHead(200, { 'Content-Type': 'application/json' })
    .end(JSON.stringify(reply))
})
try {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port + '/review'
  for (const file of ['index.html', 'Review.html']) {
    seen.length = 0
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
    })
    page.setDefaultTimeout(4000)
    page.on('pageerror', (e) => failures.push(e.message))
    page.on('request', (req) => {
      if (/^https?:/.test(req.url()) && req.url() !== url)
        failures.push('Unexpected network')
    })
    await page.goto(new URL(file, import.meta.url).href)
    const click = (id) => page.click('#' + id)
    const action = (id) => page.click('[data-action="' + id + '"]')
    const chat = (id) => page.click('[data-chat="' + id + '"]')
    const cmd = (op, data = {}) =>
      page.evaluate(
        (cmd) => SpliceNote.dispatch({ ...cmd, base: SpliceNote.read().base }),
        { op, ...data },
      )
    const onceText = async (text) =>
      assert.equal(await page.getByText(text, { exact: true }).count(), 1)
    const parsed = async () =>
      JSON.parse((await page.inputValue('#transferDraft')).split('\n\n')[1])
    const draft = 'Unsent clip question'
    await page.fill('#message', draft)
    await click('voiceStart')
    await page.waitForSelector('.voice-motion')
    await page.waitForFunction(
      () => !document.querySelector('#voiceDone').disabled,
    )
    await click('voiceCancel')
    assert.equal(await page.inputValue('#message'), draft)
    await click('voiceStart')
    await page.waitForFunction(
      () => !document.querySelector('#voiceDone').disabled,
    )
    await click('voiceDone')
    assert.match(
      await page.inputValue('#message'),
      /^Unsent clip question Cool/,
    )
    assert(!seen.length)
    await page.fill('#message', draft)
    await page.selectOption('#model', '1')
    await cmd('sequence', { index: 1 })
    assert.equal(await page.inputValue('#message'), '')
    assert.equal(await page.inputValue('#model'), '0')
    await cmd('sequence', { index: 0 })
    assert.equal(await page.inputValue('#model'), '1')
    assert.equal(await page.inputValue('#message'), draft)
    await click('connection')
    await page.fill('#apiUrl', url)
    await chat('link')
    assert.equal(seen.length, 0)
    await click('listModels')
    await page.waitForFunction(
      () => document.querySelector('#model').options.length === 2,
    )
    assert.deepEqual(seen, [{ version: 1, op: 'models' }])
    await page.selectOption('#model', '1')
    const comment = 'Check the grade <still> at frame 296'
    await click('pinMode')
    await page.selectOption('#commentLength', '48')
    await page.fill('#message', comment)
    await click('send')
    assert.equal(await page.inputValue('#message'), draft)
    await onceText(comment)
    await cmd('note', { text: 'Unrelated local note', frames: 1 })
    await cmd('seek', { frame: 252 })
    await cmd('trim', { edge: 'start' })
    await chat('draftNote1')
    const prepared = await parsed()
    assert.equal(prepared.request, comment)
    assert.equal(prepared.range.sourceIn, 56)
    assert.equal(prepared.range.sourceOut, 104)
    assert.equal(prepared.range.timelineIn, 296)
    assert.equal(prepared.range.timelineOut, 344)
    assert.equal(prepared.range.offsetFromClipStart, 44)
    assert(!JSON.stringify(prepared).includes(draft))
    assert.equal(seen.length, 1)
    await action('close')
    await chat('locate1')
    assert.equal((await cmd('read')).frame, 296)
    await chat('askNote1')
    await page.getByText('Reply from b', { exact: true }).waitFor()
    await onceText(comment)
    assert.equal(seen.length, 2)
    assert.deepEqual(seen[1].modelSelection, {
      instanceId: 'test-two',
      model: 'b',
    })
    assert.equal(seen[1].clip.notes.length, 1)
    assert.deepEqual(seen[1].range, prepared.range)
    assert(!JSON.stringify(seen[1]).includes('Unrelated'))
    assert.equal(await page.inputValue('#message'), draft)
    await action('accept')
    assert.equal((await cmd('read')).clips[2].notes[1].done, true)
    assert.equal((await cmd('read')).clips[2].notes[0].done, false)
    await action('undo')
    await chat('resolve1')
    await chat('resolve1')
    await page.selectOption('#model', '0')
    await click('send')
    await page.getByText('Reply from a', { exact: true }).waitFor()
    assert.equal(seen.length, 3)
    assert.deepEqual(seen[2].modelSelection, {
      instanceId: 'test-one',
      model: 'a',
    })
    assert.deepEqual(seen[2].messages, [{ role: 'user', content: draft }])
    assert.deepEqual(seen[2].clip.notes, [])
    await cmd('seek', { frame: 360 })
    await cmd('trim', { edge: 'start' })
    assert.equal(
      await page.locator('[data-marker="1"] .stamp').isDisabled(),
      true,
    )
    assert.equal(await page.locator('[data-chat="draftNote1"]').count(), 0)
    await cmd('undo')
    await onceText(comment)
    assert.equal(await page.locator('[data-chat="draftNote1"]').count(), 1)
    // Synthetic example in Bloodshot's viewer JSON format. No renderer or image access.
    const pin = {
      kind: 'pin',
      id: 9,
      u: 0.42,
      v: 0.72,
      label: 'Review saturation here',
    }
    const review = {
      title: (await cmd('read')).clips[2].label,
      frame: 72,
      t_ns: 3000000000,
      png: 'https://invalid.example/not-loaded.png',
      annotations: [pin],
      note: '',
    }
    const importPin = (changes = {}) =>
      cmd('bloodshotPin', {
        pinId: 9,
        clipId: 2,
        review: { ...review, ...changes },
      })
    await assert.rejects(importPin({ t_ns: 1 }))
    await assert.rejects(importPin({ annotations: [{ ...pin, v: 3 }] }))
    await assert.rejects(importPin({ annotations: [pin, pin] }))
    await assert.rejects(importPin({ title: 'Different shot' }))
    await importPin()
    await importPin()
    assert.equal((await cmd('read')).frame, 312)
    assert.equal(await page.locator('#stage .reviewPin').count(), 1)
    await onceText(pin.label)
    await chat('draftNote3')
    const handoff = await parsed()
    assert.deepEqual(handoff.range.pin, { id: 9, u: 0.42, v: 0.72 })
    assert.equal(handoff.range.sourceIn, 72)
    assert(!JSON.stringify(handoff).includes('invalid.example'))
    await action('close')
    await cmd('seek', { frame: 313 })
    assert.equal(await page.locator('#stage .reviewPin').count(), 0)
    await cmd('undo')
    assert.equal(await page.locator('[data-marker="3"]').count(), 0)
    assert.equal(seen.length, 3)
    assert.deepEqual(failures, [])
    await page.close()
    console.log(
      file,
      'PASS voice draft, two models, range after trim, no auto-send, undo, handoff and Bloodshot pin',
    )
  }
} finally {
  server.close()
  server.closeAllConnections()
  await browser.close()
}
