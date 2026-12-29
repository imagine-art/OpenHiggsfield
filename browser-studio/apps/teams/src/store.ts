import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export class TeamError extends Error {
  status: number;
  constructor(status: number, detail: string) { super(detail); this.status = status; }
}
export function requireTeam(condition: unknown, status = 403, message = 'Ask your team owner for access.'): asserts condition {
  if (!condition) throw new TeamError(status, message);
}
export function label(value: unknown, length = 120) {
  requireTeam(typeof value === 'string' && value.trim() && value.length <= length && !/\p{Cc}/u.test(value), 400, 'Check the name and try again.');
  return value.trim();
}
export function emailAddress(value: unknown) {
  const address = label(value, 254).toLowerCase();
  requireTeam(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address), 400, 'Use a work email address.');
  return address;
}
export function capacity(value: unknown) {
  requireTeam(typeof value === 'number' && Number.isSafeInteger(value) && value > 0, 400, 'Choose a positive storage limit.');
  return value;
}
export type Actor = {id: string; version: number; sessionActive?: () => boolean};
type Identity = {id: string; name: string; kind: 'User' | 'Group'; active: number; subject?: string; version: number; data: string};
export type Role = 'owner' | 'admin' | 'editor' | 'viewer';
type ActivityFilter = {space?:unknown; search?:unknown; from?:unknown; until?:unknown};
const missing = 'This item is no longer available. Refresh the workspace.';

/** One organization and one trusted identity realm per database. All access decisions
 * are made here, on the current directory state, including after long uploads. */
export class WorkspaceStore {
  db: DatabaseSync;
  owner: string;
  constructor(file: string, ownerAddress: string, realm: string) {
    this.db = new DatabaseSync(file);
    this.owner = emailAddress(ownerAddress);
    this.db.exec(`
      PRAGMA foreign_keys=ON;
      PRAGMA busy_timeout=4000;
      CREATE TABLE IF NOT EXISTS realm (singleton INTEGER PRIMARY KEY CHECK(singleton=1), issuer TEXT, owner TEXT);
      CREATE TABLE IF NOT EXISTS service_binding (
        singleton INTEGER PRIMARY KEY CHECK(singleton=1), origin TEXT, client TEXT, broker TEXT);
      CREATE TABLE IF NOT EXISTS identities (
        id TEXT PRIMARY KEY, name TEXT, kind TEXT, active INTEGER, subject TEXT UNIQUE,
        version INTEGER DEFAULT 1, data TEXT, UNIQUE(name,kind));
      CREATE TABLE IF NOT EXISTS membership (
        team TEXT REFERENCES identities ON DELETE CASCADE, member TEXT REFERENCES identities ON DELETE CASCADE,
        PRIMARY KEY (team,member));
      CREATE TABLE IF NOT EXISTS spaces (id TEXT PRIMARY KEY, name TEXT, bytes INTEGER, archived INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS grants (
        space TEXT REFERENCES spaces ON DELETE CASCADE, target TEXT REFERENCES identities ON DELETE CASCADE,
        role TEXT CHECK(role IN ('viewer','editor','admin')), PRIMARY KEY (space,target));
      CREATE TABLE IF NOT EXISTS storage_limits (
        space TEXT REFERENCES spaces ON DELETE CASCADE, target TEXT REFERENCES identities ON DELETE CASCADE,
        bytes INTEGER NOT NULL CHECK(bytes>=0), per_member INTEGER NOT NULL, PRIMARY KEY (space,target));
      CREATE TABLE IF NOT EXISTS items (
        id TEXT PRIMARY KEY, space TEXT REFERENCES spaces ON DELETE CASCADE,
        name TEXT, kind TEXT, creator TEXT, authorId TEXT, created INTEGER, body BLOB);
      CREATE INDEX IF NOT EXISTS item_space ON items(space);
      CREATE INDEX IF NOT EXISTS item_author ON items(space,authorId);
      CREATE INDEX IF NOT EXISTS member_groups ON membership(member,team);
      CREATE TABLE IF NOT EXISTS records (
        seq INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER, who TEXT, action TEXT, target TEXT, space TEXT, space_name TEXT);
      CREATE INDEX IF NOT EXISTS activity_by_space ON records(space,seq);
    `);
    this.db.prepare('INSERT OR IGNORE INTO realm VALUES (1,?,?)').run(realm, this.owner);
    requireTeam(this.db.prepare('SELECT 1 FROM realm WHERE issuer=? AND owner=?').get(realm, this.owner), 409,
      'Use a separate database for each realm and owner.');
    // Older installations constrained grants to the original two roles.
    this.transaction(()=>{
      if (!this.db.prepare("SELECT 1 FROM pragma_table_info('records') WHERE name='space_name'").get()) {
        this.db.exec('ALTER TABLE records ADD COLUMN space_name TEXT');
      }
      if (!this.db.prepare("SELECT 1 FROM pragma_table_info('spaces') WHERE name='archived'").get()) {
        this.db.exec(`
          ALTER TABLE spaces ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
          ALTER TABLE grants RENAME TO original_grants;
          CREATE TABLE grants (
            space TEXT REFERENCES spaces ON DELETE CASCADE, target TEXT REFERENCES identities ON DELETE CASCADE,
            role TEXT CHECK(role IN ('viewer','editor','admin')), PRIMARY KEY (space,target));
          INSERT INTO grants SELECT space,target,role FROM original_grants;
          DROP TABLE original_grants;
        `);
      }
    });
    if (!this.byName(this.owner)) this.provision('User', { userName: this.owner, active: true }, undefined, 'Setup');
  }

