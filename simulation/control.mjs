import fs from 'node:fs/promises';
let body='';for await(const c of process.stdin)body+=c;
const request=JSON.parse(body);
const token=await fs.readFile((process.env.SIMULATION_ROOT||'/var/lib/aevn-simulation')+'/manager.key','utf8');
const response=await fetch('http://127.0.0.1:8795/api',{method:'POST',headers:{Authorization:`Bearer ${token.trim()}`,'Content-Type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(120000)});
const result=await response.json();console.log(JSON.stringify(result));if(!response.ok)process.exitCode=1;
