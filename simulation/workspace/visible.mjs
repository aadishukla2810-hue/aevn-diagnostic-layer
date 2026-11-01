// Runs inside the browser. Only visible text/control geometry is returned:
// offscreen accessibility nodes must not tempt an agent into imaginary clicks.
export function visiblePage(){
 const intersects=r=>r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth;
 const shown=e=>{const s=getComputedStyle(e);return s.visibility!=='hidden'&&s.display!=='none'&&s.opacity!=='0';};
 const text=[],walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let node,count=0;
 while((node=walker.nextNode())&&count++<30000){
  const value=node.textContent.trim(),parent=node.parentElement;
  if(!value||!parent||parent.closest('script,style,noscript,textarea')||!shown(parent))continue;
  const range=document.createRange();range.selectNodeContents(node);
  if([...range.getClientRects()].some(intersects))text.push(value);
 }
 const controls=[];
 for(const e of document.querySelectorAll('input:not([type=hidden]),textarea,select,button,a,[role=button],[contenteditable]')){
  const r=e.getBoundingClientRect();if(!intersects(r)||!shown(e))continue;
  const x=Math.round((Math.max(0,r.left)+Math.min(innerWidth,r.right))/2),y=Math.round((Math.max(0,r.top)+Math.min(innerHeight,r.bottom))/2);
  const hit=document.elementFromPoint(x,y);if(hit!==e&&!e.contains(hit))continue;
  controls.push({tag:e.tagName.toLowerCase(),label:e.getAttribute('aria-label')||e.getAttribute('placeholder')||e.innerText||e.name||''});
 }
 return {visibleText:text.join('\n').slice(0,18000),visibleControls:controls.slice(0,100),note:'Only currently visible content is listed. Use the desktop screenshot to locate controls. Scroll to reveal more.'};
}
export function focusedEditable(){
 let e=document.activeElement;
 while(e?.shadowRoot?.activeElement)e=e.shadowRoot.activeElement;
 const r=e?.getBoundingClientRect(),visible=r&&r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;
 return !!(document.hasFocus()&&visible&&!e.disabled&&!e.readOnly&&
  (e.isContentEditable||e.tagName==='TEXTAREA'||(e.tagName==='INPUT'&&!['button','submit','reset','checkbox','radio','hidden','file'].includes(e.type))));
}
