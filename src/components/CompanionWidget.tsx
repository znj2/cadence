import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Beef,
  Candy,
  Check,
  Circle,
  CircleDot,
  Cloud,
  Coins,
  Crown,
  Croissant,
  Fish,
  Flame,
  Gem,
  IceCreamBowl,
  Sandwich,
  Scissors,
  Shirt,
  Soup,
  Sparkles,
  Star,
  Triangle,
  Utensils,
  Waves,
  Wind,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import { formatNum } from '../lib/date';
import { AnimatedNumber } from './AnimatedNumber';
import type { CompanionCategory, CompanionItem, CompanionType, DayBundle, DayResponse } from '../types';
import { CompanionArt } from './CompanionArt';
import { useToast } from './Toast';

interface CompanionWidgetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  day: DayBundle;
  selectedDate: string;
  onDayUpdate: (day: DayBundle) => void;
  rewardPulse: number;
}

const ITEM_ICONS: Record<string, LucideIcon> = {
  rice: Utensils,
  fish: Fish,
  ramen: Soup,
  bandana: Triangle,
  hoodie: Shirt,
  scarf: Waves,
  fluffy: Cloud,
  topknot: CircleDot,
  mohawk: Zap,
  candy: Candy,
  croissant: Croissant,
  sushi: Fish,
  icecream: IceCreamBowl,
  bento: Sandwich,
  hotpot: Soup,
  golden: Sparkles,
  crown: Crown,
  steak: Beef,
  dragon: Flame,
  denim: Shirt,
  tracksuit: Shirt,
  sweater: Shirt,
  trench: Shirt,
  cape: Crown,
  starlight: Sparkles,
  armor: Gem,
  bob: Scissors,
  spiky: Zap,
  ponytail: Wind,
  braids: Scissors,
  royalcrown: Crown,
  halo: Star,
  horn: Flame,
};

const TIER_LABELS: Record<CompanionItem['tier'], string> = {
  basic: 'Basic',
  premium: 'Premium',
  legendary: 'Legendary',
};

const TABS: { key: CompanionCategory; label: string }[] = [
  { key: 'meal', label: 'Meals' },
  { key: 'outfit', label: 'Outfits' },
  { key: 'haircut', label: 'Haircuts' },
];

const PET_NAMES: Record<CompanionType, string> = { shiba: 'Mochi', chick: 'Pip' };

