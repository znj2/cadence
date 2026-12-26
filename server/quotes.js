/*
 * Daily quotes.
 *
 * A large library of sharp, high-drive quotes. Each user gets one quote per day.
 * Seen quotes stay in quote_seen, so a user cycles through all quotes before the
 * cycle reshuffles. The AI action writes a brand-new quote on demand and keeps
 * it as the current quote for that day.
 */

import { randomUUID } from 'node:crypto';
import { db } from './db.js';
import { getAiConfig } from './nutrition.js';
import { todayKey } from './day.js';

export const QUOTES = [
  'Discipline is what you do when no one is watching and everyone is counting on you.',
  'You do not rise to your goals. You rise to your standard, and your standard is what you repeat.',
  'Comfort is a slow leak. Check the pressure every day.',
  'Someone with less talent is training while you debate whether today counts.',
  'The version of you that wins is built in the hours nobody applauds.',
  'Your competition does not take days off. Neither should your standard.',
  'You are not tired. You are under-trained for the pace you claim to want.',
  'Excuses are cheap to say and expensive to believe.',
  'Set the bar where your old best looks ordinary.',
  'One more rep, one more page, one more minute. That is where the gap opens.',
  'Do not wait for motivation. It follows motion.',
  'Talent gets you noticed. Work gets you feared.',
  'Your future self is watching. Give them something to work with.',
  'The work is not the price. The work is the point.',
  'If it feels easy, you are rehearsing. If it feels heavy, you are building.',
  'You cannot outsource your discipline.',
  'Show up at the level you want to live at, not the level you feel like today.',
  'Every shortcut you take gives your competition a head start.',
  'Be the person who finishes. Most people only start.',
  'Your limits are mostly negotiation. Stop accepting the first offer.',
  'A standard is a promise you keep after the excitement dies.',
  'Do not count the days you showed up. Make the days count against your old self.',
  'Rest when you are finished, not when you are uncomfortable.',
  'The fastest way to become strong is to stop negotiating with weakness.',
  'You are either sharpening or dulling. Choose the stone.',
  'Outwork the version of you that thought this was enough.',
  'There is no clock for ambition. Move before you feel ready.',
  'Average is a decision you make one small surrender at a time.',
  'Let your output speak so loudly that your excuses are never heard.',
  'The pain of discipline is small. The pain of regret compounds.',
  'Train like someone is coming for your spot. Someone is.',
  'You do not need more time. You need fewer leaks.',
  'Control the first hour and the day has less room to control you.',
  'Sharp people say no fast. Weak people say yes and resent it.',
  'The scoreboard does not care how you felt. Raise it anyway.',
  'Stop watering down your goals so you can feel safe reaching them.',
  'Depth beats speed when the work needs to last.',
  'You can be tired and still be consistent. Consistency is a decision, not a mood.',
  'The strongest version of you is not found. It is forged in the repeats.',
  'Be impossible to catch on the days no one checks.',
  'If the plan is clear, the excuse is empty.',
  'Do not ask for a lighter load. Ask for a stronger back.',
  'Win the hour. Then win the next one.',
  'The standard does not bend because you had a rough day. It waits for you to return.',
  'Weakness speaks first. Discipline answers with action.',
  'Your competition is studying your habits. Make them regret it.',
  'Nobody is coming to push you. Your alarms, your notes, and your word are the whole team.',
  'Progress hides in boring repetition. Stay long enough to find it.',
  'Settle for nothing. You are too expensive to waste on average.',
  'Look at your schedule. That is your real ambition.',
  'The gap between you and them is the work you keep skipping.',
  'Do it tired. Do it bored. Do it anyway.',
  'Strong people do not wait to feel strong. They act until they are.',
  'Lesser effort has a way of looking normal if you let it live.',
  'Your habits are either your engine or your anchor. Pick one.',
  'Silence the scoreboard in your head. Play the next play.',
  'A sharp mind needs a sharp routine. Cut the softness.',
  'Run the plan when it is inconvenient. That is what makes it yours.',
  'Stop looking for balance. Build leverage.',
  'You do not get to choose the difficulty. You get to choose the response.',
  'The best answer to your doubts is a finished body of work.',
  'Make focus your default, not your rare mood.',
  'Burn the excuses down to one truth: you either did the work or you did not.',
  'What you do twice becomes a pattern. Choose the second time carefully.',
  'Aim at mastery. Everything less will feel hollow.',
  'Be the hardest worker in your own life first.',
  'The work does not care about your mood. It only counts what you finish.',
];

const LIB_PREFIX = 'lib:';

