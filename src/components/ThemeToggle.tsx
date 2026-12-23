import { Moon, Sun } from 'lucide-react';
import type { Theme } from '../types';

interface ThemeToggleProps {
  theme: Theme;
  onToggle: () => void;
}

export function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
  const nextLabel = theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode';
  return (
    <button type="button" className="icon-btn theme-toggle" onClick={onToggle} aria-label={nextLabel} title={nextLabel}>
      {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
    </button>
  );
}
