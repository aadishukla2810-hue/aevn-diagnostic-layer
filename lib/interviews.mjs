import { randomUUID } from 'node:crypto'
import { field, requireValue, WorkspaceError } from './organization.mjs'

const visible = ['submitted', 'approved']
const editable = ['draft', 'returned']
const kinds = ['rule', 'habit', 'uncertain']

// The transcript is never part of the company snapshot. Owners only get
// metadata for requests they sent until the respondent explicitly shares.
export function listInterviews(store, company, actor) {
  const owner = store.member(company, actor).access === 'owner'
  return store.all(`SELECT id,title,respondent,creator,status,created FROM interviews
    WHERE company=? AND (respondent=? OR (? AND (creator=? OR status IN ('submitted','approved'))))
    ORDER BY created DESC`, company, actor, Number(owner), actor)
}

function questions(row, answers) {
  const pair = !!row.firstCase
  const reason = answers.reason?.text || ''
  const exception = /\b(wait|waited|pending|delay|hold|held|missing|until)\b/i.test(reason)
    ? 'What would let you proceed without waiting, and when would you still stop?'
    : /\b(approval|approve|approved|exception|permission)\b/i.test(reason)
      ? 'When could you proceed without that approval, and what would still need a review?'
      : 'What would change your decision? Describe the exception and exactly when it applies.'
  const steps = [
    ['event', 'The case', pair
      ? 'What came in for each case, and what actually happened in each one?'
      : 'Think of the last time this happened. What came in, what did you do and how did it end?'],
    ['reason', 'Decision', pair
      ? 'What changed the decision between these two cases that the records don’t explain?'
      : 'What did you notice or know that explains your decision but wouldn’t show up in the records?'],
    ...(answers.probe ? [['probe', 'Follow-up', answers.probe.question]] : []),
    ['exception', 'Exception', exception],
    ['handoff', 'Responsibility', 'Who makes the final call, and when do you hand it over to them?'],
    ['guidance', 'Guidance', 'What should a colleague do next time, and which cases does that advice cover?']
  ]
  return steps.map(([key, label, prompt]) => ({key, label, prompt, ...answers[key]}))
}

function lookup(store, company, actor, data) {
  const owner = store.member(company, actor).access === 'owner'
  const row = store.one('SELECT * FROM interviews WHERE company=? AND id=?', company, field(data.id, 'an interview'))
  const mine = row?.respondent === actor
  const shared = row && visible.includes(row.status)
  requireValue(mine || (owner && (shared || row?.creator === actor)), 'Interview unavailable.', 404)
  if (data.op !== 'read') requireValue(row.revision === data.revision, 'This interview changed. Reopen it to continue.', 409)
  return { row, mine, owner, shared }
}

function view(row, mine, shared) {
  const { answers, ...item } = row
  if (!mine && !shared) {
    const { id, title, respondent, creator, firstCase, secondCase, status, created, revision, feedback } = item
    return { id, title, respondent, creator, firstCase, secondCase, status, created, revision, feedback }
  }
  return { ...item, steps: questions(row, JSON.parse(answers)) }
}

function create(store, company, actor, data) {
  const owner = store.member(company, actor).access === 'owner'
  const respondent = field(data.respondent, 'an employee')
  const mine = respondent === actor
  requireValue(mine || owner, 'Only the owner can request an interview.', 403)
  store.member(company, respondent)
  const title = field(data.title, 'a decision to discuss', 120)
  const first = data.firstCase ? field(data.firstCase, 'the first case', 500) : ''
  const second = data.secondCase ? field(data.secondCase, 'the second case', 500) : ''
  requireValue(!!first === !!second && (!first || first !== second), 'Enter two different cases or leave both blank.')
  if (mine) requireValue(data.consent === true, 'Confirm private storage before starting.')
  const id = randomUUID(), now = Date.now()
  store.run(`INSERT INTO interviews
    (company,id,respondent,creator,title,firstCase,secondCase,status,created,consented)
    VALUES(?,?,?,?,?,?,?,?,?,?)`, company, id, respondent, actor, title, first, second,
    mine ? 'draft' : 'requested', now, mine ? now : null)
  return { id }
}

