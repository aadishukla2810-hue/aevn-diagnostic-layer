// Translate evidence maps into presentation data without changing their source records.
export function presentMap(map, root) {
  const people = [...map.employees.map((p,i)=>({id:p.id,name:p.display_name,role:p.displayed_role,avatar:i})),
    ...map.other_participants.map((p,i)=>({id:p.id,name:p.name_as_displayed,role:p.context,avatar:(i+3)%8,external:true}))];
  const registry=map.evidence_registry;
  const nodes=Object.fromEntries(map.nodes.map(n=>{
    const citations=(n.observation_ids||[]).filter(id=>registry[id]).map(id=>({id,...registry[id]}));
    const physical=n.kind==='reported_physical_activity';
    const pending=n.execution_observed===false||n.kind==='case_state'||!citations.length;
    const status=physical||n.evidence_state==='reported'?'reported':pending||['inferred','unconfirmed'].includes(n.evidence_state)?'pending':'recorded';
    const participants=[...new Set([n.actor_id,...(n.participant_ids||[])])];
    for(const e of map.edges.filter(e=>e.from===n.id||e.to===n.id)) {
      const other=map.nodes.find(x=>x.id===(e.from===n.id?e.to:e.from));
      if(other&&people.some(p=>p.id===other.actor_id)&&!participants.includes(other.actor_id))participants.push(other.actor_id);
    }
    const links=citations.flatMap(c=>c.recording_id?(c.media_times_seconds||[]).map(time=>({id:c.id,title:c.title,recording:c.recording_id,time,url:`${root}/input/${c.recording_id}/recording.mp4`,caveats:c.source_caveats||[]})):c.artifact_url?[{id:c.id,title:c.title,source_id:c.source_id,url:c.artifact_url,cue:c.support_cue,observed_at:c.observed_at,synthetic:c.synthetic}]:[]);
    return [n.id,{id:n.id,actor:n.actor_id,participants,title:n.label,short:n.status,status,environment:n.environment||(physical?'Off-screen':n.evidence_state==='reported'?'Reported activity':'On-screen'),
      description:n.summary,facts:[['Evidence state',n.status.replaceAll('_',' ')],['Source observations',String(citations.length)]],
      time:status==='recorded'?links.find(c=>c.id===citations.at(-1)?.id)?.time:undefined,icon:n.kind.includes('message')?'send':'file',visualRole:n.kind==='incoming_message'?'handoff':undefined,
      evidence:map.scope?.synthetic?'Fictional recording-like activity data. No video was inspected. Reported physical work remains a report; sources open the exact dataset.':physical?'This recording shows a report about physical work. It does not show the physical action.':'Timestamped observations from the activity collection. Each link identifies its source recording.',
      note:Array.isArray(n.limits)?n.limits.join(' '):n.limits||'Displayed information and messages do not establish off-screen completion or acknowledgment.',
      question:'What additional evidence would explain or confirm this step?',source:'Activity collection',links,states:n.states||[],raw:n}];
  }));
  return {people,nodes,map,root};
}

export function mapConnections(map,positions) {
  const byId=new Map(positions.map(p=>[p[0],p]));
  return map.edges.flatMap(e=>{
    const a=byId.get(e.from),b=byId.get(e.to);if(!a||!b)return [];
    const down=b[2]>a[2],sameRow=b[2]===a[2];
    const ax=a[1]+(sameRow?225:112),ay=a[2]+(sameRow?73:146),bx=b[1]+(sameRow?0:112),by=b[2]+(sameRow?73:0);
    const d=sameRow?`M${ax} ${ay}H${bx}`:`M${ax} ${ay}C${ax} ${ay+(down?45:-45)},${bx} ${by-(down?45:-45)},${bx} ${by}`;
    return [{from:e.from,to:e.to,d,kind:/pending|requested|conditional|unconfirmed/.test(e.epistemic_status+' '+e.relation)?'pending':'reported',label:''}];
  });
}
