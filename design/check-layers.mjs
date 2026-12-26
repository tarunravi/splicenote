import { chromium } from 'playwright'
import assert from 'node:assert/strict'

// Check the two review cuts independently of the full editor walkthrough.
// Proposals and the base revision are history, not the saved edit.
function edit({ base, clips, ...rest }) {
  return { ...rest, clips: clips.map(({ proposals, ...clip }) => clip) }
}

const browser = await chromium.launch({ args: ['--disable-gpu', '--disable-webgl'] })
try {
  for (const file of ['index.html', 'Review.html']) {
    for (const sequence of [0, 1]) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
      page.setDefaultTimeout(3000)
      const errors = []
      page.on('pageerror', e => errors.push(e))
      await page.goto(new URL(file, import.meta.url).href)
      const read = async () => edit(await page.evaluate(() => window.SpliceNote.read()))
      const click = action => page.click('[data-action="' + action + '"]')
      if (sequence) {
        await click('project')
        await click('project1')
      }
      const before = await read()
      const expected = structuredClone(before)
      const shot = expected.clips.find(x => x.id === expected.selected)
      assert.equal(shot.track, 2)
      assert.equal(shot.take, 0)
      assert.equal(shot.notes.length, 1)
      assert.equal(shot.notes[0].done, false)
      for (const track of (sequence ? [0, 1, 3, 4] : [1, 3, 4])) {
        assert(before.clips.some(c => c.track === track && c.in <= before.frame && before.frame < c.out))
      }
      await page.click('[data-chat=note]')
      await page.waitForSelector('[data-action=accept]')
      assert.deepEqual(await read(), before)
      assert(await page.evaluate((vertical) => {
        const frames = [...document.querySelectorAll('#stage .frame')]
        if (frames.length !== 2) return false
        const [a,b] = frames
        const pair = selector => [a.querySelector(selector), b.querySelector(selector)]
        const [sky1,sky2] = pair('img:not(.ink)')
        const [cap1,cap2] = pair('.cap')
        const [ink1,ink2] = pair('.ink')
        return !!sky1 && !!sky2 && sky1.src !== sky2.src &&
          (vertical ? !!cap1 && !!cap2 && cap1.outerHTML === cap2.outerHTML : !cap1 && !cap2) &&
          (!vertical || (!!ink1 && !!ink2 && ink1.outerHTML === ink2.outerHTML))
      }, sequence === 1))
      await click('accept')
      shot.take = 1
      shot.notes[0].done = true
      assert.deepEqual(await read(), expected)
      await click('undo')
      assert.deepEqual(await read(), before)
      await click('reject')
      assert.deepEqual(await read(), before)
      assert.deepEqual(errors, [])
      console.log(file, before.name, 'preview, accept, undo and reject preserve other layers')
      await page.close()
    }
  }
} finally {
  await browser.close()
}
