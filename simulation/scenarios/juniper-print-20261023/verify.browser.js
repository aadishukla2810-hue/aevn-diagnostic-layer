async(page)=>{
 const context=await page.context().browser().newContext({viewport:{width:1440,height:1000}});
 const p=await context.newPage(),checks=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const check=(condition,name)=>{if(!condition)throw Error(name);checks.push(name)};
 const base='http://127.0.0.1:5195',mapId='juniper.five-day-loop-v2',url=base+'/prototypes/workflow-map/?map='+mapId;
 try{
  await p.goto(url);await p.locator('#simulation-day').waitFor();
  check(await p.locator('[data-node]').count()===51,'Final connected map contains all 51 synthetic observations');
  check(await p.locator('[data-follow]').count()===8,'Six employees and two client avatars retain shared identity');
  await p.locator('#simulation-understanding').click();
  check((await p.locator('#dialog-content').innerText()).includes('What happens between')&&(await p.locator('#dialog-content').innerText()).includes('What confirms final customer delivery'),'Earlier answered questions and current unknowns remain in the UI ledger');
  await p.locator('#close-dialog').click();
  await p.locator('#simulation-results').click();
  check((await p.locator('#dialog-content').innerText()).includes('75%')&&(await p.locator('#dialog-content').innerText()).includes('4 extra minutes'),'Outcome view shows eligible adoption and the negative invoice result');
  await p.locator('#close-dialog').click();
  await p.locator('#business-loop').click();
  check(await p.locator('[data-loop-record]').count()===16,'Ideas, assumed trials, failures and results are visible as 16 linked records');
  check((await p.locator('#dialog-content').innerText()).includes('Invoice pilot paused'),'Failed automation stays paused in the review UI');
  await p.locator('#close-dialog').click();
  const manifest=await(await p.request.get(base+'/simulation/evidence/juniper-loop-20261023/run-summary.json')).json();
  for(const day of manifest.days){
    await p.locator('#simulation-day').selectOption(String(day.revision));
    await p.waitForURL('**&at='+day.revision);await p.locator('#simulation-day').waitFor();
    check(await p.locator('[data-node]').count()===day.observations,`Day ${day.day} opens its own historical map with ${day.observations} observations`);
  }
  check((await p.locator('.shared-map-status').innerText()).startsWith('History'),'Historical day is pinned rather than silently overwritten by live updates');
  await p.locator('#business-loop').click();check(await p.locator('#loop-add').isDisabled(),'Historical snapshot cannot add new improvement records');
  await p.locator('#close-dialog').click();
  await p.locator('[data-node]').first().click();await p.locator('[data-citation]').first().click();
  check((await p.locator('#dialog-content').innerText()).includes('no recording exists')&&await p.locator('#video-modal').isHidden(),'Dataset citation opens source details without inventing video timestamps');
  const source=await p.locator('#dialog-content a').getAttribute('href');
  check((await p.request.get(base+source)).ok(),'Exact source JSON citation is resolvable');
  await p.locator('#close-dialog').click();await p.locator('#close-peek').click();
  await p.locator('#employee-tab').click();await p.waitForFunction(()=>document.querySelectorAll('[data-node]').length<51);
  check(await p.locator('[data-node]').count()>0,'Individual employee view remains available alongside the connected map');
  await p.setViewportSize({width:390,height:844});
  await p.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth);
  check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile page has no horizontal document overflow');
  check(errors.length===0,'No browser page errors');
  return {checks,count:checks.length,errors};
 }finally{await context.close()}
}
