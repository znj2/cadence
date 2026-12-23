export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <span className="logo-mark" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 32 32" width={size} height={size} fill="none">
        <rect x="6.5" y="16.5" width="5" height="8" rx="1.4" fill="currentColor" />
        <rect x="13.5" y="9" width="5" height="15.5" rx="1.4" fill="currentColor" />
        <rect x="20.5" y="13" width="5" height="11.5" rx="1.4" fill="currentColor" />
        <circle cx="23" cy="7.5" r="2.6" fill="var(--accent)" />
      </svg>
    </span>
  );
}
