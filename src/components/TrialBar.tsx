import { ArrowRight, Clock } from 'lucide-react';
import type { User } from '../types';

interface TrialBarProps {
  user: User;
  onOpenPricing: () => void;
}

// A slim strip above the workspace for the 7 trial days. It stays out of the way
// and never shows for Founder Lifetime Free or active subscriber accounts.
export function TrialBar({ user, onOpenPricing }: TrialBarProps) {
  if (user.accountStatus !== 'trial' || !user.hasFullAccess) return null;
  const days = user.trialDaysLeft;
  const dayLabel = days === 1 ? '1 day left in your free trial' : `${days} days left in your free trial`;

  return (
    <div className="trial-bar" role="note" aria-label="Free trial status">
      <div className="trial-bar-inner">
        <div className="trial-bar-left">
          <span className="trial-bar-item">
            <Clock size={13} aria-hidden="true" />
            {dayLabel}
          </span>
          <span className="trial-bar-sep" aria-hidden="true" />
          <span className="trial-bar-item">
            {user.foundingSpotsLeft} / {user.foundingSpotsTotal} Founding Spots Left
          </span>
        </div>
        <button type="button" className="trial-bar-link" onClick={onOpenPricing}>
          View plans
          <ArrowRight size={13} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
