import { timingSafeEqual } from 'node:crypto';
import SCIMMY from 'scimmy';
import { type WorkspaceStore, TeamError, requireTeam } from './store.ts';

export function authorizeDirectory(header: string | undefined, token: string | undefined) {
  const value = Buffer.from(header || '');
  const expected = Buffer.from('Bearer ' + token);
  requireTeam(token && token.length >= 32 && value.length === expected.length && timingSafeEqual(value, expected),
    401, 'Use the directory token for this organization.');
}

export function scimError(error: unknown) {
  const known = error instanceof TeamError || error instanceof SCIMMY.Types.SCIMError;
  const status = known ? Number(error.status) : error instanceof TypeError || error instanceof SyntaxError || error instanceof URIError ? 400 : 500;
  return { status, body: {
    schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'],
    status: String(status), detail: known ? error.message : 'Check the directory request and try again.',
    ...(error instanceof SCIMMY.Types.SCIMError ? {scimType:error.scimType} : status === 409 && {scimType:'uniqueness'})
  }};
}

const pageSize = 200;
function discovery(url: URL) {
  const meta = /^\/team-api\/scim\/v2\/(ServiceProviderConfig|Schemas|ResourceTypes)(?:\/([^/]+))?\/?$/.exec(url.pathname);
  if (!meta) return;
  const base = url.origin + '/team-api/scim/v2/' + meta[1];
  const id = meta[2] && decodeURIComponent(meta[2]);
  if (meta[1] === 'ServiceProviderConfig' && !id) {
    return new SCIMMY.Schemas.ServiceProviderConfig({
      ...SCIMMY.Config.get(), patch:{supported:true}, filter:{supported:true, maxResults:pageSize},
      etag:{supported:true},sort:{supported:true},
      authenticationSchemes:[{type:'oauthbearertoken',name:'Bearer token',description:'Use the private directory token.'}]
    }, base);
  }
  const resources = [SCIMMY.Resources.User, SCIMMY.Resources.Group];
  const entries = meta[1] === 'Schemas'
    ? resources.map(resource => resource.schema.definition.describe(base))
    : resources.map(resource => new SCIMMY.Schemas.ResourceType({...resource.describe(),id:resource.schema.definition.name,schema:resource.schema.id},base));
  if (!id) return new SCIMMY.Messages.ListResponse<SCIMMY.Types.Schema>(entries);
  const entry = entries.find(value=>value.id === id);
  requireTeam(entry && meta[1] !== 'ServiceProviderConfig', 404, 'This directory type is unavailable.');
  return entry;
}

type Entry = NonNullable<ReturnType<WorkspaceStore['identity']>>;
const version = (row:Entry) => '"' + row.id + '-' + row.version + '"';
const matches = (condition:string, tag:string) => condition.trim()==='*' || condition.split(',').some(value=>value.trim()===tag);

/** Delegates schema validation, PATCH semantics, filtering, sorting and pagination to SCIMMY. */
export async function directory(store: WorkspaceStore, url: URL, method: string, body?: unknown,
  conditions:{ifMatch?:string; ifNoneMatch?:string} = {}) {
  const metadata = method === 'GET' && discovery(url);
  if (metadata) return {status:200,body:metadata};
  const match = /^\/team-api\/scim\/v2\/(Users|Groups)(?:\/([\w-]+))?\/?$/.exec(url.pathname);
  requireTeam(match, 404, 'Use Users or Groups.');
  const kind = match[1] === 'Users' ? 'User' : 'Group';
  const id = match[2];
  const Schema = SCIMMY.Schemas[kind];
  const base = url.origin + '/team-api/scim/v2/' + match[1];
  const present = (row:Entry) => new Schema({...store.details(row),meta:{version:version(row)}}, 'out', base);
  const previous = id ? store.identity(id) : undefined;
  if (id) requireTeam(previous?.kind === kind, 404, 'This directory entry could not be found.');
  if (previous) {
    const etag = version(previous);
    requireTeam(!conditions.ifMatch || matches(conditions.ifMatch,etag),412,'This entry changed. Read it again.');
    if (conditions.ifNoneMatch && matches(conditions.ifNoneMatch,etag)) {
      requireTeam(method==='GET',412,'This entry already exists.');
      return {status:304,etag};
    }
  }

  if (method === 'GET') {
    if (previous) return {status:200, body:present(previous), etag:version(previous)};
    let entries = store.directory(kind).map(present);
    const filter = url.searchParams.get('filter');
    if (filter) entries = new SCIMMY.Types.Filter(filter).match(entries);
    const startIndex = Math.max(1, Number(url.searchParams.get('startIndex') ?? 1));
    const count = Math.max(0, Math.min(pageSize, Number(url.searchParams.get('count') ?? 100)));
    requireTeam(Number.isSafeInteger(startIndex) && Number.isInteger(count),400,'Use whole numbers for pagination.');
    if (!count) return {status:200,body:{schemas:[SCIMMY.Messages.ListResponse.id],totalResults:entries.length,startIndex,itemsPerPage:0,Resources:[]}};
    const sortBy = url.searchParams.get('sortBy');
    const sortOrder = url.searchParams.get('sortOrder') ?? 'ascending';
    requireTeam(sortOrder==='ascending' || sortOrder==='descending',400,'Choose ascending or descending order.');
    return {status:200, body:new SCIMMY.Messages.ListResponse(entries, {startIndex,count,...(sortBy && {sortBy,sortOrder})})};
  }
  if (method === 'DELETE' && id) {
    store.removeIdentity(kind, id);
    return {status: 204};
  }
  requireTeam(id ? method === 'PATCH' || method === 'PUT' : method === 'POST', 400, 'Check the operation and resource.');
  requireTeam(body && typeof body === 'object' && !Array.isArray(body), 400, 'A directory entry is required.');
  const saved = previous && present(previous);
  const patched = method === 'PATCH' && saved
    ? await new SCIMMY.Messages.PatchOp(body as ConstructorParameters<typeof SCIMMY.Messages.PatchOp>[0]).apply(saved)
    : new Schema(body, 'in');
  if (id) requireTeam(store.identity(id)?.version === previous?.version,412,'This entry changed. Read it again.');
  const resource = patched ?? saved;
  requireTeam(resource, 400, 'A directory entry is required.');
  const row = store.provision(kind, resource, id);
  return {status:id ? 200 : 201, body:present(row), location:base + '/' + row.id, etag:version(row)};
}
