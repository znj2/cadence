import { db, FOUNDER_EMAILS, transaction } from './db.js';
import { todayKey } from './day.js';

export const TRIAL_DAYS = 7;
export const FOUNDING_SPOTS_TOTAL = 20;
export const TRIAL_ENDED_MESSAGE =
  'Your 7-day free trial has ended — subscribe to unlock your workspace and keep your streak alive.';

// Prices are in pence and shown in GBP.
// To switch checkout on, set STRIPE_SECRET_KEY. Each plan can also use a fixed Stripe
// Price ID from its own environment variable. Without one, Stripe builds the price
// from the amount below. This keeps the plans ready for live keys without a rebuild.
const PLAN_DEFS = [
  {
    id: 'founding_monthly',
    group: 'founding',
    name: 'Founding Monthly',
    amount: 399,
    priceLabel: '£3.99',
    periodLabel: '/month',
    detail: 'Billed monthly. Your price is locked for life.',
    interval: 'month',
    intervalCount: 1,
    stripePriceEnv: 'STRIPE_PRICE_FOUNDING_MONTHLY',
  },
  {
    id: 'founding_annual',
    group: 'founding',
    name: 'Founding Annual',
    amount: 2499,
    priceLabel: '£24.99',
    periodLabel: '/year',
    detail: 'Billed yearly. Locked for life. Save 48%.',
    interval: 'year',
    intervalCount: 1,
    stripePriceEnv: 'STRIPE_PRICE_FOUNDING_ANNUAL',
  },
  {
    id: 'monthly',
    group: 'standard',
    name: 'Monthly',
    amount: 699,
    priceLabel: '£6.99',
    periodLabel: '/month',
    detail: 'Billed monthly. Cancel anytime.',
    interval: 'month',
    intervalCount: 1,
    stripePriceEnv: 'STRIPE_PRICE_MONTHLY',
  },
  {
    id: 'quarterly',
    group: 'standard',
    name: '3 Months',
    amount: 1699,
    priceLabel: '£16.99',
    periodLabel: '/3 months',
    detail: 'Billed every 3 months. Works out at £5.66 a month.',
    interval: 'month',
    intervalCount: 3,
    stripePriceEnv: 'STRIPE_PRICE_QUARTERLY',
  },
  {
    id: 'annual',
    group: 'standard',
    name: 'Annual',
    amount: 4999,
    priceLabel: '£49.99',
    periodLabel: '/year',
    detail: 'Billed yearly. Works out at £4.17 a month. Save 40%.',
    interval: 'year',
    intervalCount: 1,
    stripePriceEnv: 'STRIPE_PRICE_ANNUAL',
  },
];

function toPublicPlan(plan) {
  return {
    id: plan.id,
    group: plan.group,
    name: plan.name,
    amount: plan.amount,
    currency: 'GBP',
    priceLabel: plan.priceLabel,
    periodLabel: plan.periodLabel,
    detail: plan.detail,
  };
}

export function getPlan(planId) {
  if (typeof planId !== 'string') return null;
  return PLAN_DEFS.find((plan) => plan.id === planId) || null;
}

export function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function isFounderEmail(email) {
  return FOUNDER_EMAILS.includes(normalizeEmail(email));
}

export function stripeConfigured() {
  return Boolean((process.env.STRIPE_SECRET_KEY || '').trim());
}

export function getPaidFoundersCount() {
  const row = db.prepare('SELECT COUNT(*) AS count FROM users WHERE founding_member = 1').get();
  return Number(row?.count) || 0;
}

function dateKeyToUtc(dateKey) {
  const [year, month, day] = String(dateKey).split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

function daysBetween(startKey, endKey) {
  return Math.round((dateKeyToUtc(endKey) - dateKeyToUtc(startKey)) / 86400000);
}

function trialStartFor(row) {
  const stored = typeof row.trial_start_date === 'string' ? row.trial_start_date.slice(0, 10) : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(stored)) return stored;
  const created = typeof row.created_at === 'string' ? row.created_at.slice(0, 10) : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(created) ? created : todayKey();
}

// Day 1 is the sign-up day. Days 1–7 have full access. Day 8 starts the soft lock.
export function getBillingSnapshot(row) {
  const founderAccount = isFounderEmail(row.email);
  const accountStatus =
    founderAccount || row.account_status === 'founder_lifetime'
      ? 'founder_lifetime'
      : row.account_status === 'active_subscriber'
        ? 'active_subscriber'
        : 'trial';
  const isFounder = accountStatus === 'founder_lifetime';
  const isSubscriber = accountStatus === 'active_subscriber';
  const trialStartDate = trialStartFor(row);
  const elapsed = Math.max(0, daysBetween(trialStartDate, todayKey()));
  const trialDaysLeft = accountStatus === 'trial' ? Math.max(0, TRIAL_DAYS - elapsed) : 0;
  const trialEnded = accountStatus === 'trial' && elapsed >= TRIAL_DAYS;
  const paidFoundersCount = getPaidFoundersCount();
  const foundingSpotsLeft = Math.max(0, FOUNDING_SPOTS_TOTAL - paidFoundersCount);
  return {
    accountStatus,
    isFounder,
    isSubscriber,
    foundingMember: Number(row.founding_member) === 1 && !isFounder,
    plan: row.plan || null,
    hasFullAccess: !trialEnded,
    trialStartDate,
    trialDaysLeft,
    paidFoundersCount,
    foundingSpotsTotal: FOUNDING_SPOTS_TOTAL,
    foundingSpotsLeft,
    foundingOpen: foundingSpotsLeft > 0,
    stripeConfigured: stripeConfigured(),
  };
}

