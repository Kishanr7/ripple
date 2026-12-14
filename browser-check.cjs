// Optional integration checks against the locally served static app.
const { chromium, firefox, webkit } = require('playwright-core')
const axe = require('axe-core')
const assert = require('node:assert/strict')
const model = require('./lighting.json')
const url = 'http://127.0.0.1:' + (process.env.RIPPLE_PORT || '4831') + '/'
const ids = Object.keys(model.technologies)
const designs = Object.keys(model.designs)
const errors = []

async function pageFor(browser, options) {
  const page = await browser.newPage({ ...options, reducedMotion: 'reduce', bypassCSP: false })
  page.setDefaultTimeout(5000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', request => {
    if (!request.url().startsWith(url) && !request.url().startsWith('data:')) errors.push(request.url())
  })
  await page.goto(url)
  await page.waitForSelector('.switch')
  return page
}

async function accessibility(page) {
  await page.evaluate(axe.source)
  const violations = await page.evaluate(async () => {
    const result = await window.axe.run({ runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21aa','wcag22aa'] } })
    return result.violations.map(v => [v.id, v.nodes.map(n => n.target)])
  })
  assert.deepEqual(violations, [])
}

async function checkAccessibleNames(page) {
  await page.keyboard.press('Tab')
  for (const id of [...ids, ...designs]) {
    const button = page.locator('[aria-describedby="hint-' + id + '"]')
    const name = model.technologies[id] ??
      model.designs[id].name + ' ' + await button.locator('.status').textContent()
    const named = page.getByRole('button', { name, exact: true })
    await button.focus()
    assert.ok(await button.locator('.hint').isVisible(), id)
    assert.equal(await named.count(), 1, 'Name with visible hint: ' + id)
    await page.keyboard.press('Escape')
    assert.equal(await named.count(), 1, 'Name after dismissal: ' + id)
  }
}

async function checkHints(page) {
  const button = page.locator('.switch').nth(ids.indexOf('vacuum'))
  const hint = button.locator('.hint')
  await button.focus()
  await hint.waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await hint.isVisible(), false)
  assert.ok(await button.evaluate(el => el === document.activeElement))
  await page.keyboard.press('Tab')
  await page.locator('.switch:focus .hint').waitFor()
  await page.keyboard.press('Escape')

  // Cross the gap in small steps. The adjacent switch must not take over.
  await button.hover()
  await hint.waitFor()
  const box = await hint.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 24 })
  assert.ok(await hint.isVisible())
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  assert.equal(await page.locator('.switch[aria-pressed=true]').count(), 0)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(350) // Include the next switch's hover delay.
  assert.equal(await page.locator('.hint:visible').count(), 0)
  await page.mouse.move(0, 0)
  await button.hover()
  await hint.waitFor()
  await page.mouse.move(0, 0)
  await hint.waitFor({ state: 'hidden' })
}

async function checkTextScaling(page) {
  const sizes = () => page.evaluate(() => ['.intro p', '.switch', '.light .name', '#summary']
    .map(selector => parseFloat(getComputedStyle(document.querySelector(selector)).fontSize)))
  const normal = await sizes()
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  assert.deepEqual(await sizes(), normal.map(size => size * 2))
  for (const width of [320, 375, 768]) {
    await page.setViewportSize({ width, height: 812 })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Horizontal overflow with double text at ' + width)
    const clipped = await page.locator('.switch, .light, nav button').evaluateAll(elements =>
      elements.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.innerText))
    assert.deepEqual(clipped, [], 'Clipped labels with double text at ' + width + ': ' + clipped)
  }
  await page.evaluate(() => document.documentElement.style.removeProperty('font-size'))
  await page.setViewportSize({ width: 375, height: 812 })
}

