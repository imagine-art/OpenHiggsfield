import Stripe from 'stripe';
import { type Actor, type WorkspaceStore, capacity, emailAddress, label, requireTeam } from './store.ts';

export type BillingOptions = {
  customer: string;
  prices: string[];
  reviewer: string;
  returnUrl: string;
  included: number;
};
type Request = { invoice: string; reason: string; amount: number; currency: string; status: string; refund?: string; created: number };
const connected = (id: string | {id: string} | null | undefined) => typeof id === 'string' ? id : id?.id;
const itemLimit = (price: Stripe.Price) => capacity(Number(price.metadata.storage_bytes));

/** The organization owns one Stripe customer. No customer, quota, amount, or
 * payment ID from a browser is trusted. Read live subscriptions on each write. */
export class Billing {
  stripe: Stripe;
  options: BillingOptions;
  store: WorkspaceStore;
  constructor(store: WorkspaceStore, options: BillingOptions, stripe: Stripe) {
    this.store = store;
    this.options = {...options, reviewer: emailAddress(options.reviewer)};
    this.stripe = stripe;
    requireTeam(store.owner !== this.options.reviewer, 400, 'Choose a separate reviewer for refunds.');
    store.db.exec(`CREATE TABLE IF NOT EXISTS refunds (
      invoice TEXT PRIMARY KEY, reason TEXT, amount INTEGER, currency TEXT, status TEXT, refund TEXT, created INTEGER, customer TEXT
    )`);
  }

  private async subscriptions() {
    const {customer, prices} = this.options;
    const list = await this.stripe.subscriptions.list({customer, status:'all', limit:100});
    requireTeam(!list.has_more, 409, 'Ask the billing administrator to check subscriptions.');
    return list.data.flatMap(sub => {
      if (['canceled', 'incomplete_expired'].includes(sub.status)) return [];
      return sub.items.data.filter(i => prices.includes(i.price.id)).map(i => ({
        price: i.price.id, status: sub.status, ends: sub.cancel_at || (sub.cancel_at_period_end ? i.current_period_end : null),
        renews: i.current_period_end, bytes: itemLimit(i.price)
      }));
    });
  }
  async limit() {
    const active = (await this.subscriptions()).filter(s => ['active','trialing'].includes(s.status));
    return Math.max(this.options.included, ...active.map(s => s.bytes));
  }
  private requests() {
    return this.store.db.prepare('SELECT invoice,reason,amount,currency,status,refund,created FROM refunds WHERE customer=? ORDER BY created DESC')
      .all(this.options.customer) as Request[];
  }
  private reviewer(session: Actor) {
    const who = this.store.actor(session);
    requireTeam(who.email === this.options.reviewer);
    return who;
  }