export function CompanionWidget({
  open,
  onOpenChange,
  day,
  selectedDate,
  onDayUpdate,
  rewardPulse,
}: CompanionWidgetProps) {
  const { notify } = useToast();
  const companion = day.companion;
  const [tab, setTab] = useState<CompanionCategory>('meal');
  const [busy, setBusy] = useState<string | null>(null);
  const [burst, setBurst] = useState(false);
  const [eating, setEating] = useState<{ id: string; name: string } | null>(null);
  const [snackNote, setSnackNote] = useState<string | null>(null);
  const [levelBurst, setLevelBurst] = useState(false);
  const eatTimer = useRef<number | null>(null);
  const previousLevelRef = useRef(companion.level);

  const components = day.progress.components;
  const habitsMet = day.habits.length > 0 && day.habits.every((habit) => habit.done);
  const waterMet = Boolean(components.find((item) => item.key === 'water')?.met);
  const readingMet = Boolean(components.find((item) => item.key === 'reading')?.met);
  const readyCount = Number(habitsMet) + Number(waterMet) + Number(readingMet);
  const bonusClaimed = companion.rewardedDates.includes(selectedDate);
  const bonusReady = habitsMet && waterMet && readingMet;

  const petName = PET_NAMES[companion.type];
  const activeItems = useMemo(
    () => companion.catalog.filter((item) => item.category === tab),
    [companion.catalog, tab]
  );

  useEffect(() => {
    if (rewardPulse === 0) return;
    setBurst(true);
    const timer = window.setTimeout(() => setBurst(false), 2800);
    return () => window.clearTimeout(timer);
  }, [rewardPulse]);

  useEffect(
    () => () => {
      if (eatTimer.current !== null) window.clearTimeout(eatTimer.current);
    },
    []
  );

  // A level up makes the mini companion hop once so the change reads clearly on camera.
  useEffect(() => {
    if (companion.level > previousLevelRef.current) {
      setLevelBurst(true);
      const timer = window.setTimeout(() => setLevelBurst(false), 1100);
      previousLevelRef.current = companion.level;
      return () => window.clearTimeout(timer);
    }
    previousLevelRef.current = companion.level;
    return undefined;
  }, [companion.level]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  async function mutate(path: string, body: Record<string, unknown>, busyKey: string, onDone?: (day: DayBundle) => void) {
    if (busy) return;
    setBusy(busyKey);
    try {
      const response = await api<DayResponse>(path, { method: 'POST', body: { date: selectedDate, ...body } });
      onDayUpdate(response.day);
      onDone?.(response.day);
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusy(null);
    }
  }

  function switchType(type: CompanionType) {
    if (type === companion.type) return;
    void mutate('/api/companion/switch', { type }, `switch:${type}`);
  }

  function startEating(item: CompanionItem) {
    if (eatTimer.current !== null) window.clearTimeout(eatTimer.current);
    setEating({ id: item.id, name: item.name });
    setSnackNote(null);
    eatTimer.current = window.setTimeout(() => setEating(null), 3600);
  }

  async function handleBuy(item: CompanionItem) {
    if (companion.coins < item.cost) {
      notify('Not enough coins yet. Complete the daily three to earn more.', 'default');
      return;
    }
    await mutate('/api/companion/buy', { itemId: item.id }, `buy:${item.id}`, () => {
      notify(`${item.name} unlocked.`, 'success');
      if (item.category === 'meal') startEating(item);
    });
  }

  async function handleEquip(item: CompanionItem) {
    const slot = item.category;
    if (slot === 'meal') return;
    const equipped = companion[slot] === item.id;
    await mutate('/api/companion/equip', { slot, itemId: equipped ? null : item.id }, `equip:${item.id}`, () => {
      setSnackNote(equipped ? `${item.name} taken off.` : `${item.name} looks sharp.`);
      window.setTimeout(() => setSnackNote(null), 2400);
    });
  }

  async function handleFeed(item: CompanionItem) {
    await mutate('/api/companion/feed', { itemId: item.id }, `feed:${item.id}`, () => startEating(item));
  }

  const mood: 'idle' | 'happy' = eating || burst ? 'happy' : 'idle';
  const mealActive = companion.catalog.find((item) => item.category === 'meal' && item.id === companion.lastMeal);

  let speech: string;
  if (eating) {
    speech = `Yum! ${eating.name} hits the spot.`;
  } else if (burst) {
    speech = `A perfect day! +${companion.reward.xp} XP and +${companion.reward.coins} coins.`;
  } else if (bonusReady && !bonusClaimed) {
    speech = "We did it! Today's bonus is on its way.";
  } else if (bonusClaimed) {
    speech = "Today's bonus is in. Tomorrow we go again.";
  } else if (readyCount === 0) {
    speech = 'A fresh day. Pick one small thing to start.';
  } else {
    speech = "Nice start. Let's finish the daily three.";
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          className={`companion-launcher ${bonusReady && !bonusClaimed ? 'is-ready' : ''} ${levelBurst ? 'is-level-up' : ''}`}
          onClick={() => onOpenChange(true)}
          aria-label={`Open companion ${petName}`}
          aria-expanded={false}
          title={`Open ${petName} · Level ${companion.level}`}
        >
          <span className="companion-launcher-art">
            <CompanionArt
              type={companion.type}
              outfit={companion.outfit}
              haircut={companion.haircut}
              mood={bonusClaimed ? 'happy' : 'idle'}
            />
          </span>
          <span className="companion-launcher-text">
            <span className="companion-launcher-name">{petName}</span>
            <span className="companion-launcher-level">
              <AnimatedNumber value={companion.level} format={(value) => `Lv ${Math.round(value)}`} />
            </span>
          </span>
          {bonusReady && !bonusClaimed && <span className="companion-ready-dot" aria-hidden="true" />}
        </button>
      )}

      {open && (
        <aside className="companion-panel" role="dialog" aria-label={`${petName} the companion`}>
          <div className="companion-head">
            <div>
              <span className="eyebrow">Companion</span>
              <h2 className="companion-name">
                {petName}
                <span className="companion-level-chip">Lv {companion.level}</span>
              </h2>
            </div>
            <button type="button" className="icon-btn" onClick={() => onOpenChange(false)} aria-label="Close companion">
              <X size={18} />
            </button>
          </div>

          <div className={`companion-stage companion-stage-${companion.type} ${burst ? 'is-celebrating' : ''}`}>
            <div className="companion-stage-bar">
              <div className="species-switch" role="group" aria-label="Choose companion">
                <button
                  type="button"
                  className={companion.type === 'shiba' ? 'is-active' : ''}
                  onClick={() => switchType('shiba')}
                  aria-pressed={companion.type === 'shiba'}
                  disabled={busy !== null}
                >
                  Shiba
                </button>
                <button
                  type="button"
                  className={companion.type === 'chick' ? 'is-active' : ''}
                  onClick={() => switchType('chick')}
                  aria-pressed={companion.type === 'chick'}
                  disabled={busy !== null}
                >
                  Chick
                </button>
              </div>
              <span className="coins-pill" title="Coins">
                <Coins size={14} aria-hidden="true" />
                {companion.coins}
                <span className="coins-word">coins</span>
              </span>
            </div>

            <p className="companion-speech" aria-live="polite">
              {speech}
            </p>

            <div className="companion-stage-art">
              <CompanionArt type={companion.type} outfit={companion.outfit} haircut={companion.haircut} mood={mood} />
              {burst && (
                <span className="companion-gain" aria-hidden="true">
                  +{companion.reward.xp} XP · +{companion.reward.coins} coins
                </span>
              )}
              {mealActive && !eating && (
                <span className="companion-snack" title={`Last meal: ${mealActive.name}`}>
                  <Utensils size={12} aria-hidden="true" />
                  {mealActive.name}
                </span>
              )}
            </div>
            {snackNote && <span className="companion-note">{snackNote}</span>}
          </div>

          <div className="companion-progress">
            <div className="companion-progress-row">
              <span className="companion-progress-label">Level {companion.level}</span>
              <span className="companion-progress-value">
                {companion.xp} XP <span>· {companion.xpToNext} to level {companion.level + 1}</span>
              </span>
            </div>
            <div className="meter" aria-hidden="true">
              <div className="meter-fill" style={{ width: `${Math.max(2, companion.levelProgress * 100)}%` }} />
            </div>
          </div>

          <section className={`bonus-card ${bonusClaimed ? 'is-claimed' : ''}`} aria-label="Daily companion bonus">
            <div className="bonus-head">
              <div>
                <span className="bonus-title">Daily bonus</span>
                <span className="bonus-sub">
                  +{companion.reward.xp} XP · +{companion.reward.coins} coins
                </span>
              </div>
              {bonusClaimed ? (
                <span className="bonus-status is-claimed">
                  <Check size={13} strokeWidth={2.6} aria-hidden="true" /> Claimed
                </span>
              ) : (
                <span className="bonus-status">{readyCount}/3</span>
              )}
            </div>
            <div className="bonus-checks">
              <span className={`bonus-check ${habitsMet ? 'is-done' : ''}`}>
                {habitsMet ? <Check size={12} strokeWidth={2.6} aria-hidden="true" /> : <Circle size={11} aria-hidden="true" />}
                All habits
              </span>
              <span className={`bonus-check ${waterMet ? 'is-done' : ''}`}>
                {waterMet ? <Check size={12} strokeWidth={2.6} aria-hidden="true" /> : <Circle size={11} aria-hidden="true" />}
                Water goal
              </span>
              <span className={`bonus-check ${readingMet ? 'is-done' : ''}`}>
                {readingMet ? <Check size={12} strokeWidth={2.6} aria-hidden="true" /> : <Circle size={11} aria-hidden="true" />}
                Reading goal
              </span>
            </div>
            <p className="bonus-hint">
              {bonusClaimed
                ? 'Bonus claimed for this day. It resets on the next one.'
                : 'Tick every habit, reach your water goal and your reading goal.'}
            </p>
          </section>

          <div className="companion-shop">
            <div className="companion-tabs" role="tablist" aria-label="Companion shop">
              {TABS.map((entry) => {
                const count = companion.catalog.filter((item) => item.category === entry.key).length;
                const owned = companion.catalog.filter(
                  (item) => item.category === entry.key && companion.unlocked.includes(item.id)
                ).length;
                return (
                  <button
                    key={entry.key}
                    type="button"
                    role="tab"
                    aria-selected={tab === entry.key}
                    className={`companion-tab ${tab === entry.key ? 'is-active' : ''}`}
                    onClick={() => setTab(entry.key)}
                  >
                    <span>{entry.label}</span>
                    <span className="companion-tab-count">
                      {owned}/{count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="shop-list" role="tabpanel">
              {activeItems.map((item) => {
                const owned = companion.unlocked.includes(item.id);
                const equipped =
                  (item.category === 'outfit' && companion.outfit === item.id) ||
                  (item.category === 'haircut' && companion.haircut === item.id);
                const Icon = ITEM_ICONS[item.icon] ?? Utensils;
                const affordable = companion.coins >= item.cost;
                const rowBusy = busy === `buy:${item.id}` || busy === `equip:${item.id}` || busy === `feed:${item.id}`;
                return (
                  <div key={item.id} className={`shop-item ${owned ? 'is-owned' : ''} ${equipped ? 'is-equipped' : ''}`}>
                    <span className="shop-item-glyph" aria-hidden="true">
                      <Icon size={19} />
                    </span>
                    <div className="shop-item-copy">
                      <span className="shop-item-name-row">
                        <span className="shop-item-name">{item.name}</span>
                        {item.tier !== 'basic' && (
                          <span className={`shop-tier is-${item.tier}`}>{TIER_LABELS[item.tier]}</span>
                        )}
                      </span>
                      <span className="shop-item-desc">{item.description}</span>
                    </div>
                    {owned ? (
                      item.category === 'meal' ? (
                        <button
                          type="button"
                          className="btn btn-soft btn-sm shop-action"
                          onClick={() => handleFeed(item)}
                          disabled={rowBusy}
                        >
                          {rowBusy ? '…' : 'Feed'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={`btn btn-sm shop-action ${equipped ? 'btn-soft is-worn' : 'btn-primary'}`}
                          onClick={() => handleEquip(item)}
                          disabled={rowBusy}
                          title={equipped ? `Take off ${item.name}` : `Wear ${item.name}`}
                        >
                          {rowBusy ? '…' : equipped ? 'Wearing' : 'Wear'}
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm shop-action shop-cost"
                        onClick={() => handleBuy(item)}
                        disabled={!affordable || rowBusy}
                        title={affordable ? `Unlock ${item.name}` : `Need ${item.cost - companion.coins} more coins`}
                        aria-label={`Unlock ${item.name} for ${item.cost} coins`}
                      >
                        <Coins size={12} aria-hidden="true" />
                        {rowBusy ? '…' : item.cost}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="shop-footnote">
              {bonusClaimed
                ? `${formatNum(companion.coins, 0)} coins ready to spend.`
                : 'Complete a perfect daily three to earn 30 coins.'}
            </p>
          </div>
        </aside>
      )}
    </>
  );
}
