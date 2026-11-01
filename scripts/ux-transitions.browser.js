async (page) => {
  const ui=await page.context().newPage(), checks=[], errors=[]
  const assert=(value,label)=>{if(!value)throw new Error(label);checks.push(label)}
  await ui.addInitScript(() => localStorage.setItem('aevn-walkthrough-v1', JSON.stringify({status:'complete',index:2})))
  ui.on('pageerror',error=>errors.push(error.message))
  let state={status:'idle',native:true,permissionGranted:true,accessibilityGranted:true,captureMode:'redacted_video',elapsedSeconds:0}
  const session={name:'synthetic-motion-session',manifest:{captureMode:'redacted_video',status:'complete'},observations:[],observationCount:0,videos:[]}
  await ui.route('**/api/observer/**',async route=>{
    const url=new URL(route.request().url());let data={}
    if(url.pathname.endsWith('/installation'))data={installed:true,releaseReady:true}
    if(url.pathname.endsWith('/sessions'))data={sessions:[]}
    if(url.pathname.endsWith('/native-command')){
      const action=url.searchParams.get('action')
      if(action==='start')state={...state,status:'recording',elapsedSeconds:2}
      if(action==='pause')state={...state,status:'paused'}
      if(action==='resume')state={...state,status:'recording'}
      if(action==='stop')state={...state,status:'complete',elapsedSeconds:0,session}
      data={ok:true}
    }
    if(url.pathname.endsWith('/status'))data=state
    await route.fulfill({contentType:'application/json',body:JSON.stringify(data)})
  })
  try {
    await ui.setViewportSize({width:1440,height:1000})
    await ui.goto('http://127.0.0.1:5174/?recorder=setup')
    await ui.getByRole('button',{name:'Start recording',exact:true}).waitFor()
    await ui.waitForTimeout(650)
    const box=ui.locator('.scene-current .browser-setup')
    const toggle=ui.getByRole('button',{name:'Browser protection One-time helper setup'})
    const closed=(await box.boundingBox()).height
    await toggle.evaluate(e=>e.click()); await ui.waitForTimeout(70)
    const opening=(await box.boundingBox()).height
    await ui.waitForTimeout(500)
    const opened=(await box.boundingBox()).height
    assert(opening>closed && opening<opened,'Browser protection slides down through intermediate heights')
    await toggle.evaluate(e=>e.click());await ui.waitForTimeout(70)
    const closing=(await box.boundingBox()).height
    assert(closing>closed && closing<opened,'Browser protection slides closed through intermediate heights')
    assert(await ui.getByRole('button',{name:'Open helper folder'}).count()===0,'Closing section immediately removes hidden controls from accessibility')
    await ui.waitForTimeout(500)
    const from=await ui.locator('.recorder-modal .scene-viewport').evaluate(e=>e.getBoundingClientRect().height)
    await ui.getByRole('button',{name:/All recordings/}).evaluate(e=>e.click())
    await ui.waitForTimeout(65)
    const mid=await ui.locator('.recorder-modal .scene-viewport').evaluate(e=>({height:e.getBoundingClientRect().height,target:e.querySelector('.scene-current').getBoundingClientRect().height,ghosts:e.querySelector('.scene-outgoing').children.length,inert:e.querySelector('.scene-outgoing').inert,transform:getComputedStyle(e.querySelector('.scene-current')).transform}))
    assert(mid.height>Math.min(from,mid.target)+1 && mid.height<Math.max(from,mid.target)-1,'Popup height morphs while switching to the smaller library')
    assert(mid.ghosts===1 && mid.inert && mid.transform!=='none','Outgoing screen slides away while the new screen enters; old screen cannot receive input')
    await ui.waitForTimeout(550)
    assert(await ui.locator('.scene-outgoing > *').count()===0,'Outgoing screen is removed after transition')
    await ui.getByRole('button',{name:/All recordings/}).click()
    await ui.getByRole('button',{name:'Start recording',exact:true}).click()
    await ui.getByRole('button',{name:'Pause recording',exact:true}).waitFor()
    await ui.waitForTimeout(1600)
    assert(await ui.locator('.scene-current').evaluate(e=>e.getAnimations().length===0),'Timer and status polls do not restart page animations')
    await ui.getByRole('button',{name:'Pause recording',exact:true}).click()
    await ui.getByRole('button',{name:'Resume recording',exact:true}).click()
    await ui.getByRole('button',{name:'Stop and save',exact:true}).click()
    await ui.locator('.scene-current .recorder-results').waitFor({state:'attached'})
    assert(await ui.locator('.scene-outgoing > *').count()===1,'Recording completion slides into review')
    await ui.waitForTimeout(500)
    await ui.screenshot({path:'/tmp/aevn-motion-review-final.png'})
    await ui.keyboard.press('Escape');await ui.getByRole('dialog').waitFor({state:'detached'})
    await ui.getByRole('button',{name:'Explore demo',exact:true}).click()
    await ui.getByPlaceholder('Company name',{exact:true}).fill('Example workshop')
    await ui.getByPlaceholder('For example, accounting services for small businesses').fill('Office repairs')
    await ui.getByRole('button',{name:'Describe your work',exact:true}).evaluate(e=>e.click())
    await ui.waitForTimeout(70)
    assert(await ui.locator('.onboarding-overlay .scene-outgoing > *').count()===1,'Discovery steps use the same screen transition')
    await ui.waitForTimeout(500)
    await ui.keyboard.press('Escape');await ui.getByRole('dialog').waitFor({state:'detached'})
    await ui.setViewportSize({width:390,height:844})
    await ui.getByRole('button',{name:'Toggle navigation'}).evaluate(e=>e.click())
    await ui.waitForTimeout(70)
    const menuMid=(await ui.locator('.nav-links').boundingBox()).height
    await ui.waitForTimeout(500)
    assert(menuMid>1 && menuMid<(await ui.locator('.nav-links').boundingBox()).height,'Mobile navigation slides open')
    await ui.getByRole('button',{name:'Toggle navigation'}).click()
    await ui.waitForTimeout(500)
    await ui.emulateMedia({reducedMotion:'reduce'})
    await ui.setViewportSize({width:1440,height:1000})
    await ui.getByRole('button',{name:'Open recorder',exact:true}).first().click()
    await ui.getByRole('button',{name:/All recordings/}).click()
    assert(await ui.locator('.scene-outgoing > *').count()===0,'Reduced motion switches screens without transitional copies')
    assert(errors.length===0,'No uncaught browser errors during transitions')
    return {checks,errors}
  } finally {await ui.close()}
}
