// Package only the public preview and its cited sources; never copy private fixtures.
import {mkdir,copyFile,readdir,readFile,access} from 'node:fs/promises';
import {join,dirname} from 'node:path';
const preview='prototypes/workflow-map';
const files=(await readdir(preview)).filter(f=>/\.(html|css|js)$/.test(f)&&!f.startsWith('verify.')).map(f=>join(preview,f));
files.push(...(await readdir(join(preview,'fonts'))).map(f=>join(preview,'fonts',f)));
// AI-produced fictional maps export only their immutable published revisions
// and explicitly cited source packets. Never traverse attempt/evaluator folders
// or copy a whole evidence tree. No company names are built into this path.
const directories = await readdir('simulation/evidence', {withFileTypes:true}).catch(error => {
  if (error.code === 'ENOENT') return [];
  throw error;
});
for(const directory of directories){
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
