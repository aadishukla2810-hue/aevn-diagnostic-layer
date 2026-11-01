async (page) => {
  const context = await page.context().browser().newContext({viewport:{width:1100,height:800}});
  const ui = await context.newPage(), checks=[];
  const assert=(value,label)=>{if(!value)throw new Error(label);checks.push(label)};
  try {
    await ui.addInitScript(()=>localStorage.setItem('aevn-walkthrough-v1', JSON.stringify({status:'complete',index:2})));
    await ui.goto('http://127.0.0.1:5174/');
    await ui.evaluate(async()=>{
      const {createMaskTracker}=await import('/browser-extension/masking.js');
      document.body.innerHTML=`<style>body{margin:0;background:#fff;color:#111;font:18px sans-serif}main{padding:40px}input{display:block;width:300px;height:40px;margin:12px 0 35px}section{height:600px}.scroll{height:150px;overflow:auto;width:500px}</style><main><h1>Normal work stays visible</h1><p>Documentation explains passwords and API keys.</p><label>Invoice status<input id="normal" value="Ready for review"></label><label>Password<input id="secret" type="password" value="synthetic-password"></label><label>API key<input id="api" autocomplete="off" value="sk-abcdefghijklmnopqrstuv"></label><section></section><label>Card details<input id="card" autocomplete="cc-number" value="4111111111111111"></label><section></section></main>`;
      window.testTracker=createMaskTracker();
      window.testSnapshot=()=>window.testTracker.snapshot();
      window.isCovered=id=>{const box=document.getElementById(id).getBoundingClientRect();return window.testSnapshot().rects.some(([x,y,w,h])=>x<=box.left&&y<=box.top&&x+w>=box.right&&y+h>=box.bottom)};
    });
    assert(await ui.evaluate(()=>!isCovered('normal') && isCovered('secret') && isCovered('api')), 'Normal field visible; password and labelled API field covered');
    const initial=await ui.evaluate(()=>testSnapshot());
    assert(!JSON.stringify(initial).includes('synthetic-password') && !JSON.stringify(initial).includes('sk-'), 'Geometry messages contain no values');
    await ui.evaluate(()=>document.getElementById('secret').type='text');
    assert(await ui.evaluate(()=>isCovered('secret')), 'Show password retains the same field mask');
    await ui.evaluate(()=>window.scrollTo({top:240,behavior:'instant'}));await ui.waitForTimeout(80);
    const scrolled=await ui.evaluate(()=>testSnapshot());
    assert(scrolled.fingerprint!==initial.fingerprint,'Scroll invalidates a pending capture snapshot');
    assert(await ui.evaluate(()=>isCovered('secret')&&isCovered('api')), 'Masks track field positions after scrolling');
    await ui.evaluate(()=>document.getElementById('card').scrollIntoView({behavior:'instant'}));await ui.waitForTimeout(80);
    const cardCheck=await ui.evaluate(()=>({covered:isCovered('card'),snapshot:testSnapshot()})); assert(cardCheck.covered && cardCheck.snapshot.rects.length===1,'Newly visible card is masked; offscreen masks disappear');
    await ui.evaluate(()=>{document.getElementById('card').remove();});
    assert(await ui.evaluate(()=>testSnapshot().rects.length===0),'Removing sensitive content restores the normal view');
    await ui.evaluate(()=>{
      window.scrollTo({top:0,behavior:'instant'});const root=document.createElement('div');root.id='shadow';document.querySelector('main').prepend(root);
      root.attachShadow({mode:'open'}).innerHTML='<label>Verification code<input autocomplete="one-time-code" value="123456"></label>';
    });await ui.waitForTimeout(80);
    assert(await ui.evaluate(()=>testSnapshot().rects.length>=1),'Open shadow-root sensitive fields are inspected');
    const before=await ui.evaluate(()=>testSnapshot().fingerprint);
    await ui.evaluate(()=>document.getElementById('shadow').style.transform='translateY(75px)');
    assert(await ui.evaluate(before=>testSnapshot().fingerprint!==before,before),'Layout changes invalidate old geometry');
    await ui.evaluate(()=>{document.querySelector('main').innerHTML='<h1>Normal work</h1><p>How password fields work</p><iframe id="foreign" sandbox srcdoc="Private embedded page" style="width:300px;height:120px;border:0"></iframe>'});
    await ui.waitForFunction(()=>document.getElementById('foreign').contentDocument===null);
    assert(await ui.evaluate(()=>testSnapshot().rects.length===1 && testSnapshot().rects[0][2]<400),'Uninspectable iframe hides only its own area');
    await ui.evaluate(()=>document.getElementById('foreign').remove());
    assert(await ui.evaluate(()=>testSnapshot().rects.length===0),'Ordinary password documentation does not hide the page');
    await ui.evaluate(()=>{document.querySelector('main').innerHTML='<div id="nested" style="height:150px;overflow:auto"><div style="height:600px"><input type="password" id="nested-secret" value="synthetic-only"></div></div><p>Normal work beneath the scroller</p>'});
    assert(await ui.evaluate(()=>testSnapshot().rects.length===1),'Sensitive field in a nested scroller is masked');
    await ui.evaluate(()=>document.getElementById('nested').scrollTop=250);
    assert(await ui.evaluate(()=>testSnapshot().rects.length===0),'Nested scrolling removes offscreen masks without covering surrounding work');
    return {checks};
  } finally {await context.close()}
}
