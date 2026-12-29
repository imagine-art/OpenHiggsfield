import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import * as oidc from 'openid-client';
import { type Actor, WorkspaceStore, TeamError, requireTeam, label } from './store.ts';
import { authorizeDirectory, directory, scimError } from './directory.ts';
import type { Billing } from './billing.ts';

export interface IdentitySettings {
  site: URL; issuer: URL; clientId: string; clientSecret: string; saml: string;
  directoryToken?: string; included: number; organization: string;
}
const maxFileSize = 128 * 1024 * 1024;
const seconds = () => Math.floor(Date.now()/1000);
const random = () => randomBytes(32).toString('hex');
type Session = { actor: Actor; expires: number; view: string };
type Attempt = { verifier: string; state: string; nonce: string; expires: number; account: boolean };

export function externalUrl(value: string) {
  const url = new URL(value);
  requireTeam(url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash, 400, 'Use an HTTPS address.');
  return url;
}
export function discoverProvider(issuer: URL, clientId: string, clientSecret: string) {
  return oidc.discovery(issuer,clientId,clientSecret,undefined,{execute:[oidc.enableNonRepudiationChecks]});
}
export function verifyIdentity(claims: Record<string, unknown> | undefined, provider: string) {
  requireTeam(claims && claims.identity_provider === provider && provider && typeof claims.sub === 'string' &&
    Number.isSafeInteger(claims.exp) && Number(claims.exp) > seconds() && claims.email_verified === true,
    403, 'Use your organization’s sign-in and verify your email.');
  return { subject: claims.sub, email: claims.email, verified: claims.email_verified, expires: Number(claims.exp) };
}

async function read(req: IncomingMessage, max = 64 * 1024) {
  const buffers: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    requireTeam(size <= max, 413, 'The upload is too large. Choose a smaller project.');
    buffers.push(chunk);
  }
  return Buffer.concat(buffers);
}
function cookie(req: IncomingMessage, name: string) {
  return req.headers.cookie?.split(';').map(x => x.trim()).find(x => x.startsWith(name + '='))?.slice(name.length + 1) || '';
}
function setCookie(name: string, value: string, lifetime: number) {
  return name + '=' + value + '; Max-Age=' + lifetime + '; Path=/; Secure; HttpOnly; SameSite=Lax';
}
const sessionKey = '__Host-ohf-session';
const attemptKey = '__Host-ohf-signin';