const AI_SYSTEM_PROMPT = `You write ONE original, sharp, high-drive quote for Cadence, a student's discipline and study app.
Themes: discipline, relentless work ethic, outworking the competition, and becoming your strongest self.
Sound direct, hard, and fresh. No cheesy cliches, no rhyming slogans, no poster slogans about grinding or champions, no famous quotes, and no attribution.
Write 1 or 2 short sentences. Use 24 words or fewer.
Reply with strict JSON only, in this exact shape: {"quote":"..."}`;

const AI_TOPICS = [
  'doing the work when nobody is watching',
  'outworking your competition',
  'beating your old best',
  'discipline on a hard day',
  'finishing what you start',
  'protecting your focus',
  'raising your standard',
  'becoming your strongest self',
];

const NORMALIZED_LIBRARY = new Set(QUOTES.map(normalizeQuote));

function normalizeQuote(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function libraryKey(index) {
  return `${LIB_PREFIX}${index}`;
}

function seenLibraryKeys(userId) {
  const rows = db
    .prepare("SELECT quote_key FROM quote_seen WHERE user_id = ? AND quote_key LIKE 'lib:%'")
    .all(userId);
  return new Set(rows.map((row) => row.quote_key));
}

function saveCurrentQuote(userId, date, key, text, source) {
  db.prepare(
    `INSERT INTO daily_quotes (user_id, date, quote_key, quote_text, source, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       date = excluded.date,
       quote_key = excluded.quote_key,
       quote_text = excluded.quote_text,
       source = excluded.source,
       updated_at = excluded.updated_at`
  ).run(userId, date, key, text, source, new Date().toISOString());
}

function quoteFromRow(row) {
  return { text: row.quote_text, source: row.source, date: row.date };
}

function pickUnseenQuote(userId) {
  const today = todayKey();
  let seen = seenLibraryKeys(userId);
  let unseen = [];
  for (let index = 0; index < QUOTES.length; index += 1) {
    if (!seen.has(libraryKey(index))) unseen.push(index);
  }
  if (unseen.length === 0) {
    // Every quote has been seen. Reshuffle: clear the cycle and start again.
    db.prepare("DELETE FROM quote_seen WHERE user_id = ? AND quote_key LIKE 'lib:%'").run(userId);
    unseen = QUOTES.map((_, index) => index);
  }
  const pick = unseen[Math.floor(Math.random() * unseen.length)];
  const now = new Date().toISOString();
  db.prepare('INSERT OR IGNORE INTO quote_seen (user_id, quote_key, seen_at) VALUES (?, ?, ?)').run(
    userId,
    libraryKey(pick),
    now
  );
  const text = QUOTES[pick];
  saveCurrentQuote(userId, today, libraryKey(pick), text, 'library');
  return { text, source: 'library', date: today };
}

export function getDailyQuote(userId) {
  const row = db.prepare('SELECT * FROM daily_quotes WHERE user_id = ?').get(userId);
  if (row && row.date === todayKey()) return quoteFromRow(row);
  return pickUnseenQuote(userId);
}

export function nextQuote(userId) {
  return pickUnseenQuote(userId);
}

export function saveAiQuote(userId, text) {
  const today = todayKey();
  saveCurrentQuote(userId, today, `ai:${randomUUID()}`, text, 'ai');
  return { text, source: 'ai', date: today };
}

function cleanAiQuote(raw) {
  if (typeof raw !== 'string') return null;
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(text.slice(start, end + 1));
      if (typeof parsed.quote === 'string') text = parsed.quote;
    } catch {
      // Use the raw text below.
    }
  }
  text = text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .replace(/^[-–—]\s*/, '')
    .trim();
  if (text.length < 8 || text.length > 220) return null;
  if (normalizeQuote(text) === '') return null;
  return text;
}

async function requestAiQuote(config, topic) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(config.apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.9,
        max_tokens: 120,
        messages: [
          { role: 'system', content: AI_SYSTEM_PROMPT },
          { role: 'user', content: `Write one new quote about ${topic}.` },
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`AI model returned ${response.status}`);
    const payload = await response.json();
    const content = payload?.choices?.[0]?.message?.content;
    const text = cleanAiQuote(content);
    if (!text) throw new Error('AI model returned no usable quote.');
    return text;
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateAiQuote() {
  const config = getAiConfig();
  if (!config) return null;
  const topic = AI_TOPICS[Math.floor(Math.random() * AI_TOPICS.length)];
  let last = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const text = await requestAiQuote(config, topic);
    last = text;
    if (!NORMALIZED_LIBRARY.has(normalizeQuote(text))) return text;
  }
  return last;
}
