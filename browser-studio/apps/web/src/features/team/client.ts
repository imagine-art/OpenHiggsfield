export interface SharedProject {id:string; name:string; creator:string; authorId:string; created:number; size:number; kind:'edit'|'film'}
export interface Space {
  id:string; name:string; bytes:number; used:number; role:'owner'|'admin'|'viewer'|'editor';
  archived?:number;
  direct?:{id:string;name:string;active:number;role:'viewer'|'editor'}[];
  items:SharedProject[]; grants?:{target:string;role:string}[];
  available?:number;
  maxUpload?:number;
  limits?:{target:string;bytes:number;perMember:number}[];
}
export interface Activity {seq:number;created:number;who:string;action:string;target:string;space?:string;workspace?:string}
export interface Connection {
  service:'team-v1'; organization:string; maxFileSize:number; directorySync:boolean;
}
export interface Workspace extends Connection {
  who:{id:string;email:string;owner:boolean};
  spaces:Space[];
  records?: Activity[];
  directory?: Member[];
  membership?: {team:string;member:string}[];
  expiresAt?: number;
  view?: string;
  canBill:boolean; billingConfigured:boolean; reviewer?:boolean;
  used?:number; limit?:number; account:string;
}
export interface Member {id:string;name:string;kind:'User'|'Group';active:number;version?:number}
export type State = Connection | Workspace;

export const bytes = (value:number) => {
  const i = value >= 2**30 ? 3 : value >= 2**20 ? 2 : value >= 2**10 ? 1 : 0;
  return (value / 1024**i).toLocaleString(undefined,{maximumFractionDigits:2}) + ' ' + ['B','KiB','MiB','GiB'][i];
};
export type TeamActions = {
  run:(fn:()=>Promise<void>,success?:string)=>Promise<void>;
  busy:boolean;
};

export class ServiceError extends Error {
  status:number;
  constructor(status:number, message:string) {super(message); this.status=status;}
}
export async function request<T>(team:Workspace|undefined, path:string, input?:unknown, signal?:AbortSignal):Promise<T> {
  const file = input instanceof Blob;
  const response = await fetch('/team-api/' + path,{
    signal:AbortSignal.any([AbortSignal.timeout(file ? 120000 : 45000), ...(signal ? [signal] : [])]),
    mode:'same-origin', credentials:'same-origin', redirect:'error', cache:'no-store',
    headers:{
      ...(team?.view && {'x-team-view':team.view}),
      ...(input !== undefined && {'content-type':file ? 'application/octet-stream' : 'application/json'})
    },
    ...(input !== undefined && {method:'POST',body:file ? input : JSON.stringify(input)})
  });
  const type = response.headers.get('Content-Type') ?? '';
  if (response.ok && path.startsWith('file?') && type.startsWith('application/octet-stream')) return await response.blob() as T;
  const result = type.startsWith('application/json') ? await response.json() : undefined;
  if (!response.ok || !result || (path === 'state' && result.service !== 'team-v1')) {
    throw new ServiceError(response.status, result?.error || 'The team service did not answer. Check the connection and try again.');
  }
  return result;
}

export function secureLink(value?:string) {
  if (!value) return;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* Skip invalid external links. */ }
}
export async function leave(team:Workspace|undefined, path:string, data:unknown={}) {
  const url = secureLink((await request<{url:string}>(team,path,data)).url);
  if (!url) throw Error('A secure link was unavailable. Ask your team owner to check the connection.');
  location.assign(url);
}
