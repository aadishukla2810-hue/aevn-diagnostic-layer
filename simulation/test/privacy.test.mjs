import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createDetector} from '../workspace/privacy/rules.mjs';
import {sameGeometry,screenMasks,ocrMasks,reusableOCR,resolveTiles} from '../workspace/privacy/capture.mjs';
const rules=JSON.parse(fs.readFileSync(new URL('../workspace/privacy/rules.json',import.meta.url)));
const d=createDetector(rules);
test('VPS detector uses every native value fixture and exact value spans',()=>{
 for(const f of rules.fixtures)assert.ok(d.matches(f.line).some(m=>m.rule===f.id&&f.line.slice(m.start,m.end)===f.value),f.id);
});
test('ordinary workflow facts survive and invalid standalone values are not overmasked',()=>{
 for(const line of ['Invoice #4821 approved','How password fields work','4111 1111 1111 1112','Mobile number - 1234','SSN: 000-00-0000','API key documentation'])assert.equal(d.matches(line).length,0,line);
 assert.equal(d.redact('😀 Password: hello123! / approved'),'😀 Password: █████████ / approved');
 assert.ok(!d.redact('alice@example.test').includes('@'));
});
test('frame geometry rejects scrolling, window movement and navigation',()=>{
 const a={rects:[{box:[10,20,100,40],rule:'field'}],metrics:[0,0,1920,1080,1920,900,1,1],position:[0,0],location:'http://world/',incomplete:false};
 assert.equal(sameGeometry(a,structuredClone(a)),true);
 for(const [key,value] of [['position',[0,10]],['location','http://world/next'],['metrics',[1,0,1920,1080,1920,900,1,1]],['incomplete',true],['visibility','hidden'],['focus',false]])assert.equal(sameGeometry(a,{...a,[key]:value}),false);
 assert.deepEqual(screenMasks(a)[0].box,[10,200,100,40]);
 assert.equal(sameGeometry(a,{...a,chrome:{title:true,url:false}}),false);
 assert.deepEqual(screenMasks({...a,chrome:{title:true,url:true}}).slice(1).map(m=>m.rule),['browser-title','browser-address']);
 assert.throws(()=>screenMasks({...a,metrics:[0,0,1920,1080,1920,900,2,1]}));
});
test('OCR maps only matching words on their captured line',()=>{
 const words=[{text:'Password:',box:[0,20,80,20],line:[1,1,1]},{text:'example123!',box:[90,20,100,20],line:[1,1,1]},{text:'Approved',box:[0,70,90,20],line:[2,1,1]}];
 assert.deepEqual(ocrMasks(words),[{rule:'C18.assigned-secret',box:[87,17,106,26]}]);
});
test('bundled rule files match canonical shared sources',{skip:!fs.existsSync(new URL('../../privacy-rules/rules.json',import.meta.url))},()=>{
 assert.equal(fs.readFileSync(new URL('../workspace/privacy/rules.json',import.meta.url),'utf8'),fs.readFileSync(new URL('../../privacy-rules/rules.json',import.meta.url),'utf8'));
 for(const name of ['masking.js','signals.js','generated-privacy-rules.js'])assert.equal(fs.readFileSync(new URL('../workspace/privacy/shared/'+name,import.meta.url),'utf8'),fs.readFileSync(new URL('../../browser-extension/'+name,import.meta.url),'utf8'));
});

test('OCR cache never reuses coordinates for changed pixels',()=>{
 const cache={key:'exact-frame-A',masks:[{box:[1,2,3,4],rule:'test'}]};
 assert.deepEqual(reusableOCR(cache,'exact-frame-A'),cache.masks);
 assert.equal(reusableOCR(cache,'moved-frame-B'),null);
 assert.equal(reusableOCR(null,'exact-frame-A'),null);
});


test('failed OCR regions are masked locally, never cached, and recover on the next read',()=>{
 const cache=new Map([['unchanged', [{rule:'secret',box:[10,20,30,40]}]]]);
 const failed=resolveTiles([{key:'unchanged',box:[0,0,1920,334],reused:true},{key:'retry',box:[0,746,1920,334],error:'ocr_timeout'}],cache);
 assert.deepEqual(failed.masks,[{rule:'secret',box:[10,20,30,40]},{rule:'ocr-region-unavailable',box:[0,746,1920,334]}]);
 assert.equal(failed.cache.has('retry'),false);
 assert.equal(failed.reused,1);
 assert.equal(failed.degraded.length,1);
 const recovered=resolveTiles([{key:'retry',box:[0,746,1920,334],words:[{text:'Approved',box:[40,800,120,20],line:[1,1,1]}]}],failed.cache);
 assert.deepEqual(recovered.masks,[]);
 assert.equal(recovered.degraded.length,0);
 assert.equal(recovered.cache.size,1);
 assert.throws(()=>resolveTiles([{key:'wrong',reused:true}],cache));
});
