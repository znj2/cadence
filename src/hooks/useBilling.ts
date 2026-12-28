import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, errorMessage } from '../api';
import { useToast } from '../components/Toast';
import type { BillingState } from '../types';

interface FetchBillingResponse {
  billing: BillingState;
}

// Loads the current billing state and price list. Founding spots can fill up at any
// time, so this always asks the server instead of trusting cached user data.
export function useBilling(active: boolean) {
  const [billing, setBilling] = useState<BillingState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async (): Promise<BillingState | null> => {
    setLoading(true);
    setError(null);
    try {
      const response = await api<FetchBillingResponse>('/api/billing');
      setBilling(response.billing);
      return response.billing;
    } catch (loadError) {
      setError(errorMessage(loadError));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (active) void reload();
  }, [active, reload]);

  return { billing, loading, error, reload };
}

interface CheckoutOutcome {
  url: string | null;
  message: string | null;
  comingSoon: boolean;
}

async function requestCheckout(planId: string): Promise<CheckoutOutcome> {
  try {
    const response = await api<{ url?: string }>('/api/billing/checkout', {
      method: 'POST',
      body: { plan: planId },
    });
    if (response.url) return { url: response.url, message: null, comingSoon: false };
    return {
      url: null,
      message: 'Checkout did not return a payment link. Please try again.',
      comingSoon: false,
    };
  } catch (checkoutError) {
    const comingSoon = checkoutError instanceof ApiError && checkoutError.status === 503;
    return { url: null, message: errorMessage(checkoutError), comingSoon };
  }
}

// Starts checkout for a plan. With Stripe connected the browser goes to Stripe.
// Without live keys the server answers with a friendly "coming soon" notice.
export function useCheckout({ onRefresh }: { onRefresh: () => void | Promise<unknown> }) {
  const { notify } = useToast();
  const [busyPlan, setBusyPlan] = useState<string | null>(null);

  const choosePlan = useCallback(
    async (planId: string) => {
      if (busyPlan) return;
      setBusyPlan(planId);
      const outcome = await requestCheckout(planId);
      setBusyPlan(null);
      if (outcome.url) {
        window.location.assign(outcome.url);
        return;
      }
      if (outcome.message) {
        notify(outcome.message, outcome.comingSoon ? 'default' : 'error');
      }
      if (!outcome.comingSoon) void onRefresh();
    },
    [busyPlan, notify, onRefresh]
  );

  return { busyPlan, choosePlan };
}
