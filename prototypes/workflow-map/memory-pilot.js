// Loaded exclusively by npm run pilot. The local operator plays the reviewer.
export function mountMemoryPilot({ openDialog }) {
  const launch = document.createElement('button');
  launch.className = 'outline-btn';
  launch.id = 'pilot-open';
  launch.textContent = 'Test agent access';
  document.querySelector('.map-evidence-controls').prepend(launch);
  document.querySelector('.document-heading h1').textContent = 'Who approves the discount?';
  document.querySelector('.document-heading p').textContent = 'Follow the handoff from Sales to Finance, then test what an agent can retrieve.';
  document.querySelector('.bottom-note').textContent = 'Fictional company · Temporary local session · Use sample data only.';

  launch.onclick = () => {
    openDialog(`
      <div class="dialog-kicker">Local pilot · Fictional data</div>
      <h2 id="dialog-title">What can the agent see?</h2>
      <p class="intro">A salesperson wants to offer 25% off a monthly plan. Review the rule the agent can use. The offer still needs a separate decision.</p>
      <div class="loop-list" id="pilot-review">
        <article><small>Finance interview · Internal to this demo</small><p id="pilot-interview"></p></article>
        <article><small id="pilot-status">Loading the rule…</small><p id="pilot-rule"></p></article>
      </div>
      <button id="pilot-change" class="primary-action" disabled>Review access</button>
      <button id="pilot-query" class="outline-btn" disabled>Test read-only lookup</button>
      <p id="pilot-result" role="status" aria-live="polite"></p>
      <p class="form-note">This simulates a reviewer. Revoking blocks future lookups here. The local GBrain copy lasts for this pilot session.</p>
    `);
    const el = id => document.getElementById('pilot-' + id);
    const change = el('change'), query = el('query'), output = el('result');
    let state;
    async function run(action) {
      change.disabled = query.disabled = true;
      output.textContent = action === 'query' ? 'Checking access…' : 'Loading…';
      try {
        const response = await fetch('/api/pilot/' + action, {
          method: 'POST', headers: { 'X-Pilot-Revision': String(state?.revision ?? 0) }
        });
        const data = await response.json();
        if (!output.isConnected) return;
        if (!response.ok) {
          if (response.status === 409) state = null;
          output.textContent = data.error || 'Request blocked.';
          return;
        }
        if (action === 'query') {
          output.textContent = 'Returned via GBrain MCP · ' + data.source + '\n' + data.rule;
        } else {
          state = data;
          const shared = state.access === 'approved';
          el('interview').textContent = state.interview;
          el('rule').textContent = state.rule;
          el('status').textContent = state.source + ' · ' + (shared ? 'Sharing enabled' : state.access === 'pending' ? 'Awaiting review' : 'Access revoked');
          change.textContent = shared ? 'Revoke agent access' : 'Approve rule for sharing';
          output.textContent = shared ? 'Run a lookup to inspect the returned context.' : 'Try a lookup to verify that access is blocked.';
        }
      } catch {
        state = null;
        output.textContent = 'Connection lost. Reopen the pilot to reload access.';
      } finally {
        change.disabled = query.disabled = !state;
      }
    }
    change.onclick = () => run(state.access === 'approved' ? 'revoke' : 'approve');
    query.onclick = () => run('query');
    run('state');
  };
}
