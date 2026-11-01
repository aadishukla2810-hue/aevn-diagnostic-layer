// Build-time copy, not a fork of the Mac/browser rule library.
import fs from 'node:fs/promises';
const root=new URL('../../../',import.meta.url);
const target=new URL('./',import.meta.url);
await fs.mkdir(new URL('shared/',target),{recursive:true});
for(const name of ['masking.js','signals.js','generated-privacy-rules.js'])await fs.copyFile(new URL(`browser-extension/${name}`,root),new URL(`shared/${name}`,target));
await fs.copyFile(new URL('privacy-rules/rules.json',root),new URL('rules.json',target));