  bindService(origin: string, client: string, broker: string) {
    this.db.prepare('INSERT OR IGNORE INTO service_binding VALUES (1,?,?,?)').run(origin,client,broker);
    requireTeam(this.db.prepare('SELECT 1 FROM service_binding WHERE origin=? AND client=? AND broker=?').get(origin,client,broker),
      409, 'Use the original studio host, sign-in client and SAML provider or a separate team database.');
  }

  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); this.db.exec('COMMIT'); return result; }
    catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }

  record(who: string, action: string, target = '', space = '') {
    this.db.prepare(`INSERT INTO records(created,who,action,target,space,space_name)
      VALUES(?,?,?,?,?,(SELECT name FROM spaces WHERE id=?))`).run(Date.now(),who,action,target,space,space);
  }
  activity(session: Actor, before = Number.MAX_SAFE_INTEGER, filter:ActivityFilter = {}) {
    this.actor(session,true);
    requireTeam(Number.isSafeInteger(before) && before>0,400,'Choose an activity page.');
    const where = ['r.seq<?'];
    const values:(string|number)[] = [before];
    if (filter.space) {
      where.push('r.space=?');
      values.push(label(filter.space));
    }
    if (filter.search) {
      where.push(`instr(lower(r.who || ' ' || r.action || ' ' || r.target || ' ' || coalesce(r.space_name,s.name,'')),lower(?))>0`);
      values.push(label(filter.search,254));
    }
    const start = filter.from ?? 0;
    const end = filter.until ?? Number.MAX_SAFE_INTEGER;
    requireTeam(typeof start==='number' && typeof end==='number' && Number.isSafeInteger(start) &&
      Number.isSafeInteger(end) && start<end,400,'Choose a valid date range.');
    where.push('r.created>=? AND r.created<?');
    values.push(start,end);
    return this.db.prepare(`SELECT r.seq,r.created,r.who,r.action,r.target,r.space,coalesce(r.space_name,s.name) AS workspace
      FROM records r LEFT JOIN spaces s ON r.space=s.id WHERE ${where.join(' AND ')} ORDER BY r.seq DESC LIMIT 200`).all(...values);
  }
  private byName(name: string) {
    return this.db.prepare("SELECT * FROM identities WHERE kind='User' AND name=?").get(name) as Identity | undefined;
  }
  identity(id: string) {
    return this.db.prepare('SELECT * FROM identities WHERE id=?').get(id) as Identity | undefined;
  }
  directory(kind: Identity['kind']) {
    return this.db.prepare('SELECT * FROM identities WHERE kind=? ORDER BY rowid').all(kind) as Identity[];
  }
  details(identity: Identity) {
    const data = JSON.parse(identity.data);
    if (identity.kind === 'Group') data.members = this.db.prepare('SELECT member AS value FROM membership WHERE team=?').all(identity.id);
    return { ...data, id: identity.id };
  }

  /** Store only the attributes used for access. Never retain directory passwords or client-supplied roles. */
  provision(kind: Identity['kind'], data: { userName?: string; displayName?: string; active?: boolean; externalId?: string;
    members?: {value: string; type?: string}[] }, id?: string, source = 'Directory') {
    const person = kind === 'User';
    const name = person ? emailAddress(data.userName) : label(data.displayName);
    return this.transaction(() => {
      const previous = id ? this.identity(id) : undefined;
      requireTeam(!id || previous?.kind === kind, 404, missing);
      const active = person && (data.active === false || (data.active == null && previous?.active === 0)) ? 0 : 1;
      const content = JSON.stringify({
        externalId: data.externalId, displayName: data.displayName,
        ...(person && {userName: name, active: !!active})
      });
      if (person && previous) {
        requireTeam(previous.name !== this.owner || name === this.owner, 403, 'Use the organization settings to change the owner.');
        requireTeam(previous.name === name, 409, 'Remove this member and add the new email address separately.');
      }
      const key = id || randomUUID();
      requireTeam(!this.db.prepare('SELECT 1 FROM identities WHERE kind=? AND name=? AND id<>?').get(kind, name, key), 409, 'That directory name is already in use.');
      const previousMembers = new Set<string>();
      const members = new Map<string,string>();
      if (!person) {
        for (const row of this.db.prepare('SELECT member FROM membership WHERE team=?').all(key)) {
          previousMembers.add(String(row.member));
        }
        for (const member of data.members ?? []) {
          const user = typeof member?.value === 'string' ? this.identity(member.value) : undefined;
          requireTeam(user?.kind === 'User' && (!member.type || member.type === 'User'),400,'Choose a directory member.');
          members.set(user.id,user.name);
        }
      }
      // A directory retry must not invalidate sign-ins, change the ETag or fill the audit log.
      if (previous && previous.data === content && previousMembers.size === members.size &&
          [...members.keys()].every(member=>previousMembers.has(member))) return previous;
      if (id) this.db.prepare('UPDATE identities SET name=?, active=?, version=version+1, data=? WHERE id=?')
        .run(name, active, content, id);
      else this.db.prepare('INSERT INTO identities(id,kind,name,active,data) VALUES(?,?,?,?,?)').run(key, kind, name, active, content);
      if (!person) {
        for (const [member,userName] of members) {
          if (previousMembers.delete(member)) continue;
          this.db.prepare('INSERT INTO membership VALUES(?,?)').run(key,member);
          this.record(source,'Added to group',name+' · '+userName);
        }
        for (const user of previousMembers) {
          this.db.prepare('DELETE FROM membership WHERE team=? AND member=?').run(key,user);
          this.record(source,'Removed from group',name+' · '+this.identity(user)!.name);
        }
      }
      this.record(source, !id ? 'Added ' + kind : active ? 'Updated ' + kind : 'Suspended user', name);
      return this.identity(key)!;
    });
  }
  removeIdentity(kind: Identity['kind'], id: string, source = 'Directory') {
    this.transaction(() => {
      const target = this.identity(id);
      requireTeam(target?.kind === kind, 404, missing);
      if (kind === 'User' && target.name === this.owner) {
        // Keep the owner binding across restarts. Re-creating an unbound owner
        // on a subsequent boot would restore access to a deleted identity.
        this.db.prepare("UPDATE identities SET active=0, version=version+1, data=json_set(data,'$.active',json('false')) WHERE id=?").run(id);
        this.record(source, 'Suspended owner', target.name);
        return;
      }
      if (kind === 'User') {
        this.db.prepare('UPDATE identities SET version=version+1 WHERE id IN (SELECT team FROM membership WHERE member=?)').run(id);
      }
      this.db.prepare('DELETE FROM identities WHERE id=?').run(id);
      this.record(source, 'Removed ' + kind, target.name);
    });
  }
  setActive(session: Actor, id: string, active: unknown, version: unknown) {
    this.transaction(()=>{
      const who = this.actor(session,true);
      const target = this.identity(id);
      requireTeam(target?.kind === 'User' && target.id !== who.id);
      requireTeam(typeof active === 'boolean',400,'Choose whether to allow sign-in.');
      requireTeam(target.version === version,409,'This member changed. Refresh before trying again.');
      this.db.prepare("UPDATE identities SET active=?, version=version+1, data=json_set(data,'$.active',json(?)) WHERE id=?")
        .run(Number(active),String(active),id);
      this.record(who.email,active?'Restored member':'Suspended member',target.name);
    });
  }

  login(sub: string, email: unknown, verified: unknown): Actor {
    requireTeam(verified === true && sub, 403, 'Verify your work email with your organization.');
    const name = emailAddress(email);
    return this.transaction(() => {
      const row = this.byName(name);
      requireTeam(row?.active && (!row.subject || row.subject === sub));
      const bound = this.db.prepare('SELECT id FROM identities WHERE subject=?').get(sub);
      requireTeam(!bound || bound.id === row.id);
      if (!bound) this.db.prepare('UPDATE identities SET subject=? WHERE id=?').run(sub, row.id);
      this.record(name, 'Signed in');
      return {id: row.id, version: row.version};
    });
  }
  actor(session: Actor, ownerOnly = false) {
    requireTeam(!session.sessionActive || session.sessionActive(),401,'Your session ended. Sign in again.');
    const row = this.identity(session.id);
    requireTeam(row?.active && row.kind === 'User' && row.subject && row.version === session.version, 401, 'Your access changed. Sign in again.');
    const owner = row.name === this.owner;
    requireTeam(!ownerOnly || owner);
    return {id: row.id, email: row.name, owner};
  }
  private role(who: ReturnType<WorkspaceStore['actor']>, space: string): Role | undefined {
    if (who.owner) return 'owner';
    const grant = this.db.prepare(`SELECT role FROM grants g JOIN spaces s ON s.id=g.space WHERE g.space=? AND s.archived=0 AND
      (target=? OR target IN (SELECT team FROM membership WHERE member=?))
      ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'editor' THEN 2 ELSE 3 END LIMIT 1`).get(space, who.id, who.id);
    return grant?.role as Role | undefined;
  }
  private permit(session: Actor, space: string, write: boolean) {
    const who = this.actor(session);
    const role = this.role(who, space);
    requireTeam(role && (!write || role !== 'viewer'));
    const info = this.db.prepare('SELECT bytes,archived FROM spaces WHERE id=?').get(space);
    requireTeam(info, 404, missing);
    return {who,role,archived:!!info.archived,limit:Number(info.bytes)};
  }
  usage(space?: string) {
    const sql = 'SELECT coalesce(sum(length(body)),0) AS used FROM items';
    return Number((space ? this.db.prepare(sql+' WHERE space=?').get(space) : this.db.prepare(sql).get())?.used);
  }
  setLimit(session: Actor, space: string, target: string, bytes: unknown, perMember: unknown) {
    this.transaction(() => {
      const who = this.actor(session,true);
      const member = this.identity(target);
      requireTeam(member && member.id !== who.id && this.db.prepare('SELECT 1 FROM spaces WHERE id=?').get(space),400,'Choose a member or group.');
      if (bytes === null) {
        this.db.prepare('DELETE FROM storage_limits WHERE space=? AND target=?').run(space,target);
        this.record(who.email,'Removed storage limit',member.name,space);
        return;
      }
      const amount = bytes === 0 ? 0 : capacity(bytes);
      const each = member.kind === 'User' || perMember === true;
      this.db.prepare('INSERT OR REPLACE INTO storage_limits VALUES(?,?,?,?)').run(space,target,amount,Number(each));
      this.record(who.email,each ? 'Set individual limit' : 'Set shared limit',member.name+' · '+amount+' bytes',space);
    });
  }
  // All matching caps apply, even when a direct grant overrides a weaker group role.
  // Count surviving copies by immutable author ID so removing and re-adding an
  // address cannot give the new account ownership of the previous person's work.
  private remaining(space: string, actor: string, limit: number) {
    const row = this.db.prepare(`SELECT min(l.bytes - (
        SELECT coalesce(sum(length(body)),0) FROM items i WHERE i.space=l.space AND (
          (l.per_member=1 AND i.authorId=?) OR (l.per_member=0 AND
            i.authorId IN (SELECT member FROM membership WHERE team=l.target))
        )
      )) AS available FROM storage_limits l WHERE l.space=? AND
        (l.target=? OR l.target IN (SELECT team FROM membership WHERE member=?))`).get(actor,space,actor,actor);
    return Math.max(0,Math.min(limit-this.usage(space), Number(row?.available ?? limit)));
  }
  uploadRoom(session: Actor, space: string) {
    const {who,limit,archived} = this.permit(session,space,true);
    requireTeam(!archived,409,'This workspace is archived. Restore it before sharing a copy.');
    return {who,available:this.remaining(space,who.id,limit)};
  }
  overview(session: Actor) {
    const who = this.actor(session);
    const all = this.db.prepare('SELECT * FROM spaces ORDER BY archived,name').all() as {id:string; name:string; bytes:number; archived:number}[];
    const spaces = all.flatMap(space => {
      const role = this.role(who, space.id);
      if (!role) return [];
      const items = this.db.prepare('SELECT id,name,kind,creator,authorId,created,length(body) AS size FROM items WHERE space=? ORDER BY created DESC').all(space.id);
      const grants = who.owner ? this.db.prepare('SELECT target,role FROM grants WHERE space=?').all(space.id) : undefined;
      const direct = role === 'admin' ? this.db.prepare(`SELECT i.id,i.name,i.active,g.role FROM grants g
        JOIN identities i ON i.id=g.target WHERE g.space=? AND i.kind='User' AND g.role<>'admin' ORDER BY i.name`).all(space.id) : undefined;
      const limits = who.owner ? this.db.prepare('SELECT target,bytes,per_member AS perMember FROM storage_limits WHERE space=?').all(space.id) : undefined;
      const available = role === 'viewer' || space.archived ? 0 : this.remaining(space.id,who.id,space.bytes);
      return [{...space, role, used:this.usage(space.id), available, items, grants, direct, limits}];
    });
    const directory = who.owner ? this.db.prepare('SELECT id,name,active,kind,version FROM identities ORDER BY name').all() : undefined;
    const membership = who.owner ? this.db.prepare('SELECT team,member FROM membership').all() : undefined;
    const records = who.owner ? this.activity(session) : undefined;
    return {who, spaces, directory, membership, records};
  }
  saveSpace(session: Actor, name: unknown, bytes: unknown, space?: string) {
    const title = label(name);
    const limit = capacity(bytes);
    return this.transaction(() => {
      const who = this.actor(session, true);
      const id = space || randomUUID();
      if (space) {
        requireTeam(this.db.prepare('UPDATE spaces SET name=?, bytes=? WHERE id=?').run(title, limit, space).changes, 404, missing);
      } else this.db.prepare('INSERT INTO spaces(id,name,bytes) VALUES(?,?,?)').run(id, title, limit);
      this.record(who.email, space ? 'Changed workspace' : 'Created workspace', title + ' · ' + limit + ' bytes', id);
      return id;
    });
  }
  archive(session: Actor, space: string, archived: unknown) {
    this.transaction(() => {
      const who = this.actor(session, true);
      requireTeam(typeof archived === 'boolean',400,'Choose whether to archive this workspace.');
      const row = this.db.prepare('UPDATE spaces SET archived=? WHERE id=? AND archived<>? RETURNING name')
        .get(Number(archived),space,Number(archived));
      requireTeam(row,409,'This workspace changed. Refresh and check its settings.');
      this.record(who.email,archived?'Archived workspace':'Restored workspace',String(row.name),space);
    });
  }
  grant(session: Actor, space: string, target: string, role: unknown, byEmail = false) {
    this.transaction(() => {
      const {who,role:authority} = this.permit(session,space,true);
      requireTeam(who.owner || authority==='admin');
      const user = byEmail ? this.byName(emailAddress(target)) : this.identity(target);
      requireTeam(user && (user.kind !== 'User' || user.name !== this.owner) && user.id !== who.id,400,'Choose another organization member or group.');
      if (!who.owner) {
        const prior = this.db.prepare('SELECT role FROM grants WHERE space=? AND target=?').get(space,user.id);
        requireTeam(user.kind === 'User' && role !== 'admin' && prior?.role !== 'admin');
        if (byEmail) requireTeam(!prior && user.active && role !== 'remove',409,'Check the direct roles below or ask the owner to review this address.');
        else requireTeam(prior,409,'The direct role changed. Refresh the workspace.');
      }
      requireTeam(role === 'viewer' || role === 'editor' || role === 'remove' || (role === 'admin' && user.kind === 'User'),
        400, 'Choose a valid role.');
      if (role === 'remove') this.db.prepare('DELETE FROM grants WHERE space=? AND target=?').run(space,user.id);
      else this.db.prepare('INSERT OR REPLACE INTO grants VALUES(?,?,?)').run(space,user.id,role);
      this.record(who.email, role === 'remove' ? 'Removed grant' : 'Granted ' + role, user.name, space);
    });
  }
  put(session: Actor, space: string, name: unknown, kind: unknown, body: Uint8Array, organizationLimit: number) {
    return this.transaction(() => {
      const {who,available} = this.uploadRoom(session,space);
      requireTeam(kind === 'film' || kind === 'edit', 400, 'Choose a Cinema or Editing Room project.');
      const title = label(name);
      requireTeam(body.length && body.length <= available && this.usage() + body.length <= capacity(organizationLimit),
        413, 'This file exceeds the storage limit. Remove an old copy or ask the owner for more space.');
      const id = randomUUID();
      this.db.prepare('INSERT INTO items VALUES(?,?,?,?,?,?,?,?)').run(id, space, title, kind, who.email, who.id, Date.now(), body);
      this.record(who.email, 'Shared ' + kind, title, space);
      return id;
    });
  }
  file(session: Actor, space: string, id: string, remove = false) {
    return this.transaction(() => {
      const {who,role} = this.permit(session, space, remove);
      const row = this.db.prepare('SELECT name,authorId,body FROM items WHERE space=? AND id=?').get(space, id);
      requireTeam(row, 404, missing);
      if (remove) {
        requireTeam(who.owner || role === 'admin' || row.authorId === who.id);
        this.db.prepare('DELETE FROM items WHERE id=? AND space=?').run(id, space);
      }
      this.record(who.email, remove ? 'Removed project' : 'Opened project', String(row.name), space);
      return row.body as Uint8Array;
    });
  }
}
