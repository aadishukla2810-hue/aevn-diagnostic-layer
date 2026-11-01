// Package only the public preview and its cited sources; never copy private fixtures.
import {mkdir,copyFile,readdir,readFile,access} from 'node:fs/promises';
import {join,dirname} from 'node:path';
const preview='prototypes/workflow-map';
const files=(await readdir(preview)).filter(f=>/\.(html|css|js)$/.test(f)&&!f.startsWith('verify.')).map(f=>join(preview,f));
files.push(...(await readdir(join(preview,'fonts'))).map(f=>join(preview,'fonts',f)));
const evidence='simulation/evidence/multi-employee-map-20261022';
files.push(...['v1','v2'].map(v=>`${evidence}/maps/workflow.${v}.json`));
// Captures stay outside Git. A clean source checkout can still build the UI;
// include these legacy demo videos only when they are available locally.
for(const file of [...['01','02','03'].map(id=>`${evidence}/input/recording-${id}/recording.mp4`),'simulation/evidence/collection-5fps-20261019/input/5fps/recording.mp4']){
  try{await access(file);files.push(file)}catch(error){if(error.code!=='ENOENT')throw error;console.log(`Local-only demo video omitted: ${file}`)}
}
// Only the new fictional run's public UI/source artifacts, never attempt archives or evaluator keys.
const simulated='simulation/evidence/juniper-loop-20261023';
const sources=JSON.parse(await readFile(join(simulated,'input/source-manifest.json'),'utf8')).sources;
files.push(join(simulated,'run-summary.json'),join(simulated,'input/company.json'));
for(const source of sources){
  if(!/^[a-z0-9-]+$/.test(source.id))throw Error('Invalid public simulation source ID.');
  files.push(...['json','md'].map(extension=>join(simulated,`input/${source.id}.${extension}`)));
}
for(let day=1;day<=5;day++)files.push(...['json','md'].map(extension=>join(simulated,`maps/day-0${day}.${extension}`)));
// AI-produced fictional maps export only their immutable published revisions
// and explicitly cited source packets. Never traverse attempt/evaluator folders
// or copy a whole evidence tree. No company names are built into this path.
for(const directory of await readdir('simulation/evidence',{withFileTypes:true})){
  if(!directory.isDirectory())continue;
  const base=join('simulation/evidence',directory.name),maps=join(base,'maps');
  const revisions=await readdir(maps).catch(e=>{if(e.code==='ENOENT')return [];throw e});
  for(const file of revisions.filter(f=>/^revision-\d+\.json$/.test(f))){
    const source=join(maps,file),map=JSON.parse(await readFile(source,'utf8'));
    if(map.analysis_provenance?.method!=='model'||map.scope?.synthetic!==true)continue;
    files.push(source);const markdown=source.replace(/\.json$/,'.md');
    try{await access(markdown);files.push(markdown)}catch(e){if(e.code!=='ENOENT')throw e}
    for(const citation of Object.values(map.evidence_registry)){
      const prefix='/'+base+'/input/';
      if(!citation.artifact_url?.startsWith(prefix)||!/^[-a-zA-Z0-9_.]+\.json$/.test(citation.artifact_url.slice(prefix.length)))throw Error('Unsafe AI-map source URL.');
      const input=citation.artifact_url.slice(1),packet=JSON.parse(await readFile(input,'utf8'));
      if(packet.synthetic!==true||packet.source_id!==citation.source_id)throw Error('Only explicit fictional source packets may be packaged.');
      files.push(input);
    }
  }
}
for(const file of new Set(files)){const target=join('dist',file);await mkdir(dirname(target),{recursive:true});await copyFile(file,target)}
console.log(`Packaged workflow preview and ${new Set(files).size} explicitly selected assets. No private evaluation inputs included.`);
