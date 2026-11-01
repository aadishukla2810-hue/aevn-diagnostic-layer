async (page) => {
  // Real Chromium extension and captureVisibleTab; only the native transport is
  // replaced. The separate native self-test checks masking and encoded pixels.
  const context = await page.context().browser().browserType().launchPersistentContext(
    '/tmp/aevn-extension-privacy-test', {
      headless: true,
      executablePath: '/Users/aadityashukla/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
      ignoreDefaultArgs: ['--disable-extensions'],
      args: ['--disable-extensions-except=/Users/aadityashukla/Desktop/Diagnostic Layer/browser-extension',
        '--load-extension=/Users/aadityashukla/Desktop/Diagnostic Layer/browser-extension'],
      viewport: { width: 1100, height: 800 }
    });
  try {
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    await worker.evaluate(() => {
      globalThis.frames = [];
      chrome.runtime.sendNativeMessage = async (_host, message) => {
        if (message.kind === 'ping') return { ok: true, recording: true };
        if (message.kind === 'frame') frames.push({rects:message.rects,viewport:message.viewport,bytes:message.image.length});
        return { ok: true };
      };
    });
    const p = await context.newPage();
    await p.route('http://127.0.0.1:5174/aevn-privacy-fixture', route => route.fulfill({
      contentType: 'text/html', body: '<style>body{margin:0;font:22px sans-serif;background:white;color:black}main{padding:35px}input{display:block;width:400px;height:45px;margin:15px 0}</style><main><h1>Visible workflow</h1><label>Invoice status<input id="normal" value="Approved"></label><label>Password<input id="secret" type="password" value="synthetic-only"></label><div style="height:1600px"></div></main>'
    }));
    await p.goto('http://127.0.0.1:5174/aevn-privacy-fixture');
    const next = async predicate => {
      const start=Date.now();
      while (Date.now()-start<8000) {
        const frame=await worker.evaluate(()=>frames.at(-1));
        if(frame && predicate(frame)) return frame;
        await p.waitForTimeout(100);
      }
      throw new Error('No matching real browser capture: '+JSON.stringify(await worker.evaluate(()=>frames)));
    };
    const initial = await next(frame=>frame.rects.length===1);
    if(initial.bytes<1000) throw new Error('Missing screenshot pixels');
    await p.evaluate(()=>window.scrollTo(0,120));
    const scrolled=await next(frame=>frame.rects.length===1 && Math.abs(frame.rects[0][1]-(initial.rects[0][1]-120))<1);
    await p.evaluate(()=>document.getElementById('secret').type='text');
    await worker.evaluate(()=>frames=[]);
    await next(frame=>frame.rects.length===1);
    await p.evaluate(()=>document.getElementById('secret').remove());
    await next(frame=>frame.rects.length===0);
    return {passed:true,checks:['Real extension loads','Real screenshot has pixels','Sensitive field only','Scroll follows field by 120 CSS pixels','Password reveal remains masked','Removing field clears mask'],initialY:initial.rects[0][1],scrolledY:scrolled.rects[0][1]};
  } finally {await context.close();}
}
