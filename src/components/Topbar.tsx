import { Menu } from 'lucide-react';
import { PAGE_META } from '../nav';
import type { PageKey, Theme } from '../types';
import { DateSelector } from './DateSelector';
import { ThemeToggle } from './ThemeToggle';

interface TopbarProps {
  page: PageKey;
  date: string;
  theme: Theme;
  onDateChange: (date: string) => void;
  onToggleTheme: () => void;
  onOpenMenu: () => void;
}

export function Topbar({ page, date, theme, onDateChange, onToggleTheme, onOpenMenu }: TopbarProps) {
  const meta = PAGE_META[page];
  return (
    <header className="topbar">
      <div className="topbar-left">
        <button type="button" className="icon-btn topbar-menu" onClick={onOpenMenu} aria-label="Open navigation">
          <Menu size={19} />
        </button>
        <div className="topbar-heading">
          <span className="topbar-eyebrow">{meta.eyebrow}</span>
          <span className="topbar-title">{meta.title}</span>
        </div>
      </div>
      <div className="topbar-actions">
        <DateSelector date={date} onChange={onDateChange} />
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </div>
    </header>
  );
}
