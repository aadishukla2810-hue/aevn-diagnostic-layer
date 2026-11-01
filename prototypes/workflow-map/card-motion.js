// Local presentation only: moving a card never changes map facts or relationships.
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const radians=degrees=>degrees*Math.PI/180;
const normalize=degrees=>((degrees+180)%360+360)%360-180;
const finite=value=>Number.isFinite(value)&&Math.abs(value)<1e6;

export function connectCards(a,b){
  const center=s=>({x:s.x+s.width/2,y:s.y+s.height/2});
  const ac=center(a),bc=center(b),dx=bc.x-ac.x,dy=bc.y-ac.y;
  const horizontal=Math.abs(dx)>Math.abs(dy);
  const anchor=(s,c,sign)=>{
    const angle=radians(s.angle),x=horizontal?sign*s.width/2:0,y=horizontal?0:sign*s.height/2;
    return{x:c.x+x*Math.cos(angle)-y*Math.sin(angle),y:c.y+x*Math.sin(angle)+y*Math.cos(angle)};
  };
  const sign=(horizontal?dx:dy)>=0?1:-1;
  const start=anchor(a,ac,sign),end=anchor(b,bc,-sign);
  const reach=clamp(Math.hypot(dx,dy)*.35,35,160);
  const tangent=(s,direction)=>{
    const angle=radians(s.angle),x=horizontal?direction*reach:0,y=horizontal?0:direction*reach;
    return{x:x*Math.cos(angle)-y*Math.sin(angle),y:x*Math.sin(angle)+y*Math.cos(angle)};
  };
  const first=tangent(a,sign),last=tangent(b,-sign);
  return{d:`M${start.x} ${start.y}C${start.x+first.x} ${start.y+first.y},${end.x+last.x} ${end.y+last.y},${end.x} ${end.y}`,labelX:(start.x+end.x)/2,labelY:(start.y+end.y)/2-9};
}

