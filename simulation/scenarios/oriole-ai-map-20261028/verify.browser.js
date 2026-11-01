async(page)=>{
 const checks=[],errors=[];
 const context=await page.context().browser().newContext({viewport:{width:1440,height:1000}}),p=await context.newPage();
 p.on('pageerror',e=>errors.push(e.message));
 const check=(v,n)=>{if(!v)throw Error(n);checks.push(n)};
 const base='http://127.0.0.1:5195',url=base+'/prototypes/workflow-map/?map=oriole.ai-map-20261028';
 try{
  await p.goto(url);await p.locator('#ai-understanding').waitFor();
  check(await p.locator('[data-node]').count()===23,'Updated map has 23 source-linked steps');
  check(await p.locator('[data-follow]').count()===6,'Five employees and one client keep separate identities');
  check((await p.locator('.shared-map-status').innerText())==='Live · revision 2','Latest map is live revision 2');
  await p.locator('#ai-understanding').click();
  check(await p.locator('[data-ai-question]').count()===5,'Question ledger contains all five current questions');
  const insight=await p.locator('#dialog-content').innerText();
  check(insight.includes('Partially answered')&&insight.includes('47B')&&insight.includes('payment is not established'),'Understanding and cited partial answers remain visible');
  const source=await p.locator('#dialog-content a').first().getAttribute('href');
  check((await p.request.get(base+source)).ok(),'An exact source activity dataset resolves');
  await p.locator('#close-dialog').click();await p.locator('#notes-page').click();
  check(await p.locator('[data-ai-question]').count()===5,'Sidebar opens the actual AI question ledger');
  await p.locator('#close-dialog').click();await p.locator('#ai-provenance').click();
  check((await p.locator('#dialog-content').innerText()).includes('gpt-6.1-sol'),'Model identity and mapping receipt are inspectable');
  await p.locator('#close-dialog').click();await p.getByRole('button',{name:'Live history',exact:true}).click();
  const past=await p.locator('#dialog-content a[href*="at=1"]').getAttribute('href');
  await p.goto(base+'/prototypes/workflow-map/'+past);await p.locator('#ai-understanding').waitFor();
  check(await p.locator('[data-node]').count()===12,'Historical revision retains the original 12 steps');
  check((await p.locator('.shared-map-status').innerText())==='History · revision 1','Historical revision stays explicitly pinned');
  await p.locator('#business-loop').click();check(await p.locator('#loop-add').isDisabled(),'Historical view cannot add new improvement records');
  await p.locator('#close-dialog').click();await p.goto(url);await p.locator('#ai-understanding').waitFor();
  await p.locator('#employee-tab').click();await p.waitForTimeout(250);const own=await p.locator('[data-node]').count();
  check(own>0&&own<23,'Individual employee view works alongside the connected map');
  await p.locator('#company-tab').click();await p.waitForTimeout(250);
  await p.setViewportSize({width:390,height:844});
  await p.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth);
  check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile layout settles without document overflow');
  await p.screenshot({path:'/Users/aadityashukla/Desktop/Diagnostic Layer/test-artifacts/ai-map-20261028/ui-mobile.png',fullPage:false});
  await p.setViewportSize({width:1440,height:1000});await p.waitForTimeout(500);
  await p.screenshot({path:'/Users/aadityashukla/Desktop/Diagnostic Layer/test-artifacts/ai-map-20261028/ui-latest.png',fullPage:false});
  check(errors.length===0,'No browser runtime errors');
  return {count:checks.length,checks,errors};
 }finally{await context.close()}
}
