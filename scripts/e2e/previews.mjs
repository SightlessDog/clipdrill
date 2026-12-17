// Local dev server only. Render the previews to stereo buffers and exercise their controls.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
const root = process.env.BASE_URL ?? 'http://localhost:5199/'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
  p.setDefaultTimeout(6000)
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  await p.goto(root)
  await p.locator('.hero-ctas a[href="#/lesson/draw"]').click()
  await p.locator('.compare').waitFor()
  await p.evaluate(() => localStorage.setItem('clipdrill:v1', JSON.stringify({ plan: 'lifetime', voice: false, xp: 0, done: [] })))
  await p.reload()
  const shot = async name => { if (process.env.SHOTS) await p.screenshot({path: process.env.SHOTS+'/'+name+'.png'}) }
  const ids = await p.evaluate(async () => {
    const { LESSONS } = await import('/src/lessons.ts')
    const { previewCue } = await import('/src/lessons/preview.ts')
    return LESSONS.map(l => l.id).filter(previewCue)
  })
  assert.equal(ids.length, 9)
  for (const id of ids) {
    await p.goto(root+'#/lesson/'+id)
    const buttons = p.locator('.compare button')
    await buttons.first().waitFor()
    const progress = () => p.evaluate(() => localStorage.getItem('clipdrill:v1'))
    const saved = await progress()
    await buttons.first().click()
    await buttons.last().click()
    assert.equal(await buttons.first().getAttribute('aria-pressed'), 'false')
    assert.equal(await buttons.last().getAttribute('aria-pressed'), 'true')
    if (id === 'draw' || id === 'sidechain') await shot(id+'-preview')
    await buttons.last().click()
    assert.equal(await buttons.last().getAttribute('aria-pressed'), 'false')
    assert.equal(await progress(), saved)
    const levels = await p.evaluate(async id => {
      const { preview } = await import('/src/lessons/preview.ts')
      const { lessonById } = await import('/src/lessons.ts')
      const { render } = await import('/src/daw/audio.ts')
      const buffers = []
      for (const after of [false,true]) buffers.push(await render(preview(lessonById(id), after), 2))
      const [a,b] = buffers.map(buf => [buf.getChannelData(0),buf.getChannelData(1)])
      let x = 0, y = 0, delta = 0
      for (const ch of [0,1]) for (let i=0;i<a[ch].length;i++) {
        x += a[ch][i]**2
        y += b[ch][i]**2
        delta += (a[ch][i]-b[ch][i])**2
      }
      return [x,y,delta].map(v => Math.sqrt(v/(2*a[0].length)))
    },id)
    assert.ok(levels.every(v => Number.isFinite(v) && v > 0.00001), id+' '+levels)
    console.log(id, levels.map(v => v.toFixed(4)).join(' '))
  }
  await p.goto(root+'#/lesson/launch')
  await p.locator('.ring').first().waitFor()
  await shot('launch-new')
  for (const id of ['launch-0-0','launch-1-0','scene-1','stop-all']) await p.locator('[data-t="'+id+'"]').first().click()
  await p.locator('.complete a[href="#/lesson/draw"]').click()
  await p.locator('.compare').waitFor()
  await p.locator('.compare button').first().click()
  await p.keyboard.press('b')
  await p.locator('.task-text').filter({ hasText: 'Draw a kick' }).waitFor()
  assert.equal(await p.locator('.compare button').first().getAttribute('aria-pressed'), 'false')
  for (const lang of ['Deutsch','Español']) {
    await p.locator('.lang button[title="'+lang+'"]').click()
    await shot('draw-'+lang)
    assert.doesNotMatch(await p.locator('.compare').innerText(),/Before|After/)
  }
  assert.deepEqual(errors, [])
} finally { await browser.close() }