// Public price list. The in-app plans hide founding prices once all 20 spots are filled.
// The landing page keeps the founding card so it can show the sold-out state.
function publicPricing(paidFoundersCount, { keepFoundingWhenClosed = false } = {}) {
  const foundingSpotsLeft = Math.max(0, FOUNDING_SPOTS_TOTAL - paidFoundersCount);
  const foundingOpen = foundingSpotsLeft > 0;
  return {
    currency: 'GBP',
    foundingOpen,
    foundingSpotsLeft,
    foundingSpotsTotal: FOUNDING_SPOTS_TOTAL,
    founding:
      foundingOpen || keepFoundingWhenClosed
        ? PLAN_DEFS.filter((plan) => plan.group === 'founding').map(toPublicPlan)
        : [],
    standard: PLAN_DEFS.filter((plan) => plan.group === 'standard').map(toPublicPlan),
  };
}

// Billing state plus the current price list. Founding prices show only while spots remain.
export function getBillingState(row) {
  const snapshot = getBillingSnapshot(row);
  return {
    ...snapshot,
    pricing: publicPricing(snapshot.paidFoundersCount),
  };
}

// Price list for the public landing page. Keeps the founding card so the page can
// show its sold-out state once all 20 spots are filled.
export function getPublicPricing() {
  return publicPricing(getPaidFoundersCount(), { keepFoundingWhenClosed: true });
}

// The user object the client sees. `username` stays the display name for the existing UI.
export function publicUser(row) {
  const billing = getBillingSnapshot(row);
  return {
    id: row.id,
    username: row.display_name || row.username,
    email: row.email || '',
    accountStatus: billing.accountStatus,
    plan: billing.plan,
    foundingMember: billing.foundingMember,
    hasFullAccess: billing.hasFullAccess,
    trialStartDate: billing.trialStartDate,
    trialDaysLeft: billing.trialDaysLeft,
    foundingSpotsLeft: billing.foundingSpotsLeft,
    foundingSpotsTotal: billing.foundingSpotsTotal,
    stripeConfigured: billing.stripeConfigured,
  };
}

// Mark an account as an active subscriber. The future Stripe webhook calls this.
// The first 20 paying users keep Founding Member status, and with it their locked price.
export function activateSubscription(
  userId,
  { plan, stripeCustomerId = null, stripeSubscriptionId = null } = {}
) {
  const planRow = getPlan(plan);
  if (!planRow) throw new Error('Unknown plan.');

  // One immediate transaction keeps the 20-spot check and the update together.
  return transaction(() => {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!user) throw new Error('User not found.');
    if (isFounderEmail(user.email)) throw new Error('Founder accounts are already free for life.');

    let foundingMember = Number(user.founding_member) === 1;
    if (planRow.group === 'founding' && !foundingMember) {
      if (getPaidFoundersCount() >= FOUNDING_SPOTS_TOTAL) {
        throw new Error('All 20 Founding spots are filled.');
      }
      foundingMember = true;
    }

    db.prepare(
      `UPDATE users
       SET account_status = 'active_subscriber',
           plan = ?,
           founding_member = ?,
           subscribed_at = COALESCE(subscribed_at, ?),
           stripe_customer_id = COALESCE(?, stripe_customer_id),
           stripe_subscription_id = COALESCE(?, stripe_subscription_id)
       WHERE id = ?`
    ).run(
      planRow.id,
      foundingMember ? 1 : 0,
      new Date().toISOString(),
      stripeCustomerId,
      stripeSubscriptionId,
      userId
    );
    return db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  });
}

// Create a Stripe Checkout session for a plan. Uses a fixed Price ID when one is set,
// otherwise Stripe builds the subscription price from the plan amount above.
export async function createCheckoutSession(user, plan, origin) {
  const key = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (!key) throw new Error('Stripe is not configured.');
  const baseUrl = (process.env.APP_URL || process.env.PUBLIC_URL || origin || '').replace(/\/+$/, '');
  const params = new URLSearchParams();
  params.set('mode', 'subscription');
  params.set('success_url', `${baseUrl}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`);
  params.set('cancel_url', `${baseUrl}/?checkout=cancelled`);
  params.set('client_reference_id', String(user.id));
  if (user.email) params.set('customer_email', user.email);
  params.set('metadata[user_id]', String(user.id));
  params.set('metadata[plan]', plan.id);
  params.set('metadata[founding]', plan.group === 'founding' ? '1' : '0');
  params.set('subscription_data[metadata][user_id]', String(user.id));
  params.set('subscription_data[metadata][plan]', plan.id);
  params.set('subscription_data[metadata][founding]', plan.group === 'founding' ? '1' : '0');
  params.set('line_items[0][quantity]', '1');

  const priceId = (process.env[plan.stripePriceEnv] || '').trim();
  if (priceId) {
    params.set('line_items[0][price]', priceId);
  } else {
    params.set('line_items[0][price_data][currency]', 'gbp');
    params.set('line_items[0][price_data][unit_amount]', String(plan.amount));
    params.set('line_items[0][price_data][recurring][interval]', plan.interval);
    params.set('line_items[0][price_data][recurring][interval_count]', String(plan.intervalCount));
    params.set('line_items[0][price_data][product_data][name]', `Cadence — ${plan.name}`);
  }

  const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params,
    signal: AbortSignal.timeout(20000),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.url) {
    throw new Error(payload?.error?.message || 'Stripe Checkout could not start.');
  }
  return { id: payload.id || null, url: payload.url };
}
