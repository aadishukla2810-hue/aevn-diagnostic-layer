// Runs in both Node and the isolated browser world. Rules come from the same
// manifest used by the native Mac recorder; never persist matched values.
export function createDetector(manifest) {
 const rules=manifest.valueRules.map(r=>({...r,re:new RegExp(r.pattern,`gd${r.ignoreCase?'i':''}`)}));
 const lengths={AT:20,BE:16,CH:21,DE:22,DK:18,ES:24,FI:18,FR:27,GB:22,GR:27,IE:22,IL:23,IT:27,LU:20,NL:18,NO:15,PL:28,PT:25,SA:24,SE:24,TR:26,AE:23};
 function validated(value,kind){
  const d=value.replace(/\D/g,'');
  switch(kind||'none'){
   case 'none':return value.length;
   case 'payment-card-labelled':return d.length>=13&&d.length<=19?value.length:0;
   case 'aadhaar-labelled':return d.length===12?value.length:0;
   case 'phone-labelled':return d.length>=7&&d.length<=15&&new Set(d).size>1?value.length:0;
   case 'us-ssn':return /^\d{9}$/.test(d)&&+d.slice(0,3)>0&&+d.slice(0,3)!==666&&+d.slice(0,3)<900&&d.slice(3,5)!=='00'&&d.slice(5)!=='0000'?value.length:0;
   case 'payment-card':{
    if(d.length<13||d.length>19)return 0;
    const n2=+d.slice(0,2),n4=+d.slice(0,4);
    if(!(d[0]==='4'||n2>=51&&n2<=55||n4>=2221&&n4<=2720||[34,37,65].includes(n2)||n4===6011||+d.slice(0,3)>=644&&+d.slice(0,3)<=649||n4>=3528&&n4<=3589))return 0;
    const sum=[...d].reverse().reduce((s,n,i)=>{const v=+n*(i%2?2:1);return s+(v>9?v-9:v);},0);return sum%10===0?value.length:0;
   }
   case 'iban':{
    const upper=value.toUpperCase(),length=lengths[upper.slice(0,2)];if(!length)return 0;
    let compact='',end=0;for(const c of upper){end++;if(!/[ \t]/.test(c))compact+=c;if(compact.length===length)break;}
    if(compact.length!==length)return 0;
    let rem=0;for(const c of compact.slice(4)+compact.slice(0,4)){if(/[0-9]/.test(c))rem=(rem*10+ +c)%97;else if(/[A-Z]/.test(c))rem=(rem*100+c.charCodeAt(0)-55)%97;else return 0;}return rem===1?end:0;
   }
   default:throw Error('Unsupported privacy validator');
  }
 }
 function matches(text){
  const out=[];
  for(const r of rules){r.re.lastIndex=0;for(const m of text.matchAll(r.re)){const span=m.indices[r.group||0];if(!span)continue;const length=validated(text.slice(...span),r.validator);if(length)out.push({start:span[0],end:span[0]+length,rule:r.id});}}
  for(const m of text.matchAll(/(?<![a-z0-9._%+\-])[a-z0-9._%+\-]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}(?![a-z0-9.-])/gi))out.push({start:m.index,end:m.index+m[0].length,rule:'P.email'});
  // The PEM body is secret too, not only the header in the shared rule.
  for(const m of text.matchAll(/-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----[\s\S]*?(?:-----END (?:[A-Z]+ )?PRIVATE KEY-----|$)/g))out.push({start:m.index,end:m.index+m[0].length,rule:'C13.pem-body'});
  return out;
 }
 const redact=text=>{const a=text.split('');for(const m of matches(text))for(let i=m.start;i<m.end;i++)a[i]='█';return a.join('');};
 return {matches,redact};
}
