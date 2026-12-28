import { AlertCircle, Loader2 } from 'lucide-react';
import { PricingPlans } from './PricingPlans';
import type { BillingState } from '../types';

interface PricingPanelProps {
  billing: BillingState | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  busyPlan: string | null;
  onChoose: (planId: string) => void;
}

// Shared body for the pricing modal and the Day-8 paywall: loading, retry, then plans.
export function PricingPanel({ billing, loading, error, onRetry, busyPlan, onChoose }: PricingPanelProps) {
  if (billing) return <PricingPlans billing={billing} busyPlan={busyPlan} onChoose={onChoose} />;
  if (loading) {
    return (
      <div className="pricing-loading" role="status">
        <Loader2 size={18} className="spin" aria-hidden="true" />
        Loading plans…
      </div>
    );
  }
  if (error) {
    return (
      <div className="form-error" role="alert">
        <AlertCircle size={15} aria-hidden="true" />
        <span>{error}</span>
        <button type="button" className="link-btn" onClick={onRetry}>
          Try again
        </button>
      </div>
    );
  }
  return null;
}
