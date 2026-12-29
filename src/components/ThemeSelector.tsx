import type { Theme } from '../types';

export interface ThemeOption {
  key: Theme;
  label: string;
  hint: string;
  /** Background, card and accent colours used only for the tiny preview swatch. */
  bg: string;
  card: string;
  accent: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    key: 'obsidian',
    label: 'Obsidian Sage',
    hint: 'Warm charcoal, stone cards, cream text, muted sage',
    bg: '#0f0f0d',
    card: '#2a2a25',
    accent: '#5c735b',
  },
  {
    key: 'paper',
    label: 'Warm Paper',
    hint: 'Warm alabaster, sand cards, charcoal ink, forest sage',
    bg: '#f7f6f2',
    card: '#ffffff',
    accent: '#4a6349',
  },
  {
    key: 'slate',
    label: 'Slate Mist',
    hint: 'Cool slate, mineral cards, off-white text, mineral green',
    bg: '#111315',
    card: '#2c3339',
    accent: '#52796f',
  },
];

interface ThemeSelectorProps {
  theme: Theme;
  onChange: (theme: Theme) => void;
  className?: string;
}

/** Three-option theme preset selector. Used in the top bar, login and paywall headers. */
export function ThemeSelector({ theme, onChange, className = '' }: ThemeSelectorProps) {
  return (
    <div className={`theme-select ${className}`.trim()} role="radiogroup" aria-label="Theme">
      {THEME_OPTIONS.map((option) => {
        const active = option.key === theme;
        return (
          <button
            key={option.key}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`${option.label} theme`}
            title={`${option.label} — ${option.hint}`}
            className={`theme-option ${active ? 'is-active' : ''}`}
            onClick={() => onChange(option.key)}
          >
            <span className="theme-swatch" style={{ background: option.bg }} aria-hidden="true">
              <span className="theme-swatch-card" style={{ background: option.card }} />
              <span className="theme-swatch-dot" style={{ background: option.accent }} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
