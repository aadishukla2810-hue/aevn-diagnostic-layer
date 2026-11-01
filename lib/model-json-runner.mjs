import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

// Model transport for supplied JSON only. No project context, tools, browser,
// connectors, evaluator answers or previous Codex conversation is provided.
export async function runModelJSON({ prompt, schema, model = 'gpt-6.1-sol', timeoutMs = 600_000 }) {
  const directory = await mkdtemp(join(tmpdir(), 'aevn-map-model-'));
  const schemaPath = join(directory, 'schema.json'), responsePath = join(directory, 'response.json');
  const started = Date.now();
  const args = ['exec', '--ignore-user-config', '--skip-git-repo-check', '--ephemeral',
    '--sandbox', 'read-only', '--cd', directory, '--model', model, '--json', '--color', 'never',
    '-c', 'approval_policy="never"', '-c', 'mcp_servers={}', '-c', 'web_search="disabled"',
    '-c', 'project_doc_max_bytes=0', '-c', 'skills.include_instructions=false',
    '-c', 'skills.bundled.enabled=false', '-c', 'model_reasoning_effort="medium"'];
  for (const feature of ['shell_tool', 'unified_exec', 'apps', 'plugins', 'hooks', 'memories',
    'multi_agent', 'browser_use', 'computer_use', 'image_generation', 'view_image',
    'tool_suggest', 'skill_search', 'sleep_tool', 'goals', 'request_permissions_tool']) args.push('--disable', feature);
  args.push('--output-schema', schemaPath, '--output-last-message', responsePath, '-');
  try {
    await writeFile(schemaPath, JSON.stringify(schema), { mode: 0o600 });
    return await new Promise((resolve, reject) => {
      const child = spawn('codex', args, { cwd: directory, env: process.env, stdio: ['pipe', 'pipe', 'pipe'] });
      let stdout = '', stderr = '', pending = '', violation = null, usage = null, timedOut = false;
      const inspect = line => {
        let event; try { event = JSON.parse(line); } catch { return; }
        if (event.type === 'turn.completed') usage = event.usage || null;
        if (event.item && !['reasoning', 'agent_message'].includes(event.item.type)) {
          violation = `Unexpected tool/item in JSON-only mapper: ${event.item.type}`;
          child.kill('SIGTERM');
        }
      };
      child.stdout.on('data', chunk => {
        const value = chunk.toString(); stdout += value; pending += value;
        const lines = pending.split('\n'); pending = lines.pop(); lines.forEach(inspect);
        if (stdout.length > 16_000_000) { violation = 'Model event output exceeded 16 MB'; child.kill('SIGTERM'); }
      });
      child.stderr.on('data', chunk => { stderr = (stderr + chunk.toString()).slice(-6000); });
      const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM'); }, timeoutMs);
      child.stdin.on('error', () => {}); // A failed process is handled by its close event.
      child.on('error', error => { clearTimeout(timer); reject(error); });
      child.on('close', async code => {
        clearTimeout(timer); if (pending) inspect(pending);
        const receipt = { transport: 'codex-exec-json', requested_model: model,
          elapsed_ms: Date.now() - started, usage, exit_code: code,
          prompt_sha256: createHash('sha256').update(prompt).digest('hex'),
          fresh_context: true, user_config_loaded: false, tools_allowed: false, tool_violation: violation };
        try {
          if (violation || timedOut || code !== 0) throw Error(violation || (timedOut ? 'Model request timed out' : `Model process exited ${code}: ${stderr.slice(-1500)}`));
          const raw = await readFile(responsePath, 'utf8');
          resolve({ output: JSON.parse(raw), receipt, events: stdout });
        } catch (error) { error.receipt = receipt; reject(error); }
      });
      child.stdin.end(prompt);
    });
  } finally { await rm(directory, { recursive: true, force: true }); }
}
