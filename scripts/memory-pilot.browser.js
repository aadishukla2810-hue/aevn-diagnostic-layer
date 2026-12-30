// Run against a fresh npm run pilot instance, never a shared workspace.
async page => {
  const base = 'http://127.0.0.1:5196';
  const check = (ok, message) => { if (!ok) throw Error(message); };
  await page.goto(base + '/?map=pilot.discount');
  await page.click('#pilot-open');
  await page.waitForSelector('#pilot-query:enabled');
  check(await page.locator('#pilot-interview').innerText().then(s => s.includes('42%')), 'Fixture must include a private detail.');
  async function action(button, status) {
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().startsWith(base + '/api/pilot/')),
      page.click(button)
    ]);
    check(response.status() === status, 'Unexpected result from ' + response.url());
    await page.waitForSelector('#pilot-query:enabled');
    return response.json();
  }
  const denied = await action('#pilot-query', 403);
  check(Object.keys(denied).join() === 'error', 'Blocked response exposed context.');
  const approved = await action('#pilot-change', 200);
  check(approved.access === 'approved', 'Demo approval failed.');
  const answer = await action('#pilot-query', 200);
  check(Object.keys(answer).sort().join() === 'rule,source', 'Unexpected context fields.');
  check(answer.rule === approved.rule && answer.source === approved.source, 'Rule or source mismatch.');
  check(!JSON.stringify(answer).includes('42%'), 'Internal margin escaped.');
  const revoked = await action('#pilot-change', 200);
  check(revoked.access === 'revoked', 'Revocation failed.');
  const again = await action('#pilot-query', 403);
  check(JSON.stringify(again) === JSON.stringify(denied), 'Revoked client received extra context.');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#app-modal', { state: 'hidden' });
}
