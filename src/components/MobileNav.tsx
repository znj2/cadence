import { NAV_ITEMS } from '../nav';
import type { PageKey } from '../types';

interface MobileNavProps {
  page: PageKey;
  onNavigate: (page: PageKey) => void;
}

export function MobileNav({ page, onNavigate }: MobileNavProps) {
  return (
    <nav className="mobile-nav" aria-label="Primary">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = page === item.key;
        return (
          <button
            key={item.key}
            type="button"
            className={`mobile-nav-item ${active ? 'is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={() => onNavigate(item.key)}
          >
            <span className="mobile-nav-icon">
              <Icon size={19} strokeWidth={active ? 2.3 : 1.8} />
            </span>
            <span className="mobile-nav-label">{item.shortLabel}</span>
          </button>
        );
      })}
    </nav>
  );
}