async function checkColors(page) {
  // Literal UI colors belong in the root palette, including hover and narrow-screen rules.
  const literals = await page.evaluate(async () => {
    const css = await (await fetch('./style.css')).text()
    return css.replace(/:root\s*\{[^}]*\}/g, '').match(/#[\da-f]{3,8}\b|\b(?:rgb|hsl)a?\(/gi) ?? []
  })
  assert.deepEqual(literals, [])
}

async function desktop(browser) {
  const page = await pageFor(browser, { viewport: { width: 1366, height: 768 } })
  assert.equal(await page.locator('#parts button').count(), 2)
  assert.equal(await page.locator('#lights button').count(), 7)
  assert.equal(await page.locator('.switch').count(), ids.length)
  await accessibility(page)
  await checkColors(page)
  await checkAccessibleNames(page)
  await checkHints(page)
  const toggle = id => page.locator('.switch').nth(ids.indexOf(id))
  for (const id of ids) {
    const button = toggle(id)
    await button.focus()
    await page.keyboard.press('Space')
    assert.equal(await button.getAttribute('aria-pressed'), 'true')
    assert.equal(new URL(page.url()).searchParams.get('off'), id)
    assert.equal(await button.locator('.hint').textContent(), model.hints[id])
    await page.keyboard.press('Enter')
    assert.equal(await button.getAttribute('aria-pressed'), 'false')
  }
  await toggle('gas').click()
  assert.match(await page.textContent('#summary'), /^No designs broke\./)
  await page.click('#light-bulb')
  assert.match(await page.textContent('#reason'), /Using Vacuum bulbs instead of Bulb gas fill/)
  await page.goBack()
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await page.goForward()
  assert.equal(await page.getAttribute('#light-bulb','data-state'), 'saved')
  await page.click('#reset')
  await toggle('mercury').click()
  await toggle('blue').click()
  assert.equal(await page.getAttribute('#light-lcd','data-state'), 'saved')
  assert.equal(await page.isVisible('#boundary'), false)
  await page.click('#light-lcd')
  assert.match(await page.textContent('#reason'), /UV phosphor LED/)
  await page.keyboard.press('Escape')
  await page.click('#help')
  await page.mouse.click(15, 70)
  assert.equal(await page.locator('dialog[open]').count(), 0)
  await page.goto(url + '?off=glass,,glass,unknown&other=omit#fragment')
  await page.waitForSelector('#light-lcd[data-state=saved]')
  await page.click('#light-lcd')
  assert.equal(await page.textContent('#reason'), 'Using Plastic plates instead of Sealed glass.')
  await page.keyboard.press('Escape')
  // Avoid writing to the machine's clipboard during automated tests.
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async text => { window.copied = text } }, configurable: true
  }))
  await page.click('#share')
  const copied = await page.evaluate(() => window.copied)
  const site = 'https://kishanr7.github.io/ripple/'
  assert.ok(copied.endsWith(' ' + site + '?off=glass'), copied)
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }))
  await page.click('#share')
  const message = await page.inputValue('#manual input')
  assert.equal(message, copied)
  assert.ok(message.endsWith(' ' + site + '?off=glass'), message)
  await page.goto(url + new URL(message.split(' ').at(-1)).search)
  await page.waitForSelector('#light-lcd[data-state=saved]')
  assert.equal(await page.locator('#lights [data-state=failed]').count(), 3)
  await toggle('phosphors').click()
  await page.click('#light-lcd')
  assert.deepEqual((await page.textContent('#reason')).split('\n'), [
    'Using RGB light instead of Phosphor LED.',
    'Using Plastic plates instead of Sealed glass.'
  ])
  await page.keyboard.press('Escape')
  await toggle('phosphors').click()
  await page.route('**/lighting.json', route => route.fulfill({ status: 503, body: 'offline' }))
  await page.reload()
  assert.match(await page.textContent('#loading p'), /couldn’t load/)
  await page.unroute('**/lighting.json')
  const broken = structuredClone(model)
  broken.designs.tube.all[0].sources = []
  await page.route('**/lighting.json', route => route.fulfill({ json: broken }))
  await page.reload()
  assert.match(await page.textContent('#loading p'), /couldn’t load/)
  assert.equal(await page.isVisible('main'), false)
  await page.unroute('**/lighting.json')
  await page.click('#loading a:first-of-type')
  await page.waitForSelector('#light-lcd[data-state=saved]')
  await page.close()
}

