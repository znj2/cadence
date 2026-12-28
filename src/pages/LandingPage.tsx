import type { ReactNode } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, Star } from 'lucide-react';
import { LogoMark } from '../components/Logo';
import {
  CoachPreview,
  DailyScorePreview,
  FitnessPreview,
  FocusPreview,
  TimeblockPreview,
} from '../components/LandingPreviews';
import type { PublicConfig } from '../types';
import { FALLBACK_PRICING, WAITLIST_URL } from '../lib/landing';

interface LandingPageProps {
  config: PublicConfig | null;
  onSignIn: () => void;
  onSignUp: () => void;
}

interface CtaProps {
  waitlistMode: boolean;
  waitlistUrl: string;
  label: string;
  className: string;
  onSignUp: () => void;
}

// One call to action for both modes: links to Tally while Waitlist Mode is ON,
// or opens the e-mail and password sign-up (7-day free trial) when it is OFF.
function Cta({ waitlistMode, waitlistUrl, label, className, onSignUp }: CtaProps) {
  const content = (
    <>
      <span className="lp-cta-label">{label}</span>
      <ArrowRight size={16} aria-hidden="true" />
    </>
  );
  if (waitlistMode) {
    return (
      <a className={className} href={waitlistUrl} target="_blank" rel="noopener noreferrer">
        {content}
      </a>
    );
  }
  return (
    <button type="button" className={className} onClick={onSignUp}>
      {content}
    </button>
  );
}

function FeatureCard({
  index,
  title,
  copy,
  preview,
}: {
  index: string;
  title: string;
  copy: string;
  preview: ReactNode;
}) {
  return (
    <article className="lp-feature">
      {preview}
      <div className="lp-feature-copy">
        <span className="lp-feature-num">{index}</span>
        <h3>{title}</h3>
        <p>{copy}</p>
      </div>
    </article>
  );
}

