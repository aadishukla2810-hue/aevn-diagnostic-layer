async(page)=>{
 const context=await page.context().browser().newContext({viewport:{width:1440,height:1000}});
 const p=await context.newPage(),checks=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const assert=(ok,name)=>{if(!ok)throw Error(name);checks.push(name)};
 try{
 await p.goto('http://127.0.0.1:5184/prototypes/workflow-map/?example=returns');
 await p.locator('#sign-in').click();await p.locator('[data-signin=riley]').click();await p.locator('#account-profile').click();
 await p.getByRole('button',{name:'Ember avatar',exact:true}).click();await p.getByRole('button',{name:'Save my profile'}).click();
 assert(await p.locator('[data-person-avatar=riley]').evaluateAll(es=>es.length>3&&es.every(e=>e.dataset.avatar==='2')),'Avatar updates throughout employee view');
 await p.locator('#company-tab').click();await p.waitForTimeout(300);
 assert(await p.locator('[data-person-avatar=riley]').evaluateAll(es=>es.every(e=>e.dataset.avatar==='2')),'Avatar consistent in connected view');
 await p.reload();assert(await p.locator('#account-profile').isVisible(),'Demo session persists');assert(await p.locator('[data-person-avatar=riley]').evaluateAll(es=>es.every(e=>e.dataset.avatar==='2')),'Avatar survives reload');
 await p.locator('#company-tab').click();await p.waitForTimeout(250);await p.locator('[data-node=return]').click();await p.locator('#step-peek').waitFor({state:'visible'});assert((await p.locator('#detail').innerText()).includes('not directly filmed'),'Physical client activity remains attributed');
 await p.locator('#add-context').click();await p.locator('#context-author').selectOption('morgan');await p.locator('#context-type').fill('Client interview');await p.locator('#context-answer').fill('QA answer: the drills were left in the overnight return area.');await p.locator('#context-reference').fill('Synthetic QA interview note');await p.getByRole('button',{name:'Save evidence',exact:true}).click();
 assert((await p.locator('.context-item').innerText()).includes('Morgan'),'Answer retains client attribution');assert((await p.locator('#detail .status-label').innerText()).includes('Reported'),'Answer does not auto-verify physical event');
 await p.locator('[data-node=finance]').click();await p.locator('#ask-context').click();await p.getByRole('button',{name:'Save question / answer'}).click();assert((await p.locator('.context-item').innerText()).includes('not sent to anyone'),'Question stays an unsent local draft');
 await p.locator('#account-profile').click();await p.locator('#sign-out').click();await p.locator('#sign-up').click();await p.locator('#profile-name').fill('John QA');await p.locator('#profile-role').fill('Operations');await p.getByRole('button',{name:'Fern avatar',exact:true}).click();await p.getByRole('button',{name:'Create demo profile'}).click();await p.locator('.empty-graph').waitFor();assert(await p.locator('.empty-graph').isVisible(),'New profile opens its empty employee view');
 await p.locator('#empty-add').click();await p.locator('#activity-title').fill('Physical return check QA');await p.locator('#activity-description').fill('Employee checks the item with the client.');await p.locator('[name=participant][value=morgan]').check();await p.locator('#activity-evidence').fill('Synthetic participant report; not independently verified.');await p.getByRole('button',{name:'Add to the map'}).click();
 assert(await p.locator('[data-node]').count()===1,'Activity created in new employee view');assert(await p.locator('.node [data-person-avatar=morgan]').count()===1,'Client avatar appears on shared activity');
 await p.reload();const state=await p.evaluate(()=>JSON.parse(localStorage.getItem('aevn.workflow-people.v1')));assert(state.added.length===1&&state.contexts.length===2&&state.people.length===7,'Profiles, activity and evidence persist');assert((await p.locator('#canvas-eyebrow').innerText()).includes('John QA'),'Personal view restored on reload');
 await p.locator('#company-tab').click();await p.waitForTimeout(300);assert(await p.locator('[data-node]').count()===9,'Added activity reaches connected map');await p.locator('#walk').click();assert((await p.locator('#walk').innerText()).includes('Pause'),'Guided flow starts');await p.waitForTimeout(3400);assert((await p.locator('#walk').innerText()).includes('2/9'),'Guided flow advances');await p.locator('#walk').click();assert((await p.locator('#walk').innerText()).includes('Walk'),'Guided flow pauses');
 await p.locator('[data-follow=morgan]').click();assert(await p.locator('.node.dimmed').count()>0,'Person focus highlights relevant connections');await p.locator('#clear-focus').click();assert(await p.locator('.node.dimmed').count()===0,'Show everyone restores map');
 await p.locator('[data-node=correct]').click();
 await p.locator('.sample-time').filter({hasText:'05:01'}).waitFor({state:'visible',timeout:4000});
 assert(await p.locator('#video').getAttribute('src')===null,'Example preserves the citation time without loading unavailable video');
 await p.keyboard.press('Escape');
 await p.locator('#employee-tab').focus();await p.keyboard.press('ArrowLeft');await p.waitForTimeout(250);assert(await p.locator('#employee-tab').getAttribute('aria-selected')==='true','Mode keyboard navigation works');
 await p.setViewportSize({width:390,height:844});await p.waitForTimeout(200);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile has no document overflow');if(await p.locator('#close-peek').isVisible())await p.locator('#close-peek').click();await p.locator('#open-sidebar').click();await p.locator('#account-profile').click();await p.locator('#profile-name').fill('<img src=x onerror=alert(1)>');await p.getByRole('button',{name:'Save my profile'}).click();assert(await p.locator('#account-profile img').count()===0,'User names render as text, not HTML');
 await p.emulateMedia({reducedMotion:'reduce'});assert(await p.locator('.detail-content').evaluate(e=>getComputedStyle(e).animationName==='none'),'Reduced motion respected');
 assert(errors.length===0,'No page errors');return {passed:checks.length,checks,errors,isolatedBrowserContext:true};
 }finally{await context.close()}
}
