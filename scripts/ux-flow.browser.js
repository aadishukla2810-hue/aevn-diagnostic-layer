async (page) => {
  const checks = []
  const errors = []
  const ui = await page.context().newPage()
  await ui.addInitScript(() => localStorage.setItem('aevn-walkthrough-v1', JSON.stringify({status:'complete',index:2})))
  ui.on('pageerror', e => errors.push(e.message))
  const assert = (ok, label) => { if (!ok) throw new Error(label); checks.push(label) }
  const commands = []
  let installed = false
  let allowed = false
  let fields = false
  let state = {status:'idle', native:false, captureMode:'redacted_video',elapsedSeconds:0}
  const session = {name:'synthetic-ui-review',manifest:{captureMode:'redacted_video',status:'complete'},observations:[{type:'privacy_suppressed',sessionOffsetSeconds:4}],observationCount:1,reviewUrl:null,videos:[]}
  await ui.route('**/api/observer/**', async route => {
    const url = new URL(route.request().url())
    let response = {}
    if(url.pathname.endsWith('/installation')) response = {installed}
    else if(url.pathname.endsWith('/status')) response = {...state,permissionGranted:allowed,accessibilityGranted:fields}
    else if(url.pathname.endsWith('/sessions')) response = {sessions:[]}
    else if(url.pathname.endsWith('/install')) {installed=true;state={...state,status:'permission_required',native:true}; response={installed:true}}
    else if(url.pathname.endsWith('/browser-helper')) response={ok:true}
    else if(url.pathname.endsWith('/native-command')) {
      const action=url.searchParams.get('action'); commands.push(action)
      if(action==='allow') state={...state,permissionRequested:true,status:'permission_required'}
      if(action==='check-permission') { if(!allowed){allowed=true;state={...state,status:'privacy_setup_required'}} else {fields=true;state={...state,status:'idle'}} }
      if(action==='start') { if(!fields) state={...state,status:'privacy_setup_required'}; else state={...state,status:'recording',elapsedSeconds:12,updatedAt:new Date().toISOString()} }
      if(action==='pause') state={...state,status:'paused',elapsedSeconds:12,updatedAt:new Date().toISOString()}
      if(action==='resume') state={...state,status:'recording',elapsedSeconds:12,updatedAt:new Date().toISOString()}
      if(action==='stop') state={...state,status:'complete',elapsedSeconds:0,session}
      if(action==='prepare') state={...state,status:'idle',session:null,elapsedSeconds:0}
      response={ok:true}
    }
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(response)})
  })
  await ui.route('**/downloads/*.dmg', route=>route.fulfill({status:200,body:'synthetic installer response'}))
  await ui.setViewportSize({width:1440,height:1000})
  await ui.goto('http://127.0.0.1:5174/?recorder=setup')
  await ui.getByRole('button',{name:'Download for macOS',exact:true}).waitFor()
  assert(await ui.getByRole('button',{name:'Start recording',exact:true}).count()===0,'No Start before installation or permissions')
  await ui.screenshot({path:'/tmp/aevn-setup-install.png',animations:'disabled'})
  await ui.getByRole('button',{name:'Download for macOS',exact:true}).click()
  await ui.getByRole('button',{name:'Allow Screen Recording',exact:true}).waitFor()
  assert(!commands.includes('start'),'Install stays idle')
  await ui.getByRole('button',{name:'Allow Screen Recording',exact:true}).click()
  await ui.getByRole('button',{name:'I allowed it · check again',exact:true}).waitFor()
  await ui.screenshot({path:'/tmp/aevn-setup-permission.png',animations:'disabled'})
  await ui.getByRole('button',{name:'I allowed it · check again',exact:true}).click()
  await ui.getByRole('button',{name:'Open Accessibility settings',exact:true}).waitFor()
  assert(await ui.getByRole('button',{name:'Start recording',exact:true}).count()===0,'Accessibility step has no recording action')
  await ui.getByRole('button',{name:'I enabled it · check again',exact:true}).click()
  await ui.getByRole('button',{name:'Start recording',exact:true}).waitFor()
  assert(!commands.includes('start'),'Permission approval stays idle')
  await ui.getByRole('button',{name:'Browser protection One-time helper setup'}).click()
  await ui.getByRole('button',{name:'Open helper folder'}).click()
  await ui.getByText(/Helper folder opened in Finder/).waitFor()
  checks.push('Browser setup is reachable and has a working folder action')
  await ui.getByRole('button',{name:'Start recording',exact:true}).click()
  await ui.getByRole('button',{name:'Pause recording',exact:true}).waitFor()
  await ui.screenshot({path:'/tmp/aevn-recording.png',animations:'disabled'})
  await ui.getByRole('button',{name:'Pause recording',exact:true}).click()
  await ui.getByRole('button',{name:'Resume recording',exact:true}).waitFor()
  assert((await ui.locator('.recording-meta strong').first().innerText())==='00:00:12','Paused timer shows native active time')
  await ui.reload()
  await ui.getByRole('button',{name:'Resume recording',exact:true}).waitFor()
  assert((await ui.locator('.recording-meta strong').first().innerText())==='00:00:12','Paused time survives page reload')
  await ui.screenshot({path:'/tmp/aevn-paused.png',animations:'disabled'})
  await ui.getByRole('button',{name:'Resume recording',exact:true}).click()
  await ui.getByRole('button',{name:'Pause recording',exact:true}).waitFor()
  await ui.getByRole('button',{name:'Stop and save',exact:true}).click()
  await ui.getByText('Your recording is ready.',{exact:true}).waitFor()
  await ui.getByRole('button',{name:'Activity',exact:true}).click()
  await ui.getByText('Private content hidden',{exact:true}).waitFor()
  await ui.getByRole('button',{name:'Privacy details',exact:true}).click()
  await ui.getByText('Saved on this Mac',{exact:true}).waitFor()
  assert(await ui.getByRole('button',{name:'Agent context',exact:true}).count()===0,'Protected review shows relevant tabs, not legacy previews')
  await ui.screenshot({path:'/tmp/aevn-review.png',animations:'disabled'})
  await ui.getByRole('button',{name:'New recording',exact:true}).click()
  await ui.getByRole('button',{name:'Start recording',exact:true}).waitFor()
  assert(commands.filter(x=>x==='start').length===1,'Stop and new-session action do not auto-start')
  state={...state,status:'complete',session:null}
  await ui.reload()
  await ui.getByRole('button',{name:'Start recording',exact:true}).waitFor()
  checks.push('Missing old session recovers to ready instead of empty modal')
  for (const width of [390,768,1440]) {
    await ui.setViewportSize({width,height:844})
    await ui.screenshot({path:`/tmp/aevn-ready-${width}.png`,animations:'disabled'})
    assert(await ui.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll('.recorder-modal')].every(e=>e.scrollWidth<=e.clientWidth+1)),`Recorder has no horizontal overflow at ${width}px`)
  }
  await ui.keyboard.press('Escape')
  await ui.getByRole('dialog').waitFor({state:'detached'})
  assert(await ui.getByRole('dialog').count()===0,'Escape closes recorder')
  assert(await ui.evaluate(()=>getComputedStyle(document.body).overflow!=='hidden'),'Closing recorder restores page scrolling')
  await ui.getByRole('button',{name:'Open recorder',exact:true}).first().click()
  await ui.getByRole('button',{name:'Start recording',exact:true}).waitFor()
  const focusables=ui.locator('.recorder-overlay button:visible:not(:disabled):not([inert] *), .recorder-overlay summary:visible')
  await focusables.last().focus()
  await ui.keyboard.press('Tab')
  assert(await focusables.first().evaluate(e=>e===document.activeElement),'Dialog contains keyboard focus')
  assert(errors.length===0,'No uncaught browser errors')
  await ui.close()
  return {checks,commands,errors}
}
