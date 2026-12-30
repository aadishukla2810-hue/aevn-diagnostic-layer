async(page)=>{
 const context=await page.context().browser().newContext({viewport:{width:1440,height:1000}}),p=await context.newPage();
 const checks=[],errors=[],base='http://127.0.0.1:5195',url=base+'/prototypes/workflow-map/?map=verification.company-loop';
 p.on('pageerror',e=>errors.push(e.message));const check=(v,name)=>{if(!v)throw Error(name);checks.push(name)};
 const read=()=>p.locator('[data-node]').first().evaluate(e=>({id:e.dataset.node,x:parseFloat(e.style.left),y:parseFloat(e.style.top),angle:parseFloat(e.style.getPropertyValue('--card-angle')),width:parseFloat(getComputedStyle(e).width)}));
 const close=(a,b)=>Math.abs(a-b)<.3;
 async function move(dx,dy){const box=await p.locator('[data-node]').first().boundingBox();await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.mouse.move(box.x+box.width/2+dx,box.y+box.height/2+dy,{steps:14});await p.mouse.up();await p.waitForTimeout(850)}
 try{
  await p.goto(url);await p.locator('.shared-map-status').waitFor();await p.waitForTimeout(400);
  const beforeState=await(await p.request.get(base+'/api/company-maps/verification.company-loop')).json();
  const original=await read(),scale=Number(await p.locator('#zoom-label').innerText().then(t=>t.replace('%','')))/100;
  const originalEdge=await p.locator('[data-edge-from]').first().getAttribute('d');
  await move(100,50);const moved=await read();
  check(close(moved.x-original.x,100/scale)&&close(moved.y-original.y,50/scale),'Mouse drag places the card correctly at the current zoom');
  check(moved.width===original.width&&moved.width===225,'Card width stays exactly 225 CSS pixels');
  check(Math.abs(moved.angle)<.05,'Temporary drag tilt settles back after release');
  check(!await p.locator('#step-peek').evaluate(e=>e.classList.contains('open')),'Dragging never opens the details panel');
  check(await p.locator('[data-edge-from]').first().getAttribute('d')!==originalEdge,'Connected paths follow the moved card');
  const box=await p.locator('[data-node]').first().boundingBox(),cx=box.x+box.width/2,cy=box.y+box.height/2,r=box.width*.36;
  await p.keyboard.down('Alt');await p.mouse.move(cx+r,cy);await p.mouse.down();
  for(let i=1;i<=16;i++)await p.mouse.move(cx+r*Math.cos(i/16*Math.PI/2),cy+r*Math.sin(i/16*Math.PI/2));
  await p.mouse.up();await p.keyboard.up('Alt');await p.waitForTimeout(850);
  const turned=await read();check(close(turned.angle,90)&&close(turned.x,moved.x)&&close(turned.y,moved.y),'Alt-drag freely rotates around the card center without moving it');
  const connectionError=await p.locator('[data-edge-from]').first().evaluate(path=>{
    const a=document.querySelector(`[data-node="${CSS.escape(path.dataset.edgeFrom)}"]`),b=document.querySelector(`[data-node="${CSS.escape(path.dataset.edgeTo)}"]`);
    const x=parseFloat(a.style.left),y=parseFloat(a.style.top),w=a.offsetWidth,h=a.offsetHeight,angle=parseFloat(a.style.getPropertyValue('--card-angle'))*Math.PI/180;
    const dx=parseFloat(b.style.left)+b.offsetWidth/2-(x+w/2),dy=parseFloat(b.style.top)+b.offsetHeight/2-(y+h/2),horizontal=Math.abs(dx)>Math.abs(dy),sign=(horizontal?dx:dy)>=0?1:-1;
    const ox=horizontal?sign*w/2:0,oy=horizontal?0:sign*h/2;
    const expected={x:x+w/2+ox*Math.cos(angle)-oy*Math.sin(angle),y:y+h/2+ox*Math.sin(angle)+oy*Math.cos(angle)},start=path.getPointAtLength(0);
    return Math.hypot(expected.x-start.x,expected.y-start.y);
  });
  check(connectionError<.1,'Connection endpoint remains attached to the rotated card boundary');
  await p.reload();await p.locator('.shared-map-status').waitFor();const restored=await read();
  check(close(restored.x,turned.x)&&close(restored.y,turned.y)&&close(restored.angle,turned.angle),'Position and deliberate rotation survive reload');
  await p.locator('[data-node]').first().focus();await p.keyboard.press('ArrowRight');await p.waitForTimeout(700);
  check(close((await read()).x,restored.x+10),'Focused cards can be moved with the keyboard');
  await p.locator('#employee-tab').click();await p.waitForFunction(()=>document.querySelector('#employee-tab').getAttribute('aria-selected')==='true'&&document.querySelectorAll('[data-node]').length===1);
  check(close((await read()).x,40)&&close((await read()).angle,0),'Individual employee view has its own layout');
  await p.locator('#company-tab').click();await p.waitForTimeout(400);check(close((await read()).x,restored.x+10),'Switching back preserves the connected-map layout');
  await p.locator('#reset-card-layout').click();const reset=await read();check(close(reset.x,original.x)&&close(reset.y,original.y)&&close(reset.angle,0),'Reset restores the original layout and rotation');
  await p.locator('#zoom-out').click();const zoom=await p.locator('.graph-world').evaluate(e=>new DOMMatrixReadOnly(getComputedStyle(e).transform).a);const preZoom=await read();
  await move(72,36);check(close((await read()).x-preZoom.x,72/zoom),'Dragging stays accurate after changing zoom');
  await p.locator('#reset-card-layout').click();await p.locator('#rotate-cards').click();
  const rotateBox=await p.locator('[data-node]').first().boundingBox();await p.mouse.move(rotateBox.x+rotateBox.width/2,rotateBox.y+rotateBox.height/2);await p.mouse.down();await p.mouse.move(rotateBox.x+rotateBox.width/2+50,rotateBox.y+rotateBox.height/2,{steps:10});await p.mouse.up();await p.waitForTimeout(850);
  check(Math.abs((await read()).angle)>20,'Rotation toggle provides rotation without a modifier key');
  await p.locator('#rotate-cards').click();await p.locator('#reset-card-layout').click();
  const beforeCancel=await read(),cancelBox=await p.locator('[data-node]').first().boundingBox();await p.mouse.move(cancelBox.x+cancelBox.width/2,cancelBox.y+cancelBox.height/2);await p.mouse.down();await p.mouse.move(cancelBox.x+cancelBox.width/2+60,cancelBox.y+cancelBox.height/2+40,{steps:8});await p.keyboard.press('Escape');await p.mouse.up();await p.waitForTimeout(850);
  check(close((await read()).x,beforeCancel.x)&&close((await read()).y,beforeCancel.y),'Escape cancels a drag without saving its unfinished position');
  await p.emulateMedia({reducedMotion:'reduce'});await move(36,18);check(Math.abs((await read()).angle)<.01,'Reduced motion removes incidental tilt while preserving movement');
  const afterState=await(await p.request.get(base+'/api/company-maps/verification.company-loop')).json();check(JSON.stringify(beforeState)===JSON.stringify(afterState),'Layout edits never change evidence or shared map state');
  check(errors.length===0,'No browser errors');return{checks,count:checks.length,errors};
 }finally{await context.close()}
}
