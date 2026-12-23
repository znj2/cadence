import { db } from './db.js';
import { COMPANION_ITEMS, REWARD } from './catalog.js';

function xpForLevel(level) {
  return 50 * (level - 1) * level;
}

export function levelForXp(xp) {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level += 1;
  const floor = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return {
    level,
    levelFloor: floor,
    nextLevelXp: next,
    xpToNext: next - xp,
    levelProgress: next > floor ? Math.min(1, (xp - floor) / (next - floor)) : 0,
  };
}

export function getCompanion(userId) {
  db.prepare('INSERT OR IGNORE INTO companion (user_id, updated_at) VALUES (?, ?)').run(userId, new Date().toISOString());
  const row = db
    .prepare(
      `SELECT c.xp, c.coins, c.outfit, c.haircut, c.last_meal, s.companion_type
       FROM companion c JOIN settings s ON s.user_id = c.user_id
       WHERE c.user_id = ?`
    )
    .get(userId);
  const unlocked = db
    .prepare('SELECT item_id FROM companion_unlocks WHERE user_id = ? ORDER BY unlocked_at ASC')
    .all(userId)
    .map((item) => item.item_id);
  const rewardedDates = db
    .prepare('SELECT date FROM companion_rewards WHERE user_id = ? ORDER BY date DESC')
    .all(userId)
    .map((item) => item.date);
  const level = levelForXp(row.xp);

  return {
    xp: row.xp,
    coins: row.coins,
    type: row.companion_type === 'chick' ? 'chick' : 'shiba',
    outfit: row.outfit || null,
    haircut: row.haircut || null,
    lastMeal: row.last_meal || null,
    unlocked,
    rewardedDates,
    ...level,
    catalog: COMPANION_ITEMS,
    reward: REWARD,
  };
}
