import { ShieldCheck, X } from 'lucide-react';

/** Slim bar shown only during Manual Demo Mode. It is hidden during Auto-Showcase. */
export function DemoToolbar({ onExit }: { onExit: () => void }) {
  return (
    <div className="demo-toolbar" role="status" aria-label="Demo Mode active">
      <span className="demo-toolbar-icon" aria-hidden="true">
        <ShieldCheck size={15} />
      </span>
      <span className="demo-toolbar-copy">
        <strong>Demo Mode</strong>
        <span>In-memory sandbox. Real data is untouched.</span>
      </span>
      <button type="button" className="btn btn-secondary btn-sm demo-toolbar-exit" onClick={onExit}>
        <X size={14} aria-hidden="true" />
        Exit Demo
      </button>
    </div>
  );
}
