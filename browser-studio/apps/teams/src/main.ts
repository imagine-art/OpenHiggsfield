import { createServer } from 'node:http';
import Stripe from 'stripe';
import { WorkspaceStore, capacity, label, requireTeam } from './store.ts';
import { discoverProvider, externalUrl, teamService } from './service.ts';
import { Billing } from './billing.ts';

const env = process.env;
function required(name: string) {
  const value = env[name]?.trim();
  if (!value) throw new Error('Set ' + name + ' on the private team service.');
  return value;
}
process.umask(0o077);
const site = externalUrl(required('TEAM_SITE'));
const issuer = externalUrl(required('TEAM_ISSUER'));
const clientId = required('TEAM_CLIENT');
const clientSecret = required('TEAM_CLIENT_SECRET');
const saml = required('TEAM_SAML_ALIAS');
const organization = label(required('TEAM_NAME'));
const included = capacity(Number(required('TEAM_STORAGE_BYTES')));
const directoryToken = env.TEAM_SCIM_TOKEN;
requireTeam(!directoryToken || directoryToken.length >= 32, 400, 'Use a long, random directory token.');
const config = await discoverProvider(issuer,clientId,clientSecret);
const store = new WorkspaceStore(required('TEAM_DB'),required('TEAM_OWNER'),issuer.href);
const billing = env.TEAM_STRIPE_KEY ? new Billing(store, {
  customer:required('TEAM_STRIPE_CUSTOMER'),
  prices:required('TEAM_STRIPE_PRICES').split(',').map(value => value.trim()),
  reviewer:required('TEAM_REFUND_REVIEWER'), returnUrl:site.href + '#/team/account', included
},new Stripe(env.TEAM_STRIPE_KEY,{timeout:12000, maxNetworkRetries:1})) : undefined;
const handle = teamService(store,{site,issuer,clientId,clientSecret,saml,organization,included,directoryToken},config,billing);
const server = createServer({requestTimeout:120_000},(req,res) => { void handle(req,res); });
server.listen(Number(env.TEAM_PORT || 5195), '127.0.0.1');
