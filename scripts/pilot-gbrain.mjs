// Disposable, single-rule GBrain for the local pilot. Never inherit an operator's
// home, app credentials, database URL or agent configuration.
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';

const page = 'rules/monthly-discount';

export async function pilotBrain(binary, home) {
  const options = {
    cwd: home,
    env: { HOME: home, GBRAIN_HOME: home, PATH: '/usr/bin:/bin', DO_NOT_TRACK: '1', GBRAIN_NO_UPDATE_CHECK: '1' },
    timeout: 60000
  };
  const run = args => promisify(execFile)(binary, args, options);
  await run(['init', '--db-only', '--pglite', '--no-embedding', '--non-interactive', '--json']);
  let indexed;
  return {
    async index(rule) {
      if (indexed === rule) return;
      const result = await run(['put', page, '--content-origin', 'tool_output', '--content', rule, '--json']);
      const saved = JSON.parse(result.stdout);
      if (saved.slug !== page || saved.state !== 'committed') throw Error('GBrain did not confirm the write.');
      indexed = rule;
    },
    async lookup() {
      // A fresh read-only MCP session verifies retrieval outside the original writer.
      const child = spawn(binary, ['serve', '--surface', 'core', '--access', 'read-only'], {
        ...options, timeout: 15000, stdio: ['pipe', 'pipe', 'ignore']
      });
      const closed = once(child, 'close').catch(() => [-1]);
      child.stdin.on('error', () => child.kill());
      const messages = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
      async function rpc(id, method, params) {
        child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
        if (!id) return;
        while (true) {
          const line = await messages.next();
          if (line.done) throw Error('MCP session closed before returning a result.');
          const reply = JSON.parse(line.value);
          if (reply.id !== id) continue;
          if (reply.error || reply.result?.isError) throw Error('GBrain rejected the pilot request.');
          return reply.result;
        }
      }
      try {
        await rpc(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'aevn-pilot', version: '1' } });
        await rpc(undefined, 'notifications/initialized', {});
        const result = await rpc(2, 'tools/call', { name: 'search', arguments: { query: 'monthly discount', limit: 1 } });
        const [hit] = JSON.parse(result.content[0].text);
        const start = hit?.chunk_text?.indexOf(indexed) ?? -1;
        if (!indexed || hit?.slug !== page || start < 0) throw Error('No matching rule in GBrain.');
        // Return only the reviewed excerpt, never search metadata or neighboring content.
        return hit.chunk_text.slice(start, start + indexed.length);
      } finally {
        child.stdin.end();
        await closed;
      }
    }
  };
}
