// All page text is inspected locally in an isolated world. Return geometry and
// filtered visible text only; no unfiltered field values or matched substrings.
export function createPagePrivacy(createMaskTracker, isSensitiveField, createDetector, manifest) {
 const tracker=createMaskTracker(document), detector=createDetector(manifest);
 return ()=>{
  const base=tracker.snapshot(),rects=base.rects.map(box=>({box,rule:'field'})),texts=[];
  const intersects=r=>r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth;
  const shown=e=>{const s=getComputedStyle(e);return s.visibility!=='hidden'&&s.display!=='none'&&s.opacity!=='0';};
  const add=(r,rule)=>{const x=Math.max(0,r.left-3),y=Math.max(0,r.top-3),right=Math.min(innerWidth,r.right+3),bottom=Math.min(innerHeight,r.bottom+3);if(right>x&&bottom>y)rects.push({box:[x,y,right-x,bottom-y],rule});};
  let examined=0;
  function scan(root){
   const groups=new Map(),walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;
   while((n=walker.nextNode())){
    if(++examined>30000){base.incomplete=true;break;}
    const e=n.parentElement;if(!e||e.closest('script,style,noscript,input,textarea,select')||!shown(e))continue;
    const range=document.createRange();range.selectNodeContents(n);if(![...range.getClientRects()].some(intersects))continue;
    if(e.closest('[data-private],[data-aevn-private],[data-sensitive]'))continue;
    let block=e;while(block.parentElement&&getComputedStyle(block).display==='inline')block=block.parentElement;
    if(!groups.has(block))groups.set(block,[]);groups.get(block).push(n);
   }
   for(const [block,nodes] of groups){
    let value='',spans=[];for(const node of nodes){spans.push({node,start:value.length,end:value.length+node.textContent.length});value+=node.textContent;}
    if(value.length>50000){add(block.getBoundingClientRect(),'uninspectable-text');continue;}
    const found=detector.matches(value);
    for(const m of found)for(const s of spans){const a=Math.max(m.start,s.start),b=Math.min(m.end,s.end);if(a>=b)continue;const range=document.createRange();range.setStart(s.node,a-s.start);range.setEnd(s.node,b-s.start);for(const r of range.getClientRects())add(r,m.rule);}
    texts.push(detector.redact(value));
   }
   for(const e of root.querySelectorAll('*')){
    if(++examined>60000){base.incomplete=true;break;}
    if(e.shadowRoot)scan(e.shadowRoot);
    if(e.matches('input,textarea,select,[contenteditable]')&&shown(e)&&intersects(e.getBoundingClientRect())){
     // Generic notes fields can contain keys too; field value geometry isn't
     // exposed by the browser, so hide only that control when a rule matches.
     if(detector.matches(e.value||e.textContent||'').length)add(e.getBoundingClientRect(),'field-value');
    }
    // Pixel-only/embedded surfaces have no reliable text geometry. Limit the
    // fallback to the surface, never its surrounding page. OCR is secondary.
    if(e.matches('iframe,canvas,video,embed,object,img')&&shown(e)&&intersects(e.getBoundingClientRect()))add(e.getBoundingClientRect(),'opaque-surface');
   }
  }
  scan(document.body||document.documentElement);
  const controls=[];
  for(const e of document.querySelectorAll('input:not([type=hidden]),textarea,select,button,a,[role=button],[contenteditable]')){
   const r=e.getBoundingClientRect();if(!intersects(r)||!shown(e))continue;
   if(e.closest('[data-private],[data-aevn-private],[data-sensitive]'))continue;
   controls.push({tag:e.tagName.toLowerCase(),label:detector.redact(e.getAttribute('aria-label')||e.getAttribute('placeholder')||e.innerText||e.name||'').slice(0,300)});
  }
  const metrics=[screenX,screenY,outerWidth,outerHeight,innerWidth,innerHeight,devicePixelRatio,visualViewport?.scale||1];
  // location is compared in memory only; it must not enter audit logs.
  const url=new URL(location.href);const chrome={title:detector.matches(document.title).length>0,url:detector.matches(location.href).length>0||[...url.searchParams].some(([k,v])=>v&&/^(?:key|api_key|access_token|refresh_token|password|secret|reset_token|invite_token|verification_token)$/i.test(k))};
  return {rects,metrics,chrome,visibility:document.visibilityState,focus:document.hasFocus(),incomplete:base.incomplete,position:base.position,location:location.href,
   text:{visibleText:texts.join('\n').slice(0,18000),visibleControls:controls.slice(0,100),note:'Sensitive content is redacted. Only visible content is listed.'}};
 };
}
