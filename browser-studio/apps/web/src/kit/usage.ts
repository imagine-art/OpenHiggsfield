import type {GenerateRequest} from '@openhiggsfield/contracts';
import {live} from '@openhiggsfield/studio-core';

interface Usage {
  sent:number;
  limit:number | null;
  rates:Record<string,number>;
}
const storage = 'openhiggsfield.provider-usage.v1';
const valid = (value:number) => Number.isSafeInteger(value) && value >= 0;
const money = (micros:number) => '$' + (micros/1_000_000).toFixed(6).replace(/0{1,4}$/, '');
function restored():Usage {
  try {
    const item:Usage = JSON.parse(sessionStorage.getItem(storage) || 'null');
    if (valid(item.sent) && (item.limit === null || valid(item.limit)) && item.rates &&
        Object.values(item.rates).every(valid)) return item;
  } catch { /* Storage is optional on private devices. */ }
  return {sent:0, limit:null, rates:{}};
}
export const usage = live(restored());
function save(value:Usage) {
  usage.set(value);
  try { sessionStorage.setItem(storage,JSON.stringify(value)); } catch { /* Applies until reload. */ }
}
export function setLimit(limit:number|null) {
  if (limit !== null && !valid(limit)) return false;
  save({...usage.get(),limit});
  return true;
}
export function modelKey(service:string,model:string) { return JSON.stringify([service, model]); }
export function setRate(key:string, amount:string) {
  const rates = {...usage.get().rates};
  if (!amount) delete rates[key];
  else {
    const value = Math.round(Number(amount)*1_000_000);
    if (!/^\d{1,6}(\.\d{1,6})?$/.test(amount) || !valid(value) || value === 0) return false;
    rates[key] = value;
  }
  save({...usage.get(),rates});
  return true;
}
export function preview(key:string,count:number) {
  const rate = usage.get().rates[key];
  return rate ? 'Your estimate is '+money(rate*count)+' for '+count+' at '+money(rate)+' per request.' :
    'No price supplied. Check the provider’s rate first or add your estimate in GPU.';
}
/** Count attempts even when the provider fails after accepting the job. Never store the prompt or key. */
export function approve(service:string, model:string, count:number, details:string, key=modelKey(service,model), quote?:string) {
  const state = usage.get();
  if (!valid(count) || !count || count > 64) return false;
  if (state.limit !== null && state.sent + count > state.limit) {
    window.alert('This would exceed your tab’s limit of '+state.limit+' provider requests. Review usage in GPU. Nothing sent.');
    return false;
  }
  const review = [
    'Send '+count+' request'+(count > 1 ? 's' : '')+' to '+service+' for '+model+'?',
    'The provider may charge your account.',
    ...(quote ? [quote] : []),
    ...(!quote || state.rates[key] ? [preview(key,count)] : []),
    'Approved in this tab after this order: '+(state.sent+count)+(state.limit === null ? '' : ' of '+state.limit)+'.',
    'Stopping later may only stop the wait. A charge already incurred can remain.',
    '',details,
  ];
  if (!window.confirm(review.join('\n')) || usage.get() !== state) return false;
  save({...state,sent:state.sent+count});
  return true;
}
export function approveMedia(service:string,request:GenerateRequest,count:number,quote?:string) {
  const {model,prompt,aspect,resolution,duration,voice,sound,seed,extras} = request;
  const uploads = [request.start,request.end,request.audio,request.video,request.mask,...(request.references??[])].filter(Boolean);
  const options = [
    model.output,aspect,resolution,duration && duration+' s',voice,sound === undefined ? '' : sound ? 'sound on' : 'sound off',
    seed === undefined ? '' : 'seed '+seed+(count>1?' to '+(seed+count-1):''),
    ...Object.entries(extras??{}).map(([key,value])=>key+' = '+value),
  ].filter(Boolean).join(' · ');
  const sizes = uploads.map(input => (input!.blob.type || 'file')+' ('+input!.blob.size+' bytes)').join(', ');
  return approve(service, model.name+' ('+model.id+')', count,
    [options, 'Uploads: '+(sizes || 'none'),prompt].join('\n'),modelKey(model.provider,model.id),quote);
}