export function LandingPage({ config, onSignIn, onSignUp }: LandingPageProps) {
  const waitlistMode = config ? config.waitlistMode : true;
  const waitlistUrl = config?.waitlistUrl || WAITLIST_URL;
  const pricing = config?.pricing ?? FALLBACK_PRICING;
  const foundingPlans = pricing.founding.length > 0 ? pricing.founding : FALLBACK_PRICING.founding;
  const standardPlans = pricing.standard.length > 0 ? pricing.standard : FALLBACK_PRICING.standard;
  const foundingOpen = pricing.foundingOpen;
  const loginLabel = waitlistMode ? 'Founder Login' : 'Sign In';
  const loginHint = waitlistMode ? 'Owner login for Cadence' : undefined;
  const heroCtaLabel = waitlistMode ? 'Join the 2027 Waitlist' : 'Start 7-Day Free Trial';
  const year = new Date().getFullYear();
  const cta = { waitlistMode, waitlistUrl, onSignUp };

  return (
    <div className="lp" id="top">
      <header className="lp-nav">
        <div className="lp-nav-inner">
          <a className="brand lp-brand" href="#top" aria-label="Cadence OS home">
            <LogoMark size={34} />
            <span className="brand-name">Cadence</span>
            <span className="brand-tag">OS</span>
          </a>
          <nav className="lp-nav-links" aria-label="Primary">
            <a href="#features">Features</a>
            <a href="#pricing">Pricing</a>
          </nav>
          <div className="lp-nav-actions">
            <button
              type="button"
              className="lp-nav-login"
              onClick={onSignIn}
              title={loginHint}
            >
              {loginLabel}
            </button>
            <Cta
              {...cta}
              label={waitlistMode ? 'Join Waitlist' : 'Start 7-Day Free Trial'}
              className="lp-btn lp-btn-cream lp-btn-sm"
            />
          </div>
        </div>
      </header>

      <main>
        <section className="lp-hero" aria-labelledby="lp-hero-title">
          <div className="lp-hero-rings" aria-hidden="true">
            <span className="lp-hero-ring lp-hero-ring-1" />
            <span className="lp-hero-ring lp-hero-ring-2" />
            <span className="lp-hero-dot" />
          </div>
          <div className="lp-wrap lp-hero-inner">
            <span className="lp-badge">
              <span className="lp-badge-dot" aria-hidden="true" />
              {waitlistMode
                ? 'Private Beta launching soon • 7-Day Free Trial for waitlist members'
                : '7-Day Free Trial • No card needed • Cancel anytime'}
            </span>
            <h1 className="lp-hero-title" id="lp-hero-title">
              Make space for a
              <br />
              <span>well-lived day.</span>
            </h1>
            <p className="lp-hero-sub">
              Habits, 15-minute timeblocking, deep focus, workout splits, nutrition, and screen-time control — one
              quiet place, built around your rhythm.
            </p>
            <div className="lp-hero-actions">
              <Cta {...cta} label={heroCtaLabel} className="lp-btn lp-btn-cream lp-btn-lg" />
              <a className="lp-btn lp-btn-ghost lp-btn-lg" href="#features">
                Explore the features
                <ArrowDown size={15} aria-hidden="true" />
              </a>
            </div>
            <p className="lp-hero-note">
              {waitlistMode
                ? 'Invites open in 2027 · The first 20 members lock founding pricing for life.'
                : 'Free for 7 days · Every feature included · Pick a plan on Day 8.'}
            </p>
            <ul className="lp-pillars" aria-label="What Cadence brings together">
              {['Daily Score', 'Timeblocking', 'Deep Focus', 'Workout Splits', 'Nutrition', 'Screen Time'].map(
                (item) => (
                  <li key={item}>{item}</li>
                )
              )}
            </ul>
          </div>
        </section>

        <section className="lp-section lp-features" id="features" aria-labelledby="lp-features-title">
          <div className="lp-wrap">
            <header className="lp-section-head">
              <span className="lp-eyebrow">The Cadence system</span>
              <h2 className="lp-h2" id="lp-features-title">
                Everything a well-lived day needs. <span>Nothing that shouts.</span>
              </h2>
              <p>
                Five quiet pillars that share one calendar, one score and one companion — so your habits, plans and
                health finally speak to each other.
              </p>
            </header>

            <div className="lp-bento">
              <FeatureCard
                index="01"
                title="Unified Daily Score & Screen-Time Control"
                copy="One honest score for habits, water, reading, sleep, screen time and training. Tick off daily habits, keep screen time in check, and watch a small companion grow with every good day."
                preview={<DailyScorePreview />}
              />
              <FeatureCard
                index="02"
                title="15-Minute Toggl-Style Timeblocking & Month Calendar"
                copy="Give every quarter hour a purpose with a colour-coded timeline. Plan deep work, study, training and rest, then step back to a month calendar of events and deadlines."
                preview={<TimeblockPreview />}
              />
              <FeatureCard
                index="03"
                title="Deep Focus Timer & Custom Ambient Soundscapes"
                copy="Start a countdown, stopwatch or manual session in one tap. Layer rain, café hum, forest and library soundscapes, then reflect on what helped and what pulled you away."
                preview={<FocusPreview />}
              />
              <FeatureCard
                index="04"
                title="Workout Split Adherence & Fast Meal Logging"
                copy="Set your weekly split, tick off exercises and watch your adherence build week by week. Log meals in seconds, save your favourites, and track calories and macros without the clutter."
                preview={<FitnessPreview />}
              />
              <article className="lp-feature lp-feature-wide">
                <div className="lp-feature-copy">
                  <span className="lp-feature-num">05</span>
                  <h3>AI Weekly Coach &amp; Future-Self Time Capsules</h3>
                  <p>
                    Every week, a gentle review reads your real numbers and names one win, one honest truth and one
                    thing to try. Seal a letter to your future self with today&apos;s snapshot, then open it months
                    later and see how far you have come.
                  </p>
                </div>
                <CoachPreview />
              </article>
            </div>
          </div>
        </section>

        <section className="lp-section lp-pricing" id="pricing" aria-labelledby="lp-pricing-title">
          <div className="lp-wrap">
            <header className="lp-section-head">
              <span className="lp-eyebrow">Pricing</span>
              <h2 className="lp-h2" id="lp-pricing-title">
                Founding pricing for the first 20. <span>Fair pricing after.</span>
              </h2>
              <p>
                Every plan includes every feature and starts with a 7-day free trial. Subscribe after Day 7 to keep
                your workspace and your streak.
              </p>
            </header>

            <article className={`lp-founding ${foundingOpen ? '' : 'is-closed'}`} aria-label="Founding 20 Member">
              <div className="lp-founding-copy">
                <span className="lp-founding-badge">
                  <Star size={11} fill="currentColor" aria-hidden="true" />
                  Founding 20 Member
                </span>
                <h3>{foundingOpen ? 'Lock in the founding price for life.' : 'All 20 founding spots are taken.'}</h3>
                <p>
                  {foundingOpen
                    ? 'Reserved for the first 20 waitlist members who subscribe after their 7-day trial.'
                    : 'Thank you to our first 20 members. Standard plans are open to everyone below.'}
                </p>
                <span className="lp-founding-spots">
                  <span className="lp-spots-dot" aria-hidden="true" />
                  {foundingOpen
                    ? `${pricing.foundingSpotsLeft} / ${pricing.foundingSpotsTotal} Founding Spots Left`
                    : 'All 20 Founding Spots Claimed'}
                </span>
              </div>

              {foundingOpen && (
                <div className="lp-founding-prices">
                  {foundingPlans.map((plan, index) => (
                    <div className="lp-founding-price-group" key={plan.id}>
                      {index > 0 && (
                        <span className="lp-or" aria-hidden="true">
                          or
                        </span>
                      )}
                      <div className="lp-founding-price">
                        <span className="lp-fp-label">{plan.name.replace(/^Founding\s+/i, '')}</span>
                        <div className="lp-fp-amount">
                          <strong>{plan.priceLabel}</strong>
                          <span>{plan.periodLabel}</span>
                        </div>
                        <p>{plan.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {foundingOpen && (
                <div className="lp-founding-cta">
                  <Cta {...cta} label={heroCtaLabel} className="lp-btn lp-btn-cream" />
                  <span>{waitlistMode ? 'One short form. No payment details.' : '7 days free. No card needed.'}</span>
                </div>
              )}
            </article>

            <section className="lp-standard" aria-label="Standard plans">
              {standardPlans.map((plan) => (
                <article className="lp-plan" key={plan.id}>
                  <span className="lp-plan-name">{plan.name}</span>
                  <div className="lp-plan-price">
                    <strong>{plan.priceLabel}</strong>
                    <span>{plan.periodLabel}</span>
                  </div>
                  <p className="lp-plan-detail">{plan.detail}</p>
                  {waitlistMode ? (
                    <a className="lp-plan-link" href={waitlistUrl} target="_blank" rel="noopener noreferrer">
                      Join the waitlist
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </a>
                  ) : (
                    <button type="button" className="lp-plan-link" onClick={onSignUp}>
                      Start free trial
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </button>
                  )}
                </article>
              ))}
            </section>

            <p className="lp-pricing-foot">
              Prices in pounds sterling (GBP). Every plan includes every feature. Payments are handled securely by
              Stripe when subscriptions open. Founding pricing ends when all 20 spots are filled.
            </p>
          </div>
        </section>

        <section className="lp-section lp-cta-section" aria-labelledby="lp-cta-title">
          <div className="lp-wrap">
            <div className="lp-cta">
              <span className="lp-eyebrow">{waitlistMode ? 'Private beta · 2027' : '7-day free trial'}</span>
              <h2 className="lp-h2" id="lp-cta-title">
                {waitlistMode ? 'Be first in line for a calmer day.' : 'Make space for a well-lived day.'}
              </h2>
              <p>
                {waitlistMode
                  ? 'Join the 2027 waitlist and we will save your place. The first 20 members who subscribe after their trial lock founding pricing for life.'
                  : 'Start your 7-day free trial today. Every feature is open from day one, no card is needed, and your workspace is yours to keep.'}
              </p>
              <div className="lp-cta-actions">
                <Cta {...cta} label={heroCtaLabel} className="lp-btn lp-btn-cream lp-btn-lg" />
              </div>
              <span className="lp-cta-note">
                {waitlistMode
                  ? 'One short form on Tally. No payment details needed.'
                  : 'Free for 7 days · Every feature included · Cancel anytime'}
              </span>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-inner">
          <a className="brand lp-brand" href="#top" aria-label="Cadence OS home">
            <LogoMark size={28} />
            <span className="brand-name">Cadence</span>
            <span className="brand-tag">OS</span>
          </a>
          <nav className="lp-footer-links" aria-label="Footer">
            <a href="#features">Features</a>
            <a href="#pricing">Pricing</a>
            <button type="button" onClick={onSignIn} title={loginHint}>
              {loginLabel}
            </button>
            {waitlistMode ? (
              <a href={waitlistUrl} target="_blank" rel="noopener noreferrer">
                Join Waitlist
              </a>
            ) : (
              <button type="button" onClick={onSignUp}>
                Start Free Trial
              </button>
            )}
          </nav>
          <p className="lp-footer-note">
            © {year} Cadence OS · A quieter operating system for a well-lived day.
          </p>
        </div>
      </footer>
    </div>
  );
}