// Each write runs in the same transaction as the membership and revision checks.
export function interview(store, company, actor, data, probe) {
  if (data.op === 'create') return create(store, company, actor, data)
  const { row, mine, owner, shared } = lookup(store, company, actor, data)
  if (data.op === 'read') return view(row, mine, shared)
  const answers = JSON.parse(row.answers)
  const steps = questions(row, answers)
  const now = Date.now()
  const canWrite = mine && editable.includes(row.status) && row.consented
  switch (data.op) {
    case 'delete':
      requireValue(mine || (row.creator === actor && row.status === 'requested'), 'Only the respondent can delete this interview.', 403)
      store.run('DELETE FROM interviews WHERE company=? AND id=?', company, row.id)
      return { deleted: true }
    case 'begin':
      requireValue(mine && row.status === 'requested' && data.consent === true, 'Confirm private storage before starting.', 403)
      row.consented = now
      row.status = 'draft'
      break
    case 'answer': {
      requireValue(canWrite, 'This interview is not open for answers.', 403)
      const step = steps.find(s => s.key === data.key)
      requireValue(step, 'Unknown question.')
      const text = data.skip === true ? null : field(data.text, 'an answer', 2000)
      // A probe can quote a private answer. Editing that answer must remove
      // both the generated question and its response before sharing.
      if (step.key === 'reason' && text !== step.text) delete answers.probe
      answers[step.key] = { question: step.prompt, text, at: now }
      if (step.key === 'probe') answers.probe.model = step.model
      break
    }
    case 'probe':
      requireValue(canWrite && answers.reason?.text && !answers.probe, 'A saved decision is required for a new follow-up.', 403)
      if (!probe) return { reason: answers.reason.text }
      answers.probe = probe
      break
    case 'share':
      requireValue(canWrite && data.confirm === true, 'Confirm sharing with the owner.', 403)
      requireValue(steps.every(s => s.at) && steps.some(s => s.text), 'Answer or skip each question before sharing.')
      requireValue(kinds.includes(data.kind), 'Choose how to describe this account.')
      requireValue(data.kind !== 'rule' || steps.every(s => s.text), 'A proposed rule needs all answers. Mark incomplete accounts as uncertain.')
      row.status = 'submitted'
      row.kind = data.kind
      row.shared = now
      row.feedback = row.reviewed = row.reviewer = null
      break
    case 'reopen':
      requireValue(mine && shared, 'Only the respondent can withdraw a shared account.', 403)
      row.status = 'draft'
      row.kind = row.shared = row.feedback = row.reviewed = row.reviewer = null
      break
    case 'approve':
    case 'return':
      requireValue(owner && (row.status === 'submitted' || (data.op === 'return' && row.status === 'approved')),
        'Only the owner can review a submission.', 403)
      if (data.op === 'approve') {
        requireValue(row.kind === 'rule' && steps.every(s => s.text), 'Only a complete proposed rule can be approved.')
        row.status = 'approved'
      } else {
        row.feedback = field(data.feedback, 'a question for the respondent', 500)
        row.status = 'returned'
        row.shared = null
      }
      row.reviewer = actor
      row.reviewed = now
      break
    default: throw new WorkspaceError('Unknown interview action.', 404)
  }
  store.run(`UPDATE interviews SET answers=?,status=?,kind=?,feedback=?,reviewer=?,consented=?,shared=?,reviewed=?,
    revision=revision+1 WHERE company=? AND id=?`, JSON.stringify(answers), row.status, row.kind, row.feedback,
    row.reviewer, row.consented, row.shared, row.reviewed, company, row.id)
  // A return or withdrawal may have removed the caller's read access.
  return { id: row.id, status: row.status }
}
