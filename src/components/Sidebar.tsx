import { KeyRound, LogOut, Settings, Sparkles, X } from 'lucide-react';
import { NAV_ITEMS } from '../nav';
import type { PageKey, User } from '../types';
import { LogoMark } from './Logo';

interface SidebarProps {
  page: PageKey;
  user: User;
  open: boolean;
  onNavigate: (page: PageKey) => void;
  onClose: () => void;
  onLogout: () => void;
  onChangePassword: () => void;
  onOpenPricing: () => void;
  /** Passed only for the demo account; regular accounts never render this entry. */
  onOpenSettings?: () => void;
}

export function Sidebar({
  page,
  user,
  open,
  onNavigate,
  onClose,
  onLogout,
  onChangePassword,
  onOpenPricing,
  onOpenSettings,
}: SidebarProps) {
  return (
    <>
      <div className={`drawer-scrim ${open ? 'is-open' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside className={`sidebar ${open ? 'is-open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-head">
          <div className="brand">
            <LogoMark size={34} />
            <span className="brand-name">Cindell</span>
            <span className="brand-tag">OS</span>
          </div>
          <button type="button" className="icon-btn sidebar-close" onClick={onClose} aria-label="Close navigation">
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Pages">
          <p className="nav-label">Workspace</p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.key;
            return (
              <button
                key={item.key}
                type="button"
                className={`nav-item ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  onNavigate(item.key);
                  onClose();
                }}
              >
                <span className="nav-icon" aria-hidden="true">
                  <Icon size={17} strokeWidth={active ? 2.2 : 1.8} />
                </span>
                <span className="nav-copy">
                  <span className="nav-title">{item.label}</span>
                </span>
                {active && <span className="nav-active-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-spacer" />

        <div className="sidebar-foot">
          <div className="account-row">
            <span className="avatar" aria-hidden="true">
              {user.username.slice(0, 1).toUpperCase()}
            </span>
            <div className="account-copy">
              <span className="account-name">{user.username}</span>
              <span className="account-meta">Private workspace</span>
            </div>
          </div>
          <div className="account-actions">
            {onOpenSettings && (
              <button
                type="button"
                className="btn btn-quiet btn-block"
                onClick={() => {
                  onOpenSettings();
                  onClose();
                }}
              >
                <Settings size={15} aria-hidden="true" />
                Settings
              </button>
            )}
            <button
              type="button"
              className="btn btn-quiet btn-block"
              onClick={() => {
                onOpenPricing();
                onClose();
              }}
            >
              <Sparkles size={15} aria-hidden="true" />
              Plans &amp; pricing
            </button>
            <button
              type="button"
              className="btn btn-quiet btn-block"
              onClick={() => {
                onChangePassword();
                onClose();
              }}
            >
              <KeyRound size={15} aria-hidden="true" />
              Change password
            </button>
            <button type="button" className="btn btn-quiet btn-block" onClick={onLogout}>
              <LogOut size={15} aria-hidden="true" />
              Log out
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
