export const ID=/^[a-z][a-z0-9-]{0,39}$/;
export function id(value){if(typeof value!=='string'||!ID.test(value))throw Error('Invalid identifier');return value;}
export function pack(input){
 if(!input||input.schema!=='aevn.simulation.v1')throw Error('Expected aevn.simulation.v1 pack');
 const allowed=new Set(['schema','id','company','employees','documents','durationSeconds','contacts','inbox','replies']);
 if(Object.keys(input).some(k=>!allowed.has(k)))throw Error('Execution packs must not contain private answer keys or unknown fields');
 const text=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('Invalid text field');return v;};
 if(!Array.isArray(input.employees)||input.employees.length<1||input.employees.length>12)throw Error('Use 1–12 employees');
 const employees=input.employees.map(e=>{if(Object.keys(e).some(k=>!['id','name','role','instructions'].includes(k)))throw Error('Unknown employee field');return {id:id(e.id),name:text(e.name,100),role:text(e.role,200),instructions:text(e.instructions,16000)};});
 if(new Set(employees.map(e=>e.id)).size!==employees.length)throw Error('Duplicate employee');
 const list=(v,max)=>{if(!Array.isArray(v)||v.length>max)throw Error('Invalid fixture list');return v;};
 const fields=(o,keys)=>{if(!o||Object.keys(o).some(k=>!keys.includes(k)))throw Error('Unknown fixture field');};
 const contacts=list(input.contacts??[],30).map(c=>{fields(c,['id','name']);return {id:id(c.id),name:text(c.name,100)};});
 const identities=[...employees,...contacts].map(e=>e.id);
 if(new Set(identities).size!==identities.length)throw Error('Duplicate contact identity');
 const message=m=>{fields(m,['from','to','text']);if(!contacts.some(c=>c.id===m.from)||!employees.some(e=>e.id===m.to))throw Error('Invalid fixture sender or recipient');return {from:m.from,to:m.to,text:text(m.text,12000)};};
 const inbox=list(input.inbox??[],50).map(message);
 const replies=list(input.replies??[],30).map(r=>{
  fields(r,['id','afterMessages','message']);
  const afterMessages=list(r.afterMessages,10).map(t=>{fields(t,['from','to','includes']);if(!employees.some(e=>e.id===t.from)||!identities.includes(t.to))throw Error('Invalid reply trigger');return {from:t.from,to:t.to,includes:text(t.includes,200)};});
  if(!afterMessages.length)throw Error('Reply requires trigger');
  return {id:id(r.id),afterMessages,message:message(r.message)};
 });
 if(new Set(replies.map(r=>r.id)).size!==replies.length)throw Error('Duplicate reply');
 if(!Array.isArray(input.documents)||input.documents.length>100)throw Error('Invalid documents');
 const documents=input.documents.map(d=>{if(Object.keys(d).some(k=>!['id','title','text','readers'].includes(k)))throw Error('Unknown document field');if(!Array.isArray(d.readers)||!d.readers.length||d.readers.some(r=>r!=='*'&&!employees.some(e=>e.id===r)))throw Error('Unknown reader');return {id:id(d.id),title:text(d.title,200),text:text(d.text,30000),readers:d.readers};});
 if(new Set(documents.map(d=>d.id)).size!==documents.length)throw Error('Duplicate document');
 const durationSeconds=input.durationSeconds??600;
 if(!Number.isInteger(durationSeconds)||durationSeconds<10||durationSeconds>10800)throw Error('Duration must be 10–10800 seconds');
 return {schema:input.schema,id:id(input.id),company:text(input.company,150),employees,documents,durationSeconds,...(input.contacts?{contacts}:{}),...(input.inbox?{inbox}:{}),...(input.replies?{replies}:{})};
}
