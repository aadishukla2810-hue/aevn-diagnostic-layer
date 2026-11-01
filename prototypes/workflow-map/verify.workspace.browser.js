async(page)=>{
 const c=await page.context().browser().newContext({viewport:{width:1440,height:1000}}),p=await c.newPage(),checks=[],errors=[];
 const check=(v,n)=>{if(!v)throw Error(n);checks.push(n)};p.on('pageerror',e=>errors.push(e.message));
 try{
 await p.goto('http://127.0.0.1:5184/prototypes/workflow-map/');
 check(await p.locator('#step-peek').evaluate(e=>e.inert),'Step peek starts closed and outside keyboard navigation');
 await p.locator('[data-explore=off-screen]').click();await p.waitForTimeout(400);
 check(await p.locator('#company-tab').getAttribute('aria-selected')==='true'&&await p.locator('.search-result').count()===2,'Physical-work shortcut opens connected view and finds two reported steps');
 await p.locator('[data-result=return]').click();await p.locator('#step-peek').waitFor({state:'visible'});
 check((await p.locator('#detail').innerText()).includes('Return the drills'),'Search result opens matching evidence peek');
 await p.keyboard.press('Escape');await p.waitForTimeout(350);check(await p.locator('#step-peek').evaluate(e=>e.inert),'Escape closes peek and removes its controls from keyboard navigation');
 await p.locator('[data-explore=unconfirmed]').click();check(await p.locator('.search-result').count()===2,'Unconfirmed filter finds finance and stock requests');
 await p.locator('#reset-search').click();check(await p.locator('.node.search-muted').count()===0&&await p.locator('#search-results').isHidden(),'Clear search restores all nodes');
 await p.keyboard.press('/');check(await p.locator('#map-query').evaluate(e=>e===document.activeElement),'Slash focuses local map search');
 await p.locator('#map-query').fill('Morgan');await p.locator('#map-search').evaluate(e=>e.requestSubmit());check(await p.locator('.search-result').count()===3,'Search finds steps by participant');
 await p.locator('#map-query').fill('<img src=x onerror=alert(1)>');await p.locator('#map-search').evaluate(e=>e.requestSubmit());check(await p.locator('#search-results img').count()===0&&(await p.locator('#search-results').innerText()).includes('No matching'),'Unmatched input is handled without injecting HTML');await p.locator('#reset-search').click();
 await p.locator('#employee-tab').click();await p.waitForTimeout(350);await p.locator('[data-node=proof]').click();await p.locator('#ask-context').click();await p.locator('#context-question').fill('QA: how was this check recorded?');await p.getByRole('button',{name:'Save question / answer'}).click();await p.locator('#close-peek').click();await p.locator('#company-tab').click();await p.waitForTimeout(350);await p.locator('#notes-page').click();await p.locator('[data-context-node=proof]').click();await p.locator('#step-peek').waitFor({state:'visible'});
 check((await p.locator('#detail').innerText()).includes('QA: how was this check recorded?'),'Context library navigates to original step and preserves its note across modes');await p.locator('#close-peek').click();
 await p.locator('#sources-page').click();check((await p.locator('#dialog-content').innerText()).includes('08:16'),'Source library exposes real recording duration');await p.locator('#play-source').click();await p.waitForFunction(()=>document.querySelector('video').readyState>=1);check(await p.locator('video').evaluate(v=>v.videoWidth===1920&&v.currentTime<1),'Source library opens actual video from start');await p.keyboard.press('Escape');
 await p.locator('[data-follow=taylor]').click();check(!await p.locator('#sidebar').evaluate(e=>e.inert),'Following a person keeps desktop navigation available');
 await p.locator('#open-sidebar').click();check(await p.locator('#sidebar').evaluate(e=>e.inert),'Collapsed sidebar cannot trap keyboard focus');
 await p.setViewportSize({width:390,height:844});await p.waitForTimeout(300);await p.locator('#open-sidebar').click();check(!await p.locator('#sidebar').evaluate(e=>e.inert),'Mobile drawer can open after desktop sidebar collapse');
 await p.locator('[data-follow=riley]').click();check(await p.locator('#sidebar').evaluate(e=>e.inert)&&await p.locator('#sidebar-scrim').isHidden(),'Choosing a person dismisses the mobile drawer');
 check(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth),'New layout has no mobile horizontal overflow');
 await p.locator('#fit').click();await p.locator('[data-node=review]').click();await p.locator('#step-peek').waitFor({state:'visible'});await p.screenshot({path:'prototypes/workflow-map/document-mobile-peek.png'});await p.locator('#close-peek').click();await p.waitForTimeout(350);await p.screenshot({path:'prototypes/workflow-map/document-mobile.png',fullPage:true});
 check(errors.length===0,'No page errors in new interactions');return {passed:checks.length,checks,errors,isolatedBrowserContext:true};
 }finally{await c.close()}
}
