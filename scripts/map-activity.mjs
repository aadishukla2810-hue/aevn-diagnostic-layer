import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
const args = process.argv.slice(2), option = (name, fallback) => { const i=args.indexOf(name); return i<0?fallback:args[i+1]; };
const inputFile=option('--input'), mapId=option('--map'), sourceRoot=option('--source-root'), base=option('--base','http://127.0.0.1:5195'), output=option('--output');
if(!inputFile||!mapId||!sourceRoot)throw Error('Usage: node scripts/map-activity.mjs --input BATCH.json --map MAP_ID --source-root /simulation/evidence/CASE [--output RECEIPT_DIRECTORY]');
const batch=JSON.parse(await readFile(inputFile,'utf8'));
const endpoint=base+'/api/company-maps/'+encodeURIComponent(mapId),head=await fetch(endpoint);
if(!head.ok&&head.status!==404)throw Error('Unable to read map head');
const state=head.ok?await head.json():null;
const request={...batch,source_root:sourceRoot,request_id:option('--request-id',randomUUID()),expected_revision:state?.revision||0};
console.log('Requesting evidence-backed AI map/update for '+mapId+'...');
const response=await fetch(endpoint+'/ingest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request)});
const result=await response.json();
if(output){await mkdir(output,{recursive:true});await writeFile(output+'/result.json',JSON.stringify(result,null,2)+'\n')}
if(!response.ok)throw Error(result.error||'Mapping failed');
console.log(JSON.stringify({map_id:mapId,revision:result.state.revision,nodes:result.state.map.nodes.length,questions:result.state.map.questions.length,model_called:result.model_called,replayed:result.replayed,usage:result.receipt?.usage}));
