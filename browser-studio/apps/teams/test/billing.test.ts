import {test} from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import {WorkspaceStore} from '../src/store.ts';
import {Billing} from '../src/billing.ts';
import {verifyIdentity, externalUrl} from '../src/service.ts';

test('only accepts verified identities from the configured SAML broker', () => {
  const claims = {identity_provider:'staff', email:'owner@example.org', sub:'id', email_verified:true, exp: Math.floor(Date.now()/1000)+10};
  assert.equal(verifyIdentity(claims, 'staff').email, claims.email);
  assert.throws(() => verifyIdentity({...claims, exp:1}, 'staff'));
  assert.throws(() => verifyIdentity({...claims, email_verified:false}, 'staff'));
  assert.throws(() => verifyIdentity(claims, 'wrong'));
  assert.throws(() => externalUrl('http://example.org'));
});

test('prices, portal and refunds use the configured customer and require separate approval',async () => {
  const db = new WorkspaceStore(':memory:', 'owner@example.org', 'test');
  db.provision('User',{userName:'reviewer@example.org'});
  db.provision('User',{userName:'other@example.org'});
  const lead = db.login('a', 'owner@example.org', true);
  const reviewer = db.login('b', 'reviewer@example.org', true);
  const member = db.login('c', 'other@example.org', true);
  let status = 'active';
  let refundCount = 0;
  const price = {id:'monthly', active:true, billing_scheme:'per_unit', recurring:{interval:'month',usage_type:'licensed'},
    metadata:{storage_bytes:'200'}, unit_amount:321, product:{active:true, name:'Team'}};
  const stripe = {
    prices:{retrieve:async () => price},
    subscriptions:{list:async () => ({data:[{status,items:{data:[{price}]}}]})},
    invoices:{
      list:async () => ({data:[]}),
      retrieve:async (id:string) => ({status:'paid',customer:id === 'in_1' ? 'cus_1' : 'cus_2',amount_paid:200,currency:'usd'})
    },
    invoicePayments:{list:async () => ({data:[{invoice:'in_1', payment:{payment_intent:'pi_1'},amount_paid:200,currency:'usd'}]})},
    refunds:{create:async (params:unknown, options:unknown) => {
      ++refundCount;
      assert.deepEqual(params,{payment_intent:'pi_1',amount:200,reason:'requested_by_customer',metadata:{teamInvoice:'in_1'}});
      assert.deepEqual(options,{idempotencyKey:'team-refund-in_1'});
      return {id:'re_1',status:'succeeded'};
    }},
    billingPortal:{sessions:{create:async (params:{customer:string})=>({url:params.customer})}},
    checkout:{sessions:{list:async()=>({data:[]}),create:async (params:{customer:string;allow_promotion_codes:boolean})=>{
      assert.equal(params.allow_promotion_codes,true);
      return {url:params.customer};
    }}}
  } as unknown as Stripe;
  const billing = new Billing(db,{customer:'cus_1',prices:['monthly'],reviewer:'reviewer@example.org',returnUrl:'https://example.org',included:100},stripe);
  assert.equal(await billing.limit(),200);
  await assert.rejects(() => billing.account(member));
  await assert.rejects(() => billing.portal(member));
  assert.equal(await billing.portal(lead),'cus_1');
  await assert.rejects(() => billing.checkout(lead,'monthly'));
  status = 'canceled';
  assert.equal(await billing.limit(),100);
  await assert.rejects(() => billing.checkout(lead,'other'));
  assert.equal(await billing.checkout(lead,'monthly'),'cus_1');
  await assert.rejects(() => billing.request(lead,'in_2','Incorrect charge'));
  await billing.request(lead,'in_1','Incorrect charge');
  await assert.rejects(() => billing.request(lead,'in_1','Duplicate'));
  await assert.rejects(() => billing.review(lead,'in_1','approve'));
  assert.equal(refundCount,0);
  await billing.review(reviewer,'in_1','approve');
  await assert.rejects(() => billing.review(reviewer,'in_1','approve'));
  assert.equal(refundCount,1);
  assert.equal((await billing.account(lead)).requests[0]?.status,'succeeded');
  db.db.close();
});
