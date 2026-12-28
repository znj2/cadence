import { Modal } from './Modal';
import { PricingPanel } from './PricingPanel';
import { useBilling, useCheckout } from '../hooks/useBilling';

interface PricingScreenProps {
  open: boolean;
  onClose: () => void;
}

export function PricingScreen({ open, onClose }: PricingScreenProps) {
  const { billing, loading, error, reload } = useBilling(open);
  const { busyPlan, choosePlan } = useCheckout({ onRefresh: reload });

  return (
    <Modal
      open={open}
      size="lg"
      title="Plans & pricing"
      description="Unlock every part of Cadence. Your workspace and your data stay yours."
      onClose={onClose}
    >
      <PricingPanel
        billing={billing}
        loading={loading}
        error={error}
        onRetry={() => void reload()}
        busyPlan={busyPlan}
        onChoose={choosePlan}
      />
    </Modal>
  );
}
