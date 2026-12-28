// Pre-launch access control for the public landing page.
// Waitlist Mode is ON unless WAITLIST_MODE is set to false, 0, off, no or live.
// While it is ON, the landing page sends visitors to the Tally waitlist, public
// sign-ups are closed and only founder emails can sign in.

export const WAITLIST_URL = 'https://tally.so/r/jex1vE';
export const WAITLIST_MESSAGE = 'Cadence opens to everyone soon. Join the 2027 waitlist for early access.';

export function waitlistModeEnabled() {
  const raw = typeof process.env.WAITLIST_MODE === 'string' ? process.env.WAITLIST_MODE.trim().toLowerCase() : '';
  return !['false', '0', 'off', 'no', 'live'].includes(raw);
}

export function sendWaitlistBlocked(res) {
  return res.status(403).json({ error: WAITLIST_MESSAGE, code: 'WAITLIST_MODE', waitlist: true });
}