export function teamService(store: WorkspaceStore, settings: IdentitySettings, config: oidc.Configuration, billing?: Billing) {
  const {site, issuer, organization, saml, directoryToken} = settings;
  store.bindService(site.origin, settings.clientId, saml);
  const callback = site.origin + '/team-api/callback';
  const account = issuer.href.replace(/\/$/,'') + '/account/';
  const attempts = new Map<string, Attempt>();
  const sessions = new Map<string, Session>();
  const expire = () => {
    for (const [id, attempt] of attempts) if (attempt.expires <= seconds()) attempts.delete(id);
    for (const [id, session] of sessions) if (session.expires <= seconds()) sessions.delete(id);
  };
  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    const send = (data: unknown, code = 200, type = 'application/json') => {
      res.writeHead(code, {'content-type':type});
      res.end(code === 204 || code === 304 ? undefined : JSON.stringify(data));
    };
    const redirect = (page: string) => {
      res.writeHead(303, {location: site.href + '#/team' + page});
      res.end();
    };
    let onCallback = false;
    let attemptedSignIn = false;
    let returnPage = '';
    let action: {email:string; path:string; space?:string} | undefined;
    try {
      const url = new URL(req.url || '/', site.origin);
      requireTeam(url.origin === site.origin && url.pathname.startsWith('/team-api/'), 404, 'Unknown operation.');
      const path = url.pathname.slice('/team-api/'.length);
      const method = req.method || '';
      if (path.startsWith('scim/')) {
        const type = 'application/scim+json';
        try {
          authorizeDirectory(req.headers.authorization, directoryToken);
          const input = ['PATCH','PUT','POST'].includes(method) ? JSON.parse((await read(req, 1024*1024)).toString()) : undefined;
          const result = await directory(store,url,method,input,{
            ifMatch:req.headers['if-match'],ifNoneMatch:req.headers['if-none-match']
          });
          if (result.location) res.setHeader('Location', result.location);
          if (result.etag) res.setHeader('ETag', result.etag);
          return send(result.body, result.status, type);
        } catch (e) {
          const problem = scimError(e);
          if (problem.status===401) res.setHeader('WWW-Authenticate','Bearer realm="directory"');
          else if (['POST','PUT','PATCH','DELETE'].includes(method)) {
            try { store.record('Directory','Rejected directory update',method+' · '+problem.status); }
            catch { /* Preserve the directory error if the database is unavailable. */ }
          }
          return send(problem.body, problem.status, type);
        }
      }
      expire();
      const token = cookie(req, sessionKey);
      const current = sessions.get(token);
      if (method === 'GET' && path === 'callback') {
        onCallback = true;
        const key = cookie(req, attemptKey);
        const flow = attempts.get(key);
        attempts.delete(key);
        res.setHeader('set-cookie', setCookie(attemptKey,'',0));
        requireTeam(flow, 401, 'Please sign in again.');
        attemptedSignIn = true;
        returnPage = flow.account ? '/account' : '';
        const tokens = await oidc.authorizationCodeGrant(config, url, {
          pkceCodeVerifier:flow.verifier, expectedState:flow.state, expectedNonce:flow.nonce, idTokenExpected:true
        });
        const identity = verifyIdentity(tokens.claims(), saml);
        const actor = store.login(identity.subject, identity.email, identity.verified);
        sessions.delete(token);
        const id = random();
        const expires = Math.min(seconds() + 3600, identity.expires);
        sessions.set(id, {actor, expires, view:random()});
        res.setHeader('set-cookie', [setCookie(sessionKey,id,expires-seconds()), setCookie(attemptKey,'',0)]);
        return redirect(returnPage);
      }
      // A fixed same-origin API with no CORS. A browser must originate every mutation on the studio page.
      const contentType = req.headers['content-type']?.split(';')[0]?.trim();
      requireTeam(method === 'GET' ? !req.headers.origin || req.headers.origin === site.origin :
        method === 'POST' && req.headers.origin === site.origin && contentType === (path === 'upload' ? 'application/octet-stream' : 'application/json'),
        403, 'Open the studio on your organization’s website.');
      requireTeam(!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin');
      if (method === 'POST' && path === 'login') {
        requireTeam(attempts.size < 500, 429, 'Too many sign-in attempts. Try again in a few minutes.');
        const key = random();
        const verifier = oidc.randomPKCECodeVerifier();
        const state = oidc.randomState();
        const nonce = oidc.randomNonce();
        const authorize = oidc.buildAuthorizationUrl(config, {
          redirect_uri:callback, scope:'openid email profile', nonce, state, kc_idp_hint:saml,
          code_challenge:await oidc.calculatePKCECodeChallenge(verifier), code_challenge_method:'S256'
        });
        attempts.delete(cookie(req,attemptKey));
        attempts.set(key,{verifier, state, nonce, expires:seconds()+300,account:url.searchParams.get('return')==='account'});
        res.setHeader('set-cookie', setCookie(attemptKey,key,300));
        return send({url:authorize.href});
      }
      // Cookies are shared across tabs. An old window must never act as the
      // person who has since signed in, even when both can see the same project.
      const view = req.headers['x-team-view'];
      if (current && (path !== 'state' || view !== undefined)) {
        requireTeam(view === current.view,401,'Your sign-in changed in another tab. Refresh before continuing.');
      }
      if (method === 'POST' && (path === 'logout' || path === 'logout-all')) {
        if (current && path === 'logout-all') {
          const who = store.actor(current.actor);
          for (const [key,session] of sessions) if (session.actor.id === who.id) sessions.delete(key);
          store.record(who.email,'Signed out of all studio sessions');
        }
        sessions.delete(token);
        attempts.delete(cookie(req,attemptKey));
        res.setHeader('set-cookie', [setCookie(sessionKey,'',0), setCookie(attemptKey,'',0)]);
        const name = current && store.identity(current.actor.id)?.name;
        if (name && path === 'logout') store.record(name,'Signed out');
        return send({ok:true});
      }
      if (method === 'GET' && path === 'state') {
        const options = {organization, maxFileSize, directorySync:!!directoryToken, service:'team-v1'};
        if (!current) return send(options);
        try { store.actor(current.actor); } catch {
          sessions.delete(token);
          return send(options);
        }
        const snapshot = store.overview(current.actor);
        const reviewer = billing && billing.options.reviewer === snapshot.who.email;
        const canBill = !!billing && (reviewer || snapshot.who.owner);
        const used = billing ? undefined : store.usage();
        const spaces = snapshot.spaces.map(space=>({...space, maxUpload:Math.max(0,Math.min(
          maxFileSize,space.available,used===undefined ? maxFileSize : settings.included-used))}));
        return send({...options, account, ...snapshot, spaces, view:current.view, expiresAt:current.expires*1000, canBill, billingConfigured:!!billing, reviewer,
          ...(!billing && snapshot.who.owner && {used,limit:settings.included})});
      }
      requireTeam(current, 401, 'Sign in again to open this workspace.');
      const actor = {...current.actor, sessionActive:()=>sessions.get(token) === current && current.expires > seconds()};
      const who = store.actor(actor);
      action = {email:who.email,path};
      const workspace = () => {
        const space = label(url.searchParams.get('space'));
        if (action) action.space = space;
        return space;
      };
      if (method === 'GET' && path === 'activity') {
        return send({records:store.activity(actor,Number(url.searchParams.get('before') ?? Number.MAX_SAFE_INTEGER))});
      }
      if (method === 'GET' && path === 'file') {
        const body = store.file(actor, workspace(), label(url.searchParams.get('id')));
        res.writeHead(200, {'content-type':'application/octet-stream','content-disposition':'attachment'});
        res.end(body);
        return;
      }
      if (method === 'POST' && path === 'upload') {
        const space = workspace();
        const available = Math.max(0,Math.min(maxFileSize,store.uploadRoom(actor,space).available,
          billing ? maxFileSize : settings.included-store.usage()));
        requireTeam(available && Number(req.headers['content-length'] ?? 0) <= available,413,
          'There is not enough room for this copy. Remove another copy or ask the owner for more space.');
        const body = await read(req,available);
        const limit = billing ? await billing.limit() : settings.included;
        requireTeam(sessions.get(token) === current && current.expires > seconds(), 401, 'Your sign-in expired. Sign in and try again.');
        return send({id:store.put(actor,space,url.searchParams.get('name'),url.searchParams.get('kind'),body,limit)});
      }
      if (path === 'billing' && method === 'GET' && billing) return send(await billing.account(actor));
      requireTeam(method === 'POST', 404, 'Unknown team operation.');
      const data = JSON.parse((await read(req)).toString());
      requireTeam(data && typeof data === 'object' && !Array.isArray(data), 400, 'Check the request.');
      requireTeam(sessions.get(token) === current && current.expires > seconds(), 401, 'Please sign in again.');
      store.actor(actor);
      if (path === 'activity') return send({records:store.activity(actor,data.before,data)});
      if (typeof data.space==='string') action.space = data.space;
      if (path === 'remove') store.file(actor,label(data.space),label(data.id),true);
      else if (path === 'space') return send({id:store.saveSpace(actor,data.name,data.bytes,data.space && label(data.space))});
      else if (path === 'archive') store.archive(actor,label(data.space),data.archived);
      else if (path === 'grant' && data.email !== undefined) store.grant(actor,label(data.space),label(data.email,254),data.role,true);
      else if (path === 'grant') store.grant(actor,label(data.space),label(data.target),data.role);
      else if (path === 'limit') store.setLimit(actor,label(data.space),label(data.target),data.bytes,data.perMember);
      else if (path === 'group' && !directoryToken) {
        requireTeam(who.owner);
        const id = data.id === undefined ? undefined : label(data.id);
        if (id) requireTeam(store.identity(id)?.version === data.version,409,'This group changed. Refresh before editing it.');
        if (data.remove) store.removeIdentity('Group',label(id),who.email);
        else {
          requireTeam(Array.isArray(data.members),400,'Choose group members.');
          const members = data.members.map((id: unknown) => ({value:label(id)}));
          store.provision('Group',{displayName:label(data.name),members},id,who.email);
        }
      } else if (path === 'member' && !directoryToken) {
        requireTeam(who.owner);
        if (data.remove) {
          const id = label(data.id);
          requireTeam(id !== who.id);
          store.removeIdentity('User', id, who.email);
        } else if (data.id !== undefined) store.setActive(actor,label(data.id),data.active,data.version);
        else store.provision('User',{userName:data.email, active:true},undefined,who.email);
      } else if (path === 'portal' && billing) return send({url:await billing.portal(actor)});
      else if (path === 'checkout' && billing) return send({url:await billing.checkout(actor,data.price)});
      else if (path === 'refund' && billing) await billing.request(actor,data.invoice,data.reason);
      else if (path === 'review' && billing) await billing.review(actor,data.invoice,data.choice);
      else throw new TeamError(404, 'Unknown team operation.');
      send({ok:true});
    } catch (e) {
      if (onCallback) {
        if (attemptedSignIn) {
          try { store.record('Organization sign-in','Sign-in failed'); }
          catch { /* Keep private provider errors out of the callback. */ }
        }
        return redirect(returnPage+'?signin=failed');
      }
      if (e instanceof TeamError && action && [403,413].includes(e.status)) {
        const space = action.space && /^[a-f0-9-]{36}$/.test(action.space) ? action.space : '';
        try { store.record(action.email,e.status===413?'Size limit reached':'Access denied',action.path.slice(0,64),space); }
        catch { /* Preserve the original rejection if the log is unavailable. */ }
      }
      if (e instanceof TeamError) return send({error:e.message}, e.status);
      if (e instanceof SyntaxError) return send({error:'Send a valid request.'},400);
      // No raw provider errors, URLs, identifiers or tokens in browser responses.
      send({error:'The team service could not finish. Refresh and check the result before retrying.'},502);
    }
  };
}