function expectedSources(id) {
  const spec = model.capabilities[id] || model.designs[id]
  if (!spec) return []
  return (spec.any || spec.all).flatMap(edge => [
    ...edge.sources.map(key => model.sources[key].url), ...expectedSources(edge.id)
  ])
}

async function mobile(browser) {
  const page = await pageFor(browser, { viewport: { width: 375, height: 812 },
    isMobile: browser.browserType() !== firefox, hasTouch: true })
  await checkTextScaling(page)
  for (const width of [320, 360, 390, 414, 768, 1024, 1100, 1440, 375]) {
    await page.setViewportSize({ width, height: 812 })
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth), 'Overflow at ' + width)
  }
  await page.tap('#try')
  assert.equal(await page.locator('#lights [data-state=failed]').count(), 1)
  assert.match(await page.textContent('#summary'), /1 of 7/)
  assert.equal(await page.getAttribute('#light-tube','data-state'), 'failed')
  assert.equal(await page.getAttribute('#light-bulb','data-state'), 'saved')
  await accessibility(page)
  await page.tap('#try')
  assert.match(await page.textContent('#reason'), /Tungsten wire/)
  await page.tap('#evidence .close')
  await page.locator('.switch').nth(ids.indexOf('coil')).tap()
  await page.locator('.switch').nth(ids.indexOf('phosphors')).tap()
  assert.equal(await page.getAttribute('#light-lcd','data-state'), 'saved')
  await page.locator('.switch').nth(ids.indexOf('blue')).tap()
  assert.equal(await page.locator('.switch .hint:visible').textContent(), model.hints.blue)
  assert.equal(await page.getAttribute('#light-lcd','data-state'), 'failed')
  await page.evaluate(() => window.scrollTo(0,0))
  const box = await page.locator('#boundary').boundingBox()
  assert.ok(box && box.y + box.height <= 812)
  assert.match(await page.textContent('#boundary'), /The evidence ends here/)
  for (const selector of ['#help','#reset','#try','#start']) {
    // Firefox can lose precision when Playwright subtracts viewport coordinates.
    const height = await page.locator(selector).evaluate(el => el.getBoundingClientRect().height)
    assert.ok(height >= 44, `${selector} is ${height}px tall, expected at least 44px`)
  }
  for (const id of designs) {
    await page.tap('#light-' + id)
    assert.equal(await page.textContent('#result-hint'), model.hints[id])
    assert.ok(await page.locator('#evidence').evaluate(el => el.scrollWidth <= el.clientWidth))
    const links = await page.locator('#chain a').evaluateAll(a => a.map(n => n.getAttribute('href')))
    assert.deepEqual(links.sort(), expectedSources(id).sort())
    if (id === 'lcd') {
      assert.equal(await page.isVisible('#detail-limit'), true)
      await accessibility(page)
    }
    await page.tap('#evidence .close')
  }
  await page.tap('#reset')
  assert.equal(await page.locator('#lights [data-state=working]').count(), 7)
  assert.equal(await page.isVisible('#boundary'), false)
  await page.close()
}

async function run() {
  const channel = process.env.RIPPLE_BROWSER || 'chrome'
  const type = { firefox, webkit, chromium }[channel]
  const browser = type ? await type.launch() : await chromium.launch({ channel })
  try {
    await desktop(browser)
    await mobile(browser)
    assert.deepEqual(errors, [])
    console.log(channel + ' passed desktop, mobile, evidence, navigation, recovery and automated accessibility checks')
  } finally {
    await browser.close()
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
