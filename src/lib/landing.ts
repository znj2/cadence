import type { BillingPricing } from '../types';

// Landing page constants shared by the page and the sign-in view.
export const WAITLIST_URL = 'https://tally.so/r/jex1vE';

// Shown only if /api/public/config cannot be reached. Mirrors server/billing.js,
// which stays the source of truth for prices and founding spots.
export const FALLBACK_PRICING: BillingPricing = {
  currency: 'GBP',
  foundingOpen: true,
  foundingSpotsLeft: 20,
  foundingSpotsTotal: 20,
  founding: [
    {
      id: 'founding_monthly',
      group: 'founding',
      name: 'Founding Monthly',
      amount: 399,
      currency: 'GBP',
      priceLabel: '£3.99',
      periodLabel: '/month',
      detail: 'Billed monthly. Your price is locked for life.',
    },
    {
      id: 'founding_annual',
      group: 'founding',
      name: 'Founding Annual',
      amount: 2499,
      currency: 'GBP',
      priceLabel: '£24.99',
      periodLabel: '/year',
      detail: 'Billed yearly. Locked for life. Save 48%.',
    },
  ],
  standard: [
    {
      id: 'monthly',
      group: 'standard',
      name: 'Monthly',
      amount: 699,
      currency: 'GBP',
      priceLabel: '£6.99',
      periodLabel: '/month',
      detail: 'Billed monthly. Cancel anytime.',
    },
    {
      id: 'quarterly',
      group: 'standard',
      name: '3 Months',
      amount: 1699,
      currency: 'GBP',
      priceLabel: '£16.99',
      periodLabel: '/3 months',
      detail: 'Billed every 3 months. Works out at £5.66 a month.',
    },
    {
      id: 'annual',
      group: 'standard',
      name: 'Annual',
      amount: 4999,
      currency: 'GBP',
      priceLabel: '£49.99',
      periodLabel: '/year',
      detail: 'Billed yearly. Works out at £4.17 a month. Save 40%.',
    },
  ],
};
