import { MousePointerClick, Play, ShieldCheck } from 'lucide-react';
import { Modal } from './Modal';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onEnterManual: () => void;
  onPlayShowcase: () => void;
}

/**
 * Settings for the demo account only. The caller renders this modal only when the
 * signed-in user is maya@example.com, so regular accounts never see it.
 */
export function SettingsModal({ open, onClose, onEnterManual, onPlayShowcase }: SettingsModalProps) {
  return (
    <Modal
      open={open}
      title="Settings"
      description="Recording tools for the demo account."
      onClose={onClose}
      size="md"
    >
      <div className="settings-demo">
        <div className="settings-demo-head">
          <span className="settings-demo-icon" aria-hidden="true">
            <ShieldCheck size={17} />
          </span>
          <div>
            <h3 className="settings-demo-title">Demo Mode</h3>
            <p className="settings-demo-copy">
              Private to maya@example.com. Demo Mode runs in a temporary in-memory workspace. It never writes to or
              changes your saved records.
            </p>
          </div>
        </div>

        <div className="settings-demo-actions">
          <div className="settings-demo-option">
            <div className="settings-demo-option-copy">
              <span className="settings-demo-option-title">Manual sandbox</span>
              <span className="settings-demo-option-text">
                Start at 58% with a mid-day workspace. Tick habits, log water and try every page while your real data
                stays untouched.
              </span>
            </div>
            <button type="button" className="btn btn-secondary" onClick={onEnterManual}>
              <MousePointerClick size={15} aria-hidden="true" />
              Enter Manual Demo Mode
            </button>
          </div>

          <div className="settings-demo-option">
            <div className="settings-demo-option-copy">
              <span className="settings-demo-option-title">Auto-Showcase</span>
              <span className="settings-demo-option-text">
                A 20-second single-screen Reel: the ring sweeps from 42% to 100% while habits tick, focus, hydration
                and study climb, and the weekly heatmap lights up. Tap or press Esc to stop.
              </span>
            </div>
            <button type="button" className="btn btn-primary" onClick={onPlayShowcase}>
              <Play size={15} aria-hidden="true" />
              Play Auto-Showcase (20s Reel)
            </button>
          </div>
        </div>

        <p className="settings-demo-foot">Both modes exit on tap or Esc and restore your real workspace.</p>
      </div>
    </Modal>
  );
}
