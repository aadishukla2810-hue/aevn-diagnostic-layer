async (page) => {
  const browser = page.context().browser();
  const a = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const b = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await a.newPage(), q = await b.newPage();
  const base = 'http://127.0.0.1:5195';
  const id = 'verification.company-loop';
  const endpoint = base + '/api/company-maps/' + id;
  const errors = [], checks = [];
  p.on('pageerror', error => errors.push(error.message)); q.on('pageerror', error => errors.push(error.message));
  function assert(condition, message) { if (!condition) throw Error(message); checks.push(message); }
  async function state() { return (await p.request.get(endpoint)).json(); }
  async function post(operation, payload) {
    const response = await p.request.post(endpoint + '/' + operation, { data: payload });
    if (!response.ok()) throw Error(await response.text());
    return response.json();
  }
  try {
    const sourceRoot = '/test-source';
    const map = {
      map_id: id, title: 'Isolated main-flow verification',
      scope: { synthetic: true, organization_as_displayed: 'Example team' },
      employees: [
        { id: 'a', display_name: 'A', displayed_role: 'Intake', observed_step_ids_in_local_order: ['request'] },
        { id: 'b', display_name: 'B', displayed_role: 'Review', observed_step_ids_in_local_order: ['review'] }
      ],
      other_participants: [],
      nodes: [
        { id: 'request', actor_id: 'a', label: 'Read a request', summary: 'Review the new request.', kind: 'reference', status: 'displayed', observation_ids: ['first'] },
        { id: 'review', actor_id: 'b', label: 'Check the details', summary: 'Check the details supplied.', kind: 'review', status: 'displayed', observation_ids: ['second'] }
      ],
      edges: [{ from: 'request', to: 'review', relation: 'handoff' }],
      evidence_registry: { first: {source_id:'a'}, second: {source_id:'b'} }
    };
    let current = await post('publish', { request_id: 'ui-initial', expected_revision: 0, map, source_root: sourceRoot, author: 'UI verification', reason: 'Isolated synthetic service test' });
    const url = base + '/prototypes/workflow-map/?map=' + id;
    await Promise.all([p.goto(url), q.goto(url)]);
    await Promise.all([p.locator('.shared-map-status').waitFor(), q.locator('.shared-map-status').waitFor()]);
    assert(await p.locator('[data-node]').count() === map.nodes.length, 'Shared map renders all source nodes');
    await p.locator('[data-node]').first().click();
    await q.locator('[data-node]').first().click();
    await p.locator('#add-context').click();
    await p.locator('#context-answer').fill('UI TEST ONLY: the employee reports a paper check; independent confirmation is absent.');
    await p.locator('#context-reference').fill('Synthetic interview reference');
    await p.locator('#context-form button[type=submit]').click();
    await q.waitForFunction(() => document.querySelector('#context-count').textContent === '1');
    assert((await q.locator('.context-item').innerText()).includes('UI TEST ONLY'), 'Attributed answer reaches a second isolated browser');
    current = await state();
    assert(current.annotations[0].reconciliation === 'pending' && JSON.stringify(current.map) === JSON.stringify(map), 'Answer preserves observed facts and remains pending reconciliation');
    await p.getByRole('button', { name: 'Ideas & results', exact: true }).click();
    await p.getByRole('button', { name: 'Add an idea or result', exact: true }).click();
    await p.locator('#loop-kind').fill('Training idea');
    await p.locator('#loop-title').fill('Test clearer handoff guidance');
    await p.locator('#loop-detail').fill('A hypothesis, not a proven improvement. Ask the team and measure errors before a small trial.');
    await p.locator('#loop-author').fill('Test reviewer'); await p.locator('#loop-source').fill('Synthetic interview reference');
    await p.locator('[name=loop-node]').first().check();
    await p.locator('#loop-form button[type=submit]').click();
    await p.locator('[data-loop-record]').waitFor();
    assert((await p.locator('[data-loop-record]').innerText()).includes('Training idea'), 'Open-ended improvement record is saved in the UI');
    current = await state();
    const idea = current.records[0];
    await post('records', { request_id: 'ui-result', expected_revision: current.revision, value: { kind: 'Employee feedback', title: 'Test feedback report', detail: 'A reported result; no benefit or sentiment is inferred from screen activity.', author: 'Test employee', source: 'Synthetic feedback interview', node_ids: [map.nodes[0].id], links: [idea.id] } });
    await q.waitForFunction(() => document.querySelector('.shared-map-status').textContent.includes('revision 4'));
    await q.getByRole('button', { name: 'Ideas & results', exact: true }).click();
    assert(await q.locator('[data-loop-record]').count() === 2, 'Feedback links to its idea and propagates live');
    const exportPayload = await q.evaluate(async () => {
      let blob;
      const original = URL.createObjectURL;
      URL.createObjectURL = value => { blob = value; return original(value); };
      document.querySelector('#loop-export').click();
      URL.createObjectURL = original;
      return JSON.parse(await blob.text());
    });
    assert(exportPayload.execution_authorized === false && exportPayload.revision === 4 && exportPayload.records[1].links[0] === idea.id, 'Export pins evidence and record links without authorizing deployment');
    await p.locator('#close-dialog').click(); await q.locator('#close-dialog').click();
    const before = await q.locator('.node.selected').getAttribute('data-node');
    current = await state();
    const updated = structuredClone(current.map); updated.title = 'Updated evidence-backed map'; updated.nodes[0].summary += ' UI verification of a new sourced revision.';
    await post('publish', { request_id: 'ui-update', expected_revision: current.revision, map: updated, source_root: sourceRoot, author: 'Test map producer', reason: 'New source snapshot for propagation test' });
    await q.waitForFunction(() => document.querySelector('.document-heading p').textContent === 'Updated evidence-backed map');
    assert(await q.locator('.node.selected').getAttribute('data-node') === before, 'Published map updates in place and preserves selection');
    await q.getByRole('button', { name: 'Live history', exact: true }).click();
    await q.getByRole('heading', { name: 'Every change keeps its source.', exact: true }).waitFor();
    assert(await q.locator('.loop-list article').count() === 5, 'History contains all five immutable revisions');
    await q.reload(); await q.locator('.shared-map-status').waitFor();
    assert(await q.locator('#context-count').textContent() === '1', 'Shared context survives page reload');
    await p.goto(url + '&at=1');
    await p.locator('[data-node]').first().waitFor();
    assert(await p.locator('.shared-map-status').textContent() === 'History · revision 1' &&
      await p.locator('.document-heading p').textContent() === map.title &&
      await p.locator('#context-count').textContent() === '0', 'Historical view preserves the original revision');
    await p.locator('#dataset-select').selectOption('');
    await p.locator('[data-node=review]').waitFor();
    assert(await p.locator('.shared-map-status').count() === 0, 'Local example stays independent of live state');
    assert(errors.length === 0, 'No browser page errors');
    return { checks, count: checks.length, errors };
  } finally { await a.close(); await b.close(); }
}