  async account(session: Actor) {
    const {prices, customer, reviewer, included} = this.options;
    const reviewing = this.store.actor(session).email === reviewer;
    if (!reviewing) this.store.actor(session, true);
    for (const request of this.requests()) {
      if (request.refund && !['succeeded', 'failed', 'canceled'].includes(request.status)) {
        const latest = await this.stripe.refunds.retrieve(request.refund);
        if (latest.status) this.store.db.prepare('UPDATE refunds SET status=? WHERE refund=?').run(latest.status, request.refund);
      }
    }
    if (reviewing) {
      this.reviewer(session);
      return {reviewing, requests:this.requests()};
    }
    const subscriptions = await this.subscriptions();
    const plans = await Promise.all(prices.map(async id => {
      const price = await this.stripe.prices.retrieve(id, {expand:['product']});
      const product = price.product;
      requireTeam(price.recurring && price.unit_amount !== null && typeof product !== 'string' && !product.deleted &&
        price.billing_scheme === 'per_unit' && price.recurring.usage_type === 'licensed',
        409, 'Your billing administrator needs to set a recurring team plan.');
      const active = subscriptions.find(x => x.price === id);
      return { id, title:product.name, currency:price.currency, amount:price.unit_amount, test:!price.livemode,
        available:price.active && product.active, interval:price.recurring.interval, every:price.recurring.interval_count,
        offer:price.metadata.offer || '', bytes:itemLimit(price), active };
    }));
    const invoices = await this.stripe.invoices.list({customer, limit:100});
    this.store.actor(session, true);
    return {
      reviewing, requests:this.requests(), plans, included, subscribed:subscriptions.length > 0, used:this.store.usage(),
      limit:Math.max(included, ...subscriptions.filter(s => ['active','trialing'].includes(s.status)).map(s => s.bytes)),
      invoices: invoices.data.filter(i => i.status !== 'draft').map(i => ({
        id:i.id, number:i.number, issued:i.created, status:i.status, pdf:i.invoice_pdf, receipt:i.hosted_invoice_url,
        currency:i.currency, paid:i.amount_paid, due:i.amount_remaining,
        discount:i.total_discount_amounts?.reduce((sum,x) => sum + x.amount, 0)
      }))
    };
  }
  async portal(session: Actor) {
    const who = this.store.actor(session, true);
    const result = await this.stripe.billingPortal.sessions.create({customer:this.options.customer, return_url:this.options.returnUrl});
    this.store.actor(session, true);
    this.store.record(who.email, 'Opened billing portal');
    return result.url;
  }
  async checkout(session: Actor, requested: unknown) {
    const {customer, prices, returnUrl} = this.options;
    const who = this.store.actor(session, true);
    const price = label(requested);
    requireTeam(prices.includes(price));
    requireTeam(!(await this.subscriptions()).length, 409, 'Use Manage subscription to change your plan.');
    const selected = await this.stripe.prices.retrieve(price);
    requireTeam(selected.active && selected.recurring && itemLimit(selected) > 0);
    const open = await this.stripe.checkout.sessions.list({customer, status:'open', limit:100});
    const current = open.data.find(row => row.metadata?.teamPlan);
    this.store.actor(session, true);
    if (current) {
      requireTeam(current.metadata?.teamPlan === price && current.url, 409, 'An earlier checkout is open. Finish or let it expire before starting a different one.');
      return current.url;
    }
    const checkout = await this.stripe.checkout.sessions.create({
      mode:'subscription', customer, line_items:[{price,quantity:1}], allow_promotion_codes:true,
      success_url:returnUrl, cancel_url:returnUrl, metadata:{teamPlan:price}
    }, {idempotencyKey:'team-checkout-' + customer + '-' + Math.floor(Date.now()/3_600_000)});
    requireTeam(checkout.url, 502, 'Checkout could not open. Try again.');
    this.store.actor(session, true);
    this.store.record(who.email, 'Opened checkout', price);
    return checkout.url;
  }
  private async invoice(id: string) {
    requireTeam(/^in_[a-zA-Z0-9_]+$/.test(id), 400, 'Choose an invoice.');
    const invoice = await this.stripe.invoices.retrieve(id);
    requireTeam(connected(invoice.customer) === this.options.customer && invoice.status === 'paid' && invoice.amount_paid > 0,
      403, 'Choose a paid invoice for this account.');
    return invoice;
  }
  async request(session: Actor, invoice: unknown, note: unknown) {
    const who = this.store.actor(session, true);
    const id = label(invoice);
    const reason = label(note, 600);
    const {amount_paid, currency} = await this.invoice(id);
    this.store.transaction(() => {
      this.store.actor(session, true);
      requireTeam(this.store.db.prepare(`INSERT OR IGNORE INTO refunds(invoice,reason,amount,currency,status,created,customer)
        VALUES(?,?,?,?,'requested',?,?)`).run(id, reason, amount_paid, currency, Date.now(), this.options.customer).changes,
        409, 'This invoice already has a refund request. Refresh to see its status.');
      this.store.record(who.email, 'Requested refund', id);
    });
  }
  async review(session: Actor, invoice: unknown, choice: unknown) {
    const who = this.reviewer(session);
    const id = label(invoice);
    const request = this.requests().find(r => r.invoice === id);
    requireTeam(request && (request.status === 'requested' || request.status === 'submitting'), 409, 'Refresh the list of requests.');
    if (choice === 'decline') {
      requireTeam(this.store.db.prepare("UPDATE refunds SET status='declined' WHERE invoice=? AND status='requested'").run(id).changes, 409,
        'This refund is being submitted. Check Stripe before trying again.');
      this.store.record(who.email, 'Declined refund', id);
      return;
    }
    requireTeam(choice === 'approve');
    const current = await this.invoice(id);
    const payments = await this.stripe.invoicePayments.list({invoice:id, status:'paid', limit:2});
    const payment = payments.data[0];
    const intent = connected(payment?.payment.payment_intent);
    const charge = connected(payment?.payment.charge);
    requireTeam(payment && connected(payment.invoice) === id && (intent || charge) && payments.data.length === 1 &&
      !payments.has_more && payment.amount_paid === request.amount && current.amount_paid === request.amount &&
      payment.currency === request.currency, 409, 'Check this payment in Stripe. Only single payments can be refunded here.');
    this.reviewer(session);
    requireTeam(this.store.db.prepare("UPDATE refunds SET status='submitting' WHERE invoice=? AND status IN ('requested','submitting')").run(id).changes, 409,
      'This request already has a decision. Refresh the page.');
    // Retrying an interrupted request uses the same idempotency key and payment, never a second full refund.
    const refund = await this.stripe.refunds.create({
      ...(intent ? {payment_intent:intent} : {charge}), amount:request.amount, reason:'requested_by_customer', metadata:{teamInvoice:id}
    }, {idempotencyKey:'team-refund-' + id});
    this.store.transaction(() => {
      const saved = this.store.db.prepare("UPDATE refunds SET refund=?, status=? WHERE invoice=? AND status='submitting'")
        .run(refund.id, refund.status || 'pending', id);
      if (saved.changes) this.store.record(who.email, 'Submitted refund', id);
    });
  }
}