export function createCardMotion({graph,viewport,storageKey,getScale,getViewKey,onStart,onStorageError}){
  let layouts={};try{const saved=JSON.parse(localStorage.getItem(storageKey)||'{}');if(saved?.version===1&&saved.views&&typeof saved.views==='object')layouts=saved.views}catch{}
  let view='',positions=[],states=new Map(),edges=[],active=null,frame=0,lastFrame=0,rotateMode=false,suppressed=null;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function viewLayout(key){const candidate=Object.hasOwn(layouts,key)?layouts[key]:null;return candidate&&typeof candidate==='object'&&!Array.isArray(candidate)?candidate:{}}
  function currentLayout(){return viewLayout(view);}
  function save(state){
    const values={...currentLayout(),[state.id]:{x:state.tx,y:state.ty,angle:normalize(state.ta)}};
    Object.defineProperty(layouts,view,{value:values,enumerable:true,configurable:true,writable:true});
    try{localStorage.setItem(storageKey,JSON.stringify({version:1,views:layouts}))}catch{onStorageError?.()}
  }
  function render(){
    for(const s of states.values()){
      s.element.style.left=s.x+'px';s.element.style.top=s.y+'px';s.element.style.setProperty('--card-angle',s.angle+'deg');
      s.position[1]=s.x;s.position[2]=s.y;s.position[3]=s.angle;
    }
    for(const e of edges){const a=states.get(e.from),b=states.get(e.to);if(!a||!b)continue;const path=connectCards(a,b);e.element.setAttribute('d',path.d);if(e.label){e.label.setAttribute('x',path.labelX);e.label.setAttribute('y',path.labelY)}}
  }
  function step(now){
    frame=0;const dt=Math.min((now-(lastFrame||now-16))/1000,.032);lastFrame=now;let moving=false;
    for(const s of states.values()){
      if(reduced.matches){s.x=s.tx;s.y=s.ty;s.angle=s.ta;s.vx=s.vy=s.va=0;continue}
      for(const [field,target,velocity,spring,damping] of [['x','tx','vx',340,27],['y','ty','vy',340,27],['angle','ta','va',240,21]]){
        s[velocity]+=((s[target]-s[field])*spring-s[velocity]*damping)*dt;s[field]+=s[velocity]*dt;
        if(Math.abs(s[target]-s[field])<.02&&Math.abs(s[velocity])<.06){s[field]=s[target];s[velocity]=0}else moving=true;
      }
    }
    render();if(moving)frame=requestAnimationFrame(step);else lastFrame=0;
  }
  function animate(){if(!frame){lastFrame=0;frame=requestAnimationFrame(step)}}
  function finish(cancel=false){
    if(!active)return;const drag=active;active=null;const s=drag.state;
    if(drag.started){
      if(cancel){s.tx=drag.x;s.ty=drag.y;s.ta=drag.angle}else if(!drag.rotating)s.ta=drag.angle;
      if(!cancel)save(s);
      suppressed={id:s.id,until:performance.now()+500};animate();
    }
    s.element.classList.remove('card-dragging');viewport.classList.remove('moving-card');
    if(s.element.hasPointerCapture(drag.pointerId))s.element.releasePointerCapture(drag.pointerId);
  }
  function update(event){
    if(!active||event.pointerId!==active.pointerId)return;
    const drag=active,s=drag.state,dx=event.clientX-drag.clientX,dy=event.clientY-drag.clientY;
    if(!drag.started&&Math.hypot(dx,dy)<4)return;
    if(!drag.started){drag.started=true;onStart?.(s.id);s.element.classList.add('card-dragging');viewport.classList.add('moving-card')}
    event.preventDefault();
    if(drag.rotating){
      const angle=Math.atan2(event.clientY-drag.centerY,event.clientX-drag.centerX)*180/Math.PI;
      if(drag.centerGrab)s.ta=drag.angle+dx*.6;
      else{drag.accumulated+=normalize(angle-drag.pointerAngle);drag.pointerAngle=angle;s.ta=drag.angle+drag.accumulated}
    }else{
      const scale=Math.max(getScale(),.01);s.tx=drag.x+dx/scale;s.ty=drag.y+dy/scale;
      s.ta=drag.angle+(reduced.matches?0:clamp((event.clientX-drag.lastX)*.22-(event.clientY-drag.lastY)*.06,-7,7));
    }
    drag.lastX=event.clientX;drag.lastY=event.clientY;animate();
  }
  function bind(nextPositions){
    finish(true);cancelAnimationFrame(frame);frame=0;positions=nextPositions;view=getViewKey();states=new Map();
    for(const position of positions){
      const[id,x,y,angle=0]=position,element=graph.querySelector(`[data-node="${CSS.escape(id)}"]`);if(!element)continue;
      const s={id,element,position,x,y,angle,tx:x,ty:y,ta:angle,vx:0,vy:0,va:0,width:element.offsetWidth,height:element.offsetHeight};states.set(id,s);
      element.setAttribute('aria-describedby','card-movement-help');element.draggable=false;
      element.addEventListener('pointerdown',event=>{
        if(event.button!==0||active)return;event.stopPropagation();
        // Start a new gesture from the visible settled pose, not an old target.
        const box=element.getBoundingClientRect(),centerX=box.x+box.width/2,centerY=box.y+box.height/2;
        const angle=Math.atan2(event.clientY-centerY,event.clientX-centerX)*180/Math.PI;
        active={state:s,pointerId:event.pointerId,clientX:event.clientX,clientY:event.clientY,lastX:event.clientX,lastY:event.clientY,x:s.x,y:s.y,angle:s.angle,rotating:event.altKey||rotateMode,started:false,centerX,centerY,pointerAngle:angle,accumulated:0,centerGrab:Math.hypot(event.clientX-centerX,event.clientY-centerY)<18};
        element.focus({preventScroll:true});element.setPointerCapture(event.pointerId);
      });
      element.addEventListener('pointermove',update);
      element.addEventListener('pointerup',event=>{if(active?.pointerId===event.pointerId){update(event);finish()}});
      element.addEventListener('pointercancel',event=>{if(active?.pointerId===event.pointerId)finish(true)});
      element.addEventListener('lostpointercapture',event=>{if(active?.pointerId===event.pointerId)finish(true)});
      element.addEventListener('keydown',event=>{
        if(event.key==='Escape'&&active){event.preventDefault();event.stopPropagation();finish(true);return}
        if(event.ctrlKey||event.metaKey||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
        if(active)return;event.preventDefault();event.stopPropagation();onStart?.(id);
        const amount=event.shiftKey?40:10;
        if(event.altKey){if(event.key==='ArrowLeft')s.ta-=event.shiftKey?15:5;if(event.key==='ArrowRight')s.ta+=event.shiftKey?15:5}
        else{s.tx+=event.key==='ArrowLeft'?-amount:event.key==='ArrowRight'?amount:0;s.ty+=event.key==='ArrowUp'?-amount:event.key==='ArrowDown'?amount:0}
        save(s);animate();
      });
    }
    edges=[...graph.querySelectorAll('[data-edge-from]')].map(element=>({element,from:element.dataset.edgeFrom,to:element.dataset.edgeTo,label:element.nextElementSibling?.matches('text.edge-label')?element.nextElementSibling:null}));
    render();
  }
  graph.addEventListener('click',event=>{
    const id=event.target.closest('[data-node]')?.dataset.node;
    if(suppressed&&suppressed.id===id&&performance.now()<suppressed.until&&event.detail!==0){event.preventDefault();event.stopImmediatePropagation();suppressed=null}
  },true);
  window.addEventListener('blur',()=>finish(true));
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&active){event.preventDefault();event.stopPropagation();finish(true)}},true);
  return{
    positions(base){finish(true);const layout=viewLayout(getViewKey());return base.map(([id,x,y])=>{const s=Object.hasOwn(layout,id)?layout[id]:null;return s&&finite(s.x)&&finite(s.y)&&finite(s.angle)?[id,s.x,s.y,s.angle]:[id,x,y,0]})},
    bind,
    rotate(enabled){rotateMode=enabled;viewport.classList.toggle('rotate-cards',enabled)},
    reset(){finish(true);delete layouts[getViewKey()];try{localStorage.setItem(storageKey,JSON.stringify({version:1,views:layouts}))}catch{onStorageError?.()}},
    bounds(){if(!states.size)return null;const boxes=[...states.values()].map(s=>{const angle=radians(s.angle),w=Math.abs(s.width*Math.cos(angle))+Math.abs(s.height*Math.sin(angle)),h=Math.abs(s.width*Math.sin(angle))+Math.abs(s.height*Math.cos(angle));return{left:s.x+s.width/2-w/2,right:s.x+s.width/2+w/2,top:s.y+s.height/2-h/2,bottom:s.y+s.height/2+h/2}});return{left:Math.min(...boxes.map(b=>b.left)),right:Math.max(...boxes.map(b=>b.right)),top:Math.min(...boxes.map(b=>b.top)),bottom:Math.max(...boxes.map(b=>b.bottom))}},
  };
}
