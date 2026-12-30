import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { WorkspaceError, requireValue, emailOf, field, digest, token, manager } from './organization.mjs'
import { suggestRoles } from './local-roles.mjs'
import { interview, listInterviews } from './interviews.mjs'
import { followUp } from './local-interviewer.mjs'

const derive = promisify(scrypt)
const lifetime = 7 * 86400
async function passwordKey(password, salt) {
  return derive(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 })
}
async function bodyOf(req) {
  requireValue(req.headers['content-type']?.split(';')[0] === 'application/json', 'Expected JSON.', 415)
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    requireValue(size <= 65536, 'Request is too large.', 413)
    chunks.push(chunk)
  }
  let data
  try { data = JSON.parse(Buffer.concat(chunks).toString()) } catch {}
  requireValue(data && typeof data === 'object' && !Array.isArray(data), 'Expected a JSON object.')
  return data
}

export function workspaceApi(store, suggest = suggestRoles, ask = followUp) {
  let activeHashes = 0, proposing = false
  async function deriveKey(password, salt) {
    requireValue(typeof password === 'string' && password.length >= 12 && password.length <= 256,
      'Use a password of 12 to 256 characters.')
    requireValue(activeHashes < 2, 'Sign-in is busy. Please retry.', 429)
    activeHashes++
    try { return await passwordKey(password, salt) } finally { activeHashes-- }
  }
  const attempts = new Map()
  function throttle(email) {
    const now = Date.now()
    for (const [key, entry] of attempts) if (entry.reset <= now) attempts.delete(key)
    for (const key of ['local', email]) {
      const count = attempts.get(key) || { n: 0, reset: now + 60000 }
      attempts.set(key, count)
      requireValue(++count.n <= (key === 'local' ? 60 : 10), 'Too many attempts. Wait a minute and retry.', 429)
    }
  }
  return async (req, res) => {
    const path = req.url.split('?')[0]
    if (!path.startsWith('/api/workspace/')) return false
    const send = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
      res.end(JSON.stringify(data))
      return true
    }
    try {
      const host = req.headers.host
      const post = req.method === 'POST'
      requireValue(['127.0.0.1','localhost'].some(name => host === name + ':' + req.socket.localPort)
        && (!post && !req.headers.origin || req.headers.origin === 'http://' + host), 'Local requests only.', 403)
      const route = path.slice('/api/workspace/'.length)
      const cookie = 'aevn_' + req.socket.localPort
      const sid = req.headers.cookie?.split(/;\s*/).find(v => v.startsWith(cookie + '='))?.slice(cookie.length + 1)
      const session = digest(sid || '')
      const setCookie = key => res.setHeader('Set-Cookie',
        cookie + '=' + key + '; Path=/api/workspace/; HttpOnly; SameSite=Strict; Max-Age=' + (key ? lifetime : 0))
      const user = () => store.one(`SELECT u.id,u.email,u.name FROM sessions s JOIN users u ON u.id=s.user
        WHERE s.hash=? AND s.expires>?`, session, Date.now())
      const account = (u, company) => u ? {
        user: u, company,
        companies: store.all('SELECT c.id,c.name,m.access FROM companies c JOIN members m ON c.id=m.company WHERE m.user=? ORDER BY c.name', u.id)
      } : { user: null, companies: [] }
      if (req.method === 'GET' && route === 'session') return send(200, account(user()))
      requireValue(post || req.method === 'GET', 'Method unavailable.', 405)
      const data = post ? await bodyOf(req) : {}
      if (post && route === 'logout') {
        store.run('DELETE FROM sessions WHERE hash=?', session)
        setCookie('')
        return send(200, account(null))
      }
      if (post && route === 'invitation') {
        const { name, email } = store.invitation(data.key)
        return send(200, { name, email })
      }
      if (post && route === 'recover') {
        const email = emailOf(data.email)
        throttle(email)
        requireValue(typeof data.code === 'string' && data.code.trim().length === 43, 'Check your email and recovery code.')
        const salt = randomBytes(16).toString('hex')
        const hash = await deriveKey(data.password, salt)
        store.atomic(() => {
          const found = store.one(`SELECT id FROM users JOIN recovery_codes ON users.id=recovery_codes.user
            WHERE email=? AND hash=?`, email, digest(data.code.trim()))
          requireValue(found, 'Check your email and recovery code.')
          store.run('DELETE FROM recovery_codes WHERE user=?', found.id)
          store.run('UPDATE users SET password=? WHERE id=?', salt + ':' + hash.toString('hex'), found.id)
          store.run('DELETE FROM sessions WHERE user=?', found.id)
        })
        return send(200, { recovered: true })
      }
      if (post && ['signup','login'].includes(route)) {
        const email = emailOf(data.email)
        const signup = route === 'signup'
        const name = signup ? field(data.name, 'your name') : null
        throttle(email)
        const prior = store.one('SELECT * FROM users WHERE email=?', email)
        const salt = prior?.password.split(':')[0] ?? randomBytes(16).toString('hex')
        const hash = await deriveKey(data.password, salt)
        if (!signup) requireValue(prior && timingSafeEqual(hash, Buffer.from(prior.password.split(':')[1], 'hex')),
          'Check your email and password.', 401)
        const key = token()
        const result = store.atomic(() => {
          if (!signup) requireValue(store.one('SELECT password FROM users WHERE id=?', prior.id)?.password === prior.password,
            'Password changed. Sign in again.', 401)
          const u = signup ? { id: randomUUID(), email, name } : { id: prior.id, email, name: prior.name }
          if (signup) {
            requireValue(!store.one('SELECT id FROM users WHERE email=?', email), 'That address already has an account. Sign in instead.', 409)
            store.run('INSERT INTO users VALUES(?,?,?,?)', u.id, email, name, salt + ':' + hash.toString('hex'))
          }
          const company = data.key ? store.accept(data.key, u) : undefined
          store.run('DELETE FROM sessions WHERE hash=? OR expires<=?', session, Date.now())
          store.run('INSERT INTO sessions VALUES(?,?,?)', digest(key), u.id, Date.now() + lifetime * 1000)
          return account(u, company)
        })
        setCookie(key)
        return send(200, result)
      }

      const actor = user()
      requireValue(actor, 'Sign in again to continue.', 401)
      if (req.headers['x-workspace-user']) requireValue(req.headers['x-workspace-user'] === actor.id, 'Account changed.', 401)
      if (post && route === 'recovery-code') {
        throttle(actor.email)
        const [salt, saved] = store.one('SELECT password FROM users WHERE id=?', actor.id).password.split(':')
        const hash = await deriveKey(data.password, salt)
        requireValue(user()?.id === actor.id, 'Sign in again to continue.', 401)
        requireValue(timingSafeEqual(hash, Buffer.from(saved, 'hex')), 'Check your current password.', 403)
        const code = token()
        store.run('INSERT OR REPLACE INTO recovery_codes(user,hash) VALUES(?,?)', actor.id, digest(code))
        return send(200, { code })
      }
      if (post && route === 'accept') return send(200, store.atomic(() => account(actor, store.accept(data.key, actor))))
      if (post && route === 'companies') return send(201, store.atomic(() => account(actor, store.create(actor.id, data))))
      const match = /^companies\/([a-f0-9-]+)(?:\/([a-z-]+))?$/.exec(route)
      requireValue(match, 'Unknown workspace route.', 404)
      const [, id, action] = match
      if (!post && !action) return send(200, store.snapshot(id, actor.id))
      if (!post && action === 'interviews') return send(200, listInterviews(store, id, actor.id))
      requireValue(post && action, 'Method unavailable.', 405)
      for (const name of ['id','parent','lead']) {
        if (data[name] != null) requireValue(typeof data[name] === 'string', 'Invalid identifier.')
      }
      if (action === 'interview') {
        const apply = probe => store.atomic(() => interview(store, id, actor.id, data, probe))
        if (data.op !== 'probe') return send(200, apply())
        requireValue(data.consent === true, 'Confirm use of the local model.', 403)
        const { reason } = apply()
        requireValue(!proposing, 'A local suggestion is already running. Please retry shortly.', 429)
        proposing = true
        try {
          const probe = await ask(reason)
          requireValue(user()?.id === actor.id, 'Access changed.', 403)
          return send(200, apply(probe))
        } finally { proposing = false }
      }
      if (action === 'suggest') {
        requireValue(manager(store.member(id, actor.id)), 'Only managers can suggest assignments.', 403)
        store.checkRevision(id, data.revision)
        const person = store.member(id, field(data.id, 'a member'))
        requireValue(person.work, 'Save a work description first.')
        requireValue(!proposing, 'A local suggestion is already running. Please retry shortly.', 429)
        proposing = true
        try {
          const result = await suggest(person.work, store.all('SELECT name FROM departments WHERE company=?', id).map(d => d.name))
          requireValue(user()?.id === actor.id && manager(store.member(id, actor.id)), 'Access changed.', 403)
          requireValue(store.member(id, data.id).work === person.work, 'The description changed. Refresh and try again.', 409)
          store.checkRevision(id, data.revision)
          return send(200, result)
        } finally { proposing = false }
      }
      return send(200, store.atomic(() => ({
        key: store.change(id, actor.id, action, data), company: store.snapshot(id, actor.id)
      })))
    } catch (error) {
      if (error instanceof WorkspaceError) return send(error.status, { error: error.message })
      console.error('Workspace request failed', error.code || error.name)
      return send(500, { error: 'Could not complete this request. Try again.' })
    }
  }
}
