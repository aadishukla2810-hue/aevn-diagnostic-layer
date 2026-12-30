import { DatabaseSync } from 'node:sqlite'
import { randomUUID, randomBytes, createHash } from 'node:crypto'
import { mkdirSync, chmodSync } from 'node:fs'
import { join } from 'node:path'

export class WorkspaceError extends Error {
  constructor(message, status = 400) { super(message); this.status = status }
}
export function requireValue(ok, message, status) {
  if (!ok) throw new WorkspaceError(message, status)
}
export function field(value, name, max = 90) {
  requireValue(typeof value === 'string' && value.trim() && value.trim().length <= max && !value.includes('\0'),
    'Enter ' + name + ' (up to ' + max + ' characters).')
  return value.trim()
}
export function emailOf(value) {
  const email = field(value, 'an email address', 254).toLowerCase()
  requireValue(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Enter a valid email address.')
  return email
}
export const token = () => randomBytes(32).toString('base64url')
export const digest = key => createHash('sha256').update(key).digest('hex')
export const manager = member => ['owner', 'admin'].includes(member.access)

export function organizationStore(directory) {
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const file = join(directory, 'workspace.sqlite')
  const db = new DatabaseSync(file)
  chmodSync(file, 0o600)
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      hash TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS recovery_codes (
      user TEXT PRIMARY KEY REFERENCES users(id), hash TEXT UNIQUE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS companies (id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS members (
      company TEXT REFERENCES companies(id), user TEXT REFERENCES users(id),
      access TEXT NOT NULL CHECK(access IN ('owner','admin','member')),
      work TEXT NOT NULL DEFAULT '', PRIMARY KEY(company,user)
    );
    CREATE TABLE IF NOT EXISTS departments (
      company TEXT REFERENCES companies(id), id TEXT, name TEXT NOT NULL COLLATE NOCASE,
      parent TEXT, lead TEXT, PRIMARY KEY(company,id), UNIQUE(company,name),
      FOREIGN KEY(company,parent) REFERENCES departments(company,id),
      FOREIGN KEY(company,lead) REFERENCES members(company,user)
    );
    CREATE TABLE IF NOT EXISTS assignments (
      company TEXT, user TEXT, department TEXT, role TEXT NOT NULL COLLATE NOCASE,
      PRIMARY KEY(company,user,department,role),
      FOREIGN KEY(company,user) REFERENCES members(company,user) ON DELETE CASCADE,
      FOREIGN KEY(company,department) REFERENCES departments(company,id)
    );
    CREATE TABLE IF NOT EXISTS invitations (
      id TEXT PRIMARY KEY, company TEXT NOT NULL REFERENCES companies(id), email TEXT NOT NULL,
      hash TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL, assignments TEXT NOT NULL,
      UNIQUE(company,email)
    );
    CREATE TABLE IF NOT EXISTS interviews (
      company TEXT NOT NULL, id TEXT NOT NULL, respondent TEXT NOT NULL, creator TEXT NOT NULL,
      title TEXT NOT NULL, firstCase TEXT NOT NULL, secondCase TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('requested','draft','submitted','returned','approved')),
      answers TEXT NOT NULL DEFAULT '{}', kind TEXT, feedback TEXT, reviewer TEXT,
      created INTEGER NOT NULL, consented INTEGER, shared INTEGER, reviewed INTEGER,
      revision INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(company,id),
      FOREIGN KEY(company,respondent) REFERENCES members(company,user) ON DELETE CASCADE,
      FOREIGN KEY(company,creator) REFERENCES members(company,user) ON DELETE CASCADE
    );
  `)
  const one = (sql, ...args) => db.prepare(sql).get(...args)
  const all = (sql, ...args) => db.prepare(sql).all(...args)
  const run = (sql, ...args) => db.prepare(sql).run(...args)
  // Upgrade existing local workspaces without changing any company or membership IDs.
  if (!all('PRAGMA table_info(companies)').some(c => c.name === 'revision')) {
    db.exec('ALTER TABLE companies ADD COLUMN revision INTEGER NOT NULL DEFAULT 1')
  }
  function checkRevision(company, expected) {
    if (expected === undefined) return
    const current = one('SELECT revision FROM companies WHERE id=?', company)
    requireValue(current?.revision === expected, 'The workspace changed. Reload before editing again.', 409)
  }
  const advance = company => run('UPDATE companies SET revision=revision+1 WHERE id=?', company)
  function atomic(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const data = fn()
      db.exec('COMMIT')
      return data
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  function member(company, user) {
    const result = one('SELECT * FROM members WHERE company=? AND user=?', company, user)
    requireValue(result, 'Workspace or member unavailable.', 404)
    return result
  }
  function snapshot(company, user) {
    const viewer = member(company, user)
    const canManage = manager(viewer)
    const people = all(`SELECT u.id,u.name,m.work,m.access,CASE WHEN ? OR m.user=? THEN u.email END AS email
      FROM members m JOIN users u ON m.user=u.id WHERE m.company=? ORDER BY u.name COLLATE NOCASE`,
      Number(canManage), user, company)
    return {
      ...one('SELECT id,name,revision FROM companies WHERE id=?', company),
      people, access: viewer.access,
      departments: all('SELECT id,name,parent,lead FROM departments WHERE company=? ORDER BY name COLLATE NOCASE', company),
      assignments: all('SELECT user,department,role FROM assignments WHERE company=? ORDER BY role', company),
      invitations: canManage ? all('SELECT id,email,expires FROM invitations WHERE company=? AND expires>?', company, Date.now()) : []
    }
  }

  function department(company, id) {
    const row = one('SELECT * FROM departments WHERE company=? AND id=?', company, id)
    requireValue(row, 'Choose an existing department.')
    return row
  }
  function saveDepartment(company, input) {
    const id = input.id ? department(company, input.id).id : randomUUID()
    const name = field(input.name, 'a department name')
    const parent = input.parent || null
    const lead = input.lead || null
    let cursor = parent
    while (cursor) {
      requireValue(cursor !== id, 'A department cannot sit inside itself or one of its teams.')
      cursor = department(company, cursor).parent
    }
    if (lead) requireValue(one('SELECT 1 FROM assignments WHERE company=? AND department=? AND user=?', company, id, lead),
      'Assign the lead a role in this department first.')
    requireValue(!one('SELECT 1 FROM departments WHERE company=? AND name=? AND id<>?', company, name, id),
      'That department name is already in use.', 409)
    run(`INSERT INTO departments(company,id,name,parent,lead) VALUES (?,?,?,?,?)
      ON CONFLICT(company,id) DO UPDATE SET name=excluded.name,parent=excluded.parent,lead=excluded.lead`,
      company, id, name, parent, lead)
    return id
  }
  function validateRoles(company, items, allowNew) {
    requireValue(Array.isArray(items) && items.length <= 100, 'Provide up to 100 assignments.')
    const seen = new Set()
    return items.map(item => {
      const role = field(item?.role, 'a role')
      let id = item.department
      if (!id && allowNew) {
        const name = field(item.name, 'a department')
        id = one('SELECT id FROM departments WHERE company=? AND name=?', company, name)?.id
          || saveDepartment(company, { name })
      }
      requireValue(typeof id === 'string', 'Choose a department.')
      department(company, id)
      const key = id + '/' + role.toLowerCase()
      requireValue(!seen.has(key), 'Remove duplicate roles in the same department.')
      seen.add(key)
      return { department: id, role }
    })
  }
  function assign(company, user, roles) {
    run('DELETE FROM assignments WHERE company=? AND user=?', company, user)
    for (const row of roles) run('INSERT INTO assignments VALUES(?,?,?,?)', company, user, row.department, row.role)
    run(`UPDATE departments SET lead=NULL WHERE company=? AND lead=? AND id NOT IN
      (SELECT department FROM assignments WHERE company=? AND user=?)`, company, user, company, user)
  }
  function create(user, input) {
    const id = randomUUID()
    const names = input.departments ?? []
    requireValue(Array.isArray(names) && names.length <= 100, 'Provide up to 100 starting departments.')
    run('INSERT INTO companies(id,name) VALUES(?,?)', id, field(input.name, 'a company name'))
    run("INSERT INTO members(company,user,access) VALUES(?,?,'owner')", id, user)
    for (const name of names) saveDepartment(id, { name })
    return id
  }
  function invitation(key) {
    requireValue(typeof key === 'string' && key.length === 43, 'Invalid invitation.', 404)
    const row = one(`SELECT i.*, c.name FROM invitations i JOIN companies c ON c.id=i.company
      WHERE i.hash=? AND i.expires>?`, digest(key), Date.now())
    requireValue(row, 'This invitation expired, was revoked or has already been used.', 404)
    return row
  }
  function accept(key, user) {
    const row = invitation(key)
    requireValue(row.email === user.email, 'Sign in with the invited email address.', 403)
    const roles = validateRoles(row.company, JSON.parse(row.assignments), false)
    run("INSERT INTO members(company,user,access) VALUES(?,?,'member')", row.company, user.id)
    assign(row.company, user.id, roles)
    run('DELETE FROM invitations WHERE id=?', row.id)
    advance(row.company)
    return row.company
  }
  // The API wraps all mutations, including account creation + invite acceptance,
  // in a synchronous transaction. Never trust a client-supplied caller or scope.
  function change(company, user, action, data) {
    const viewer = member(company, user)
    if (action !== 'intro') requireValue(manager(viewer), 'Only workspace managers can make this change.', 403)
    checkRevision(company, data.revision)
    // Part of the same transaction as the write, including early returns.
    advance(company)
    if (action === 'intro') {
      const work = data.work === '' ? '' : field(data.work, 'a work description', 2000)
      run('UPDATE members SET work=? WHERE company=? AND user=?', work, company, user)
      return
    }
    const owner = viewer.access === 'owner'
    if (action === 'rename') {
      requireValue(owner, 'Only the owner can rename the company.', 403)
      run('UPDATE companies SET name=? WHERE id=?', field(data.name, 'a company name'), company)
    } else if (action === 'department') saveDepartment(company, data)
    else if (action === 'delete-department') {
      const id = department(company, data.id).id
      requireValue(!one(`SELECT 1 FROM departments WHERE company=? AND parent=?
        UNION ALL SELECT 1 FROM assignments WHERE company=? AND department=?
        UNION ALL SELECT 1 FROM invitations, json_each(assignments) j
        WHERE company=? AND expires>? AND json_extract(j.value,'$.department')=?`,
        company, id, company, id, company, Date.now(), id), 'Move its teams and roles and revoke outstanding invitations first.', 409)
      run('DELETE FROM departments WHERE company=? AND id=?', company, id)
    } else if (action === 'invite') {
      const email = emailOf(data.email)
      requireValue(!one('SELECT 1 FROM members m JOIN users u ON u.id=m.user WHERE m.company=? AND u.email=?', company, email),
        'That person is already a member.', 409)
      const rows = validateRoles(company, data.assignments ?? [], true)
      const key = token()
      run('DELETE FROM invitations WHERE expires<=?', Date.now())
      requireValue(!one('SELECT 1 FROM invitations WHERE company=? AND email=?', company, email),
        'An invitation is pending. Revoke it before creating another.', 409)
      run('INSERT INTO invitations VALUES(?,?,?,?,?,?)', randomUUID(), company, email, digest(key),
        Date.now() + 7 * 86400000, JSON.stringify(rows))
      return key
    } else if (action === 'revoke') {
      requireValue(run('DELETE FROM invitations WHERE company=? AND id=?', company, data.id).changes, 'Invitation unavailable.', 404)
    } else if (['roles','remove'].includes(action)) {
      const target = member(company, data.id)
      requireValue(owner || target.access === 'member', 'Only the owner can manage other managers.', 403)
      if (action === 'remove') {
        requireValue(target.access !== 'owner', 'The owner cannot be removed.')
        run('UPDATE departments SET lead=NULL WHERE company=? AND lead=?', company, data.id)
        run('DELETE FROM members WHERE company=? AND user=?', company, data.id)
      } else {
        if (data.access !== undefined && data.access !== target.access) {
          requireValue(owner && target.access !== 'owner' && ['member','admin'].includes(data.access),
            'Only the owner can change admin access.', 403)
          run('UPDATE members SET access=? WHERE company=? AND user=?', data.access, company, data.id)
        }
        assign(company, data.id, validateRoles(company, data.assignments, true))
      }
    } else throw new WorkspaceError('Unknown workspace action.', 404)
  }
  return { one, all, run, atomic, create, invitation, accept, member, snapshot, change, checkRevision, close: () => db.close() }
}
