import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const path = (file) => fileURLToPath(new URL(file, import.meta.url))
const browser = await chromium.launch({
  args: ['--disable-gpu', '--disable-webgl'],
})
try {
  const page = await browser.newPage({
    deviceScaleFactor: 2,
    reducedMotion: 'no-preference',
  })
  page.setDefaultTimeout(4000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (req) => errors.push(req.url()))
  await page.setContent(
    '<div id="host" style="width:235px"><button>Stop</button></div>',
  )
  await page.addStyleTag({ path: path('voice.css') })
  await page.addScriptTag({ path: path('voice.js') })
  await page.evaluate(() => {
    window.motion = startVoiceMotion(document.querySelector('#host'))
    window.field = document.querySelector('canvas')
    window.pixelsAbove = (cssY) => {
      const data = field
        .getContext('2d')
        .getImageData(0, 0, field.width, cssY * devicePixelRatio).data
      return data.some((val, i) => i % 4 === 3 && val > 20)
    }
  })
  await page.waitForFunction(() => field.width === 470 && field.height === 264)
  await page.evaluate(() => motion.update('Lift the sky', 0.75))
  // The region above the waveform only contains pixels during particle flight.
  await page.waitForFunction(() => pixelsAbove(52))
  await page.waitForFunction(() => !pixelsAbove(52))
  const text =
    'Cool the sky and keep the tower lights steady. Leave the drawing, captions, and <voice> alone.'
  await page.evaluate((value) => motion.update(value, null), text)
  const transcript = page.getByRole('status')
  assert.equal(await transcript.textContent(), text)
  assert.equal(await transcript.locator('voice').count(), 0)
  assert(
    await transcript.evaluate(
      (node) => node.scrollTop > 0 && node.scrollWidth === node.clientWidth,
    ),
  )
  await page.evaluate(() => {
    document.querySelector('#host').style.width = '680px'
  })
  await page.waitForFunction(() => field.width === 1360)
  await page.waitForFunction(
    () => document.querySelector('.voice-clock').textContent !== '0:00',
  )

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => motion.update('Louder', 1))
  await page.waitForFunction(() => pixelsAbove(88))
  assert.equal(await transcript.locator('.voice-arrival').count(), 0)
  const staticFrame = await page.evaluate(() => field.toDataURL())
  await page.waitForTimeout(160)
  assert(
    await page.evaluate((still) => field.toDataURL() === still, staticFrame),
  )
  await page.evaluate(() => motion.update('Quiet', 0))
  assert.equal(await page.evaluate(() => pixelsAbove(106)), false)
  await page.evaluate(() => {
    motion.destroy()
    motion.update('Too late', 0.5)
    motion.destroy()
  })
  assert.equal(await page.locator('.voice-motion').count(), 0)
  assert.equal(await page.locator('#host').textContent(), 'Stop')
  assert.deepEqual(errors, [])
  console.log(
    'Voice motion passed at 235 and 680 pixels with revised text, wrapped lines, particle flight, elapsed time, resize, reduced motion, silence and cleanup.',
  )
} finally {
  await browser.close()
}
