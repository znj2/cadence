import { Check, Loader2, Sparkles } from 'lucide-react';
import type { BillingPlan, BillingState } from '../types';

interface PricingPlansProps {
  billing: BillingState;
  busyPlan: string | null;
  onChoose: (planId: string) => void;
}

function buttonLabel(plan: BillingPlan, billing: BillingState): string {
  if (billing.accountStatus === 'founder_lifetime') return 'Included — Founder Lifetime Free';
  if (billing.accountStatus === 'active_subscriber') {
    return billing.plan === plan.id ? 'Your current plan' : 'Subscription active';
  }
  if (!billing.stripeConfigured) return 'Subscribe — Stripe Checkout Coming Soon';
  return `Subscribe — ${plan.priceLabel}${plan.periodLabel}`;
}

function StatusBanner({ billing }: { billing: BillingState }) {
  let icon = <Sparkles size={15} aria-hidden="true" />;
  let title: string;
  let note: string;
  let highlight = false;

  if (billing.accountStatus === 'founder_lifetime') {
    highlight = true;
    title = 'Founder Lifetime Free';
    note = 'Full access to every feature, forever. There is nothing to pay.';
  } else if (billing.accountStatus === 'active_subscriber') {
    highlight = true;
    icon = <Check size={15} aria-hidden="true" />;
    title = billing.foundingMember ? 'Founding Member — price locked for life' : 'Subscription active';
    note = 'You have full access to every feature.';
  } else if (billing.trialDaysLeft <= 0) {
    title = 'Your free trial has ended';
    note = 'Choose a plan to unlock your workspace. Your data is safe.';
  } else {
    const days = billing.trialDaysLeft;
    title = days === 1 ? 'Last day of your free trial' : `${days} days left in your free trial`;
    note = 'Pick a plan now to keep full access after Day 7.';
  }

  return (
    <div className={`pricing-status ${highlight ? 'is-highlight' : ''}`}>
      <span className="pricing-status-icon" aria-hidden="true">
        {icon}
      </span>
      <div className="pricing-status-copy">
        <strong>{title}</strong>
        <span>{note}</span>
      </div>
    </div>
  );
}

function PlanCard({
  plan,
  billing,
  busy,
  disabled,
  onChoose,
}: {
  plan: BillingPlan;
  billing: BillingState;
  busy: boolean;
  disabled: boolean;
  onChoose: (planId: string) => void;
}) {
  const founding = plan.group === 'founding';
  return (
    <article className={`plan-card ${founding ? 'is-founding' : ''}`}>
      <div className="plan-card-top">
        <span className="plan-name">{plan.name}</span>
        {founding && <span className="plan-tag">Founding</span>}
      </div>
      <div className="plan-price">
        <span className="plan-amount">{plan.priceLabel}</span>
        <span className="plan-period">{plan.periodLabel}</span>
      </div>
      <p className="plan-detail">{plan.detail}</p>
      <button
        type="button"
        className={`btn btn-block plan-btn ${founding ? 'btn-primary' : 'btn-secondary'}`}
        disabled={disabled || busy}
        onClick={() => onChoose(plan.id)}
      >
        {busy ? (
          <>
            <Loader2 size={15} className="spin" aria-hidden="true" />
            One moment…
          </>
        ) : (
          buttonLabel(plan, billing)
        )}
      </button>
    </article>
  );
}

export function PricingPlans({ billing, busyPlan, onChoose }: PricingPlansProps) {
  const canBuy = billing.accountStatus === 'trial';
  const { pricing } = billing;
  const showFounding = pricing.foundingOpen && pricing.founding.length > 0;

  return (
    <div className="pricing-plans">
      <StatusBanner billing={billing} />

      {showFounding && (
        <section className="pricing-section" aria-label="Founding Member pricing">
          <div className="pricing-section-head">
            <div>
              <span className="eyebrow">Founding Member pricing</span>
              <h3>The first 20 paying users.</h3>
              <p>Your price is locked for life. Founding pricing ends when all 20 spots are filled.</p>
            </div>
            <span className="spots-pill">
              {pricing.foundingSpotsLeft} / {pricing.foundingSpotsTotal} Founding Spots Left
            </span>
          </div>
          <div className="plan-grid plan-grid-2">
            {pricing.founding.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                billing={billing}
                busy={busyPlan === plan.id}
                disabled={!canBuy || (busyPlan !== null && busyPlan !== plan.id)}
                onChoose={onChoose}
              />
            ))}
          </div>
        </section>
      )}

      <section className="pricing-section" aria-label="Standard pricing">
        <div className="pricing-section-head">
          <div>
            <span className="eyebrow">{showFounding ? 'Standard pricing' : 'Pricing'}</span>
            <h3>{showFounding ? 'Regular plans, any time.' : 'Choose your plan.'}</h3>
            <p>
              {showFounding
                ? 'Full access to every feature. Cancel anytime.'
                : 'All 20 Founding spots are filled. These are the standard plans.'}
            </p>
          </div>
        </div>
        <div className="plan-grid plan-grid-3">
          {pricing.standard.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              billing={billing}
              busy={busyPlan === plan.id}
              disabled={!canBuy || (busyPlan !== null && busyPlan !== plan.id)}
              onChoose={onChoose}
            />
          ))}
        </div>
      </section>

      <p className="pricing-foot">
        Prices in pounds sterling (GBP). Every plan includes every feature.
        {billing.stripeConfigured
          ? ' Payments are handled securely by Stripe.'
          : ' Checkout opens here as soon as payments go live.'}
      </p>
    </div>
  );
}
