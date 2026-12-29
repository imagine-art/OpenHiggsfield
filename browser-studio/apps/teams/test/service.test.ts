import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {IncomingMessage, ServerResponse} from 'node:http';
import {Readable} from 'node:stream';
import {Configuration} from 'openid-client';
import {WorkspaceStore} from '../src/store.ts';
import {teamService} from '../src/service.ts';

// Exercise the handler in memory. No listening socket, provider, secret or account required.
test('the service rejects foreign origins, separates directory auth, and builds a bound SAML login',async()=>{
  const site=new URL('https://studio.example.org/app/');
  const issuer=new URL('https://id.example.org/realms/example');
  const config=new Configuration({issuer:issuer.href,authorization_endpoint:issuer.href+'/protocol/openid-connect/auth'},'studio');
  const store=new WorkspaceStore(':memory:','owner@example.org',issuer.href);
  const directoryToken='x'.repeat(40);
  const run=teamService(store,{site,issuer,organization:'Studio',included:1000,clientId:'studio',clientSecret:'',saml:'example',directoryToken},config);
  async function call(path:string,method='GET',headers:Record<string,string>={},body='{}') {
    const req=Object.assign(Readable.from([Buffer.from(body)]),{
      method, url:'/team-api/'+path,headers:{origin:site.origin,'content-type':'application/json',...headers}
    });
    const responseHeaders:Record<string,string>={};
    let code=0;
    let result='';
    const res={
      setHeader:(name:string,value:string)=>{responseHeaders[name]=value;},
      writeHead:(status:number,values:Record<string,string>)=>{code=status; Object.assign(responseHeaders,values);},
      end:(value?:string)=>{result=value||'';}
    };
    await run(req as unknown as IncomingMessage,res as unknown as ServerResponse);
    return {code,headers:responseHeaders,body:result ? JSON.parse(result) : null};
  }
  assert.equal((await call('login','POST',{origin:'https://other.example.org'})).code,403);
  const settings=await call('state');
  assert.equal(settings.body.directorySync,true);
  assert.equal(settings.body.directory,undefined);
  assert.equal((await call('scim/v2/Users')).code,401);
  const directory=await call('scim/v2/Users','GET',{authorization:'Bearer '+directoryToken});
  assert.equal(directory.body.totalResults,1);
  assert.equal((await call('grant','POST',{authorization:'Bearer '+directoryToken})).code,401);
  const login=await call('login','POST');
  assert.equal(login.code,200);
  const authorize=new URL(login.body.url);
  assert.equal(authorize.searchParams.get('redirect_uri'),site.origin+'/team-api/callback');
  assert.equal(authorize.searchParams.get('kc_idp_hint'),'example');
  assert.equal(authorize.searchParams.get('code_challenge_method'),'S256');
  assert.ok(authorize.searchParams.has('state')&&authorize.searchParams.has('nonce'));
  assert.match(login.headers['set-cookie']!,/Secure; HttpOnly; SameSite=Lax/);
  const denied=await call('callback?error=access_denied');
  assert.equal(denied.headers.location,site.href+'#/team?signin=failed');
  assert.equal((await call('state')).body.who,undefined);
  store.db.close();
});
