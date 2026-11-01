// Generic evidence projection for a replay test, not a semantic AI workflow synthesizer.
// Cross-person links require matching message identity and participants, not proximity.
export function projectActivityMap({ company, observations, review, day, mapId, sourceRoot, priorMap }) {
  const known = new Set(observations.map(o => o.id));
  const referenceIds = [...review.questions.flatMap(q => q.source_ids), ...(review.rules || []).flatMap(r => r.source_ids), ...review.opportunities.flatMap(o => o.sources), ...(review.trials || []).flatMap(t => t.sources)];
  for (const id of referenceIds) if (!known.has(id)) throw Error(`Analysis references unavailable source ${id}`);
  const employees = company.people.map(p => ({ ...p, observation_ids: observations.filter(o => o.actor_id === p.id).map(o => o.id), observed_step_ids_in_local_order: observations.filter(o => o.actor_id === p.id).map(o => 'activity.' + o.id) }));
  const registry = Object.fromEntries(observations.map(o => [o.id, { source_id: o.source_id, source_type: 'simulated_activity_dataset', synthetic: true, title: o.activity, artifact_url: `${sourceRoot}/input/${o.source_id}.json`, observed_at: o.observed_at, support_cue: o.description, activity_id: o.id }]));
  const nodes = observations.map(o => ({ id: 'activity.' + o.id, actor_id: o.actor_id, participant_ids: o.participant_ids || [], label: o.activity, kind: o.kind, status: o.status, summary: o.description, observation_ids: [o.id], evidence_state: o.status === 'reported_only' ? 'reported' : 'simulated_observation', business_object_id: o.business_object_id, source_day: o.day, ...(o.execution_observed === false ? { execution_observed: false } : {}), ...(o.coverage_note ? { limits: o.coverage_note } : {}) }));
  const edges = [], handoffs = [];
  const addEdge = (from, to, relation, refs, status = 'observed_relation') => edges.push({ id: `edge.${from}.${to}.${relation}`, from: 'activity.' + from, to: 'activity.' + to, relation, observation_ids: refs, epistemic_status: status });
  for (const o of observations) {
    if (o.continues_observation_id && known.has(o.continues_observation_id)) addEdge(o.continues_observation_id, o.id, 'explicit_continuation', [o.continues_observation_id, o.id]);
    if (o.message?.direction === 'outgoing') {
      const m = o.message;
      const received = observations.find(r => r.message?.namespace === m.namespace && r.message.channel === m.channel && r.message.id === m.id && r.message.direction === 'incoming' && r.actor_id === m.counterpart_actor_id && r.message.counterpart_actor_id === o.actor_id);
      handoffs.push({ id: 'handoff.' + o.id, message_key: [m.namespace, m.channel, m.id].join('/'), sender_actor_id: o.actor_id, receiver_actor_id: m.counterpart_actor_id, outgoing_observation_id: o.id, receiving_observation_id: received?.id || null, receipt_observed: Boolean(received), first_supported_in_day: received?.day || o.day });
      if (received) addEdge(o.id, received.id, 'matched_message_handoff', [o.id, received.id]);
    }
  }
  // Sequence edges describe observation order only, never causation or task duration.
  for (const employee of employees) {
    const own = observations.filter(o => o.actor_id === employee.id);
    for (let i = 1; i < own.length; i++) if (!edges.some(e => e.from === 'activity.' + own[i-1].id && e.to === 'activity.' + own[i].id)) addEdge(own[i-1].id, own[i].id, 'observation_sequence_not_causality', [own[i-1].id, own[i].id]);
  }
  for (const link of review.supported_links || []) {
    for (const id of [link.from, link.to, ...link.source_ids]) if (!known.has(id)) throw Error('Unresolvable semantic relationship.');
    addEdge(link.from, link.to, link.relation, link.source_ids, link.evidence_state);
  }
  return { schema_version: 'evidence-connected-workflow/1.0', map_id: mapId, version: `day-${day}`, title: `${company.company} · Day ${day} · ${review.title}`, simulation_day: day,
    scope: { organization_as_displayed: company.company + ' · fictional', synthetic: true, simulation_manifest_url: sourceRoot + '/run-summary.json', mapping_method: 'Generic observation projection plus separately authored primary-assistant interpretation; not autonomous AI synthesis.' },
    case: { id: 'company.simulation', order_reference: '5 days / 6 people', customer_as_displayed: 'Multiple fictional clients' }, employees, other_participants: company.other_participants || [], nodes, edges, handoffs, evidence_registry: registry,
    time_semantics: { observed_at: 'Virtual source-state time, not action duration. Source generation time is separate.', media_time: 'No recording exists; no media timestamps invented.' },
    business_objects: [...new Set(observations.map(o=>o.business_object_id))].filter(id=>id!=='ALL').map(id=>({id, node_ids: observations.filter(o=>o.business_object_id===id).map(o=>'activity.'+o.id), relationship:'Shared displayed business identifier; membership alone does not establish causality.'})),
    current_understanding: review.understanding, questions: [...new Map([...(priorMap?.questions||[]),...review.questions].map(q=>[q.id,q])).values()], rules: [...new Map([...(priorMap?.rules||[]),...(review.rules||[])].map(r=>[r.id,r])).values()], analysis_provenance: review.provenance,
    input_limitations: company.limitations, derived_from: priorMap ? { map_id: priorMap.map_id, version: priorMap.version } : null };
}
