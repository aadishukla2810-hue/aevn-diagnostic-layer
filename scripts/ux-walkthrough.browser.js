async (page) => {
  const context = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } })
  const ui = await context.newPage()
  const checks = [], errors = [], commands = []
  const root = '/Users/aadityashukla/Desktop/Diagnostic Layer/test-artifacts/ux-walkthrough-2026-10-07'
  const key = 'aevn-walkthrough-v1'
  const assert = (value, label) => { if (!value) throw new Error(label); checks.push(label) }
  let state = 'idle'
  ui.on('pageerror', error => errors.push(error.message))
  await ui.route('**/api/observer/**', async route => {
    if (route.request().method() !== 'GET' || route.request().url().includes('native-command')) commands.push(route.request().url())
    await route.fulfill({ json: { status: state, native: true, permissionGranted: true, accessibilityGranted: true } })
  })
  const step = () => ui.locator('.walkthrough-layer').getAttribute('data-step')
  const next = async () => { await ui.getByRole('button', { name: 'Next', exact: true }).click(); await ui.waitForTimeout(900) }
  const fit = async label => {
    const result = await ui.evaluate(() => {
      const card = document.querySelector('.walkthrough-card').getBoundingClientRect()
      const hole = document.querySelector('.walkthrough-spotlight')?.getBoundingClientRect()
      const overlap = hole && card.x < hole.right && card.right > hole.x && card.y < hole.bottom && card.bottom > hole.y
      return { fits: card.left >= 0 && card.top >= 0 && card.right <= innerWidth + 1 && card.bottom <= innerHeight + 1, overlap, scrollable: document.documentElement.scrollWidth > innerWidth }
    })
    assert(result.fits && !result.overlap && !result.scrollable, label)
  }
  try {
    await ui.goto('http://127.0.0.1:5174/')
    await ui.getByRole('dialog', { name: 'Welcome walkthrough' }).waitFor()
    await ui.waitForTimeout(1100)
    assert(await step() === 'context', 'First visit automatically opens the short tour')
    assert(await ui.locator('.walkthrough-count').innerText() === '1 / 3', 'Tour contains only three concept slides')
    assert(await ui.locator('.walkthrough-content button, .walkthrough-content input').count() === 0, 'Slides have no practice controls or setup forms')
    await fit('Desktop context spotlight and card do not overlap')
    await ui.screenshot({ path: `${root}/simple-desktop-context.png` })
    await next()
    await ui.waitForTimeout(650)
    assert(await step() === 'capture', 'Next explains recording without starting a capture')
    await fit('Desktop recording spotlight and card do not overlap')
    assert(await ui.locator('[data-tour="strip"]').evaluate(e => e.inert), 'Highlighted recording controls are not accidentally actionable')
    await ui.screenshot({ path: `${root}/simple-desktop-capture.png` })
    await ui.getByRole('button', { name: 'Previous step' }).click()
    await ui.waitForTimeout(650)
    assert(await step() === 'context', 'Back returns to the previous slide')
    await next()
    await ui.getByRole('button', { name: 'Skip the tour', exact: true }).click()
    await ui.getByRole('dialog', { name: 'Welcome walkthrough' }).waitFor({ state: 'detached' })
    assert(await ui.evaluate(() => !document.querySelector('#root').inert && !document.querySelector('[data-tour="strip"]').inert && getComputedStyle(document.body).overflow !== 'hidden'), 'Skip restores normal page interaction and scrolling')
    await ui.reload(); await ui.waitForTimeout(1600)
    assert(await ui.locator('.walkthrough-layer').count() === 0, 'Skipped tour does not reopen on refresh')
    await ui.getByRole('button', { name: 'Resume walkthrough', exact: true }).click()
    await ui.waitForTimeout(1500)
    assert(await step() === 'capture', 'Footer resumes at the last viewed slide')
    await next()
    assert(await step() === 'understand', 'Last slide explains understanding the business')
    assert(await ui.getByRole('button', { name: 'Skip the tour', exact: true }).count() === 1, 'Skip the tour is available on the final slide too')
    await ui.getByRole('button', { name: 'Got it', exact: true }).focus()
    await ui.keyboard.press('Tab')
    assert(await ui.getByRole('button', { name: 'Skip the tour', exact: true }).evaluate(e => e === document.activeElement), 'Keyboard focus stays inside the tour')
    await ui.getByRole('button', { name: 'Got it', exact: true }).click()
    await ui.getByRole('dialog', { name: 'Welcome walkthrough' }).waitFor({ state: 'detached' })
    assert(await ui.evaluate(key => JSON.parse(localStorage.getItem(key)).status, key) === 'complete', 'Got it remembers completion')
    await ui.reload(); await ui.waitForTimeout(1600)
    assert(await ui.locator('.walkthrough-layer').count() === 0, 'Completed tour stays closed on later visits')
    await ui.getByRole('button', { name: 'Take a tour', exact: true }).click()
    await ui.waitForTimeout(900)
    assert(await step() === 'context', 'Footer can replay the tour from the beginning')
    await ui.keyboard.press('Escape')
    await ui.getByRole('dialog', { name: 'Welcome walkthrough' }).waitFor({ state: 'detached' })
    checks.push('Escape dismisses the tour')
    for (const [width, height] of [[390,844], [320,568]]) {
      await ui.setViewportSize({ width, height })
      await ui.goto('http://127.0.0.1:5174/?tour=1')
      await ui.getByRole('dialog', { name: 'Welcome walkthrough' }).waitFor()
      for (let i = 0; i < 3; i++) {
        await ui.waitForTimeout(1600)
        await fit(`${width}px slide ${i + 1} fits and leaves its spotlight visible`)
        await ui.screenshot({ path: `${root}/simple-${width}-${await step()}.png` })
        if (i < 2) await next()
      }
      await ui.getByRole('button', { name: 'Got it', exact: true }).click()
      await ui.getByRole('dialog', { name: 'Welcome walkthrough' }).waitFor({ state: 'detached' })
    }
    await ui.emulateMedia({ reducedMotion: 'reduce' })
    await ui.goto('http://127.0.0.1:5174/?tour=1')
    await ui.getByRole('dialog', { name: 'Welcome walkthrough' }).waitFor()
    await next()
    assert(await ui.locator('.walkthrough-card').evaluate(e => getComputedStyle(e).animationName === 'none' && getComputedStyle(e).transitionDuration === '0s'), 'Reduced-motion preference disables tour movement')
    await ui.getByRole('button', { name: 'Skip the tour', exact: true }).click()
    await ui.evaluate(key => localStorage.removeItem(key), key)
    state = 'recording'
    await ui.goto('http://127.0.0.1:5174/'); await ui.waitForTimeout(1800)
    assert(await ui.locator('.walkthrough-layer').count() === 0, 'Automatic tour never interrupts an active recording')
    assert(commands.length === 0, 'Tour sends no capture, permission, installation, or other write commands')
    assert(errors.length === 0, 'No uncaught browser errors')
    return { checks, errors, commands }
  } finally { await context.close() }
}
