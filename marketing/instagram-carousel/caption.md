# Cadence — Instagram carousel (2027 waitlist)

9 slides, 1080 × 1350 px (4:5). Post them in order, 01 → 09.

- `slides/slide-01.png` … `slides/slide-09.png` — ready to upload (1080 × 1350)
- `contact-sheet.png` — all 9 slides at a glance
- `src/build.mjs` + `assets/` — the HTML source and input images that render the PNGs (see "Re-exporting" below)

The PNGs in `slides/` are the files to post. The Freebuff design artifact **Cadence — Instagram Carousel** (9 boards, 1080 × 1350) holds the same 9 slides as an editable, previewable master; `build.mjs` is the renderer that produced the committed PNGs.

Screens show the Cadence demo workspace ("Maya") with sample data. The top-right of each screenshot card (slides 3–7) says "Demo workspace" so viewers know it is a preview.

---

## Caption (copy and paste)

8 goals. 1 score. Zero guesswork.

One honest number for your whole day: habits, focus, training, food, water, sleep, screen time and reading. 🌿

Because your day is not short. It is leaking. A to-do list you have stopped reading. A timer in another tab. A gym log you forgot to update. Nothing tells you whether the week actually went well.

Cadence is a quieter operating system for a well-lived day — one calm place for:

• Timeblocks and a weekly timetable, so your priorities get the best hours
• A focus timer with subjects, calm backgrounds and a study log
• Workout splits, meals, nutrition and a daily score that keeps you honest
• A 16-week consistency heatmap, trends and a Weekly Wrap you can share
• Mochi, a small companion who grows with every good day

Private beta launches in 2027, and the waitlist is open now.

The first 20 waitlist members who subscribe after their 7-day free trial lock founding pricing for life:
→ £3.99/month, or
→ £29.99/year (save 37%)

After the founding 20, standard pricing applies.

Join the 2027 waitlist — link in bio. One short form. No payment details. ✨

#CadenceOS #WellLivedDay #HabitTracker #TimeBlocking #StudyWithMe #DeepWork #ProductivityApp #DigitalMinimalism #SelfImprovement #StudentLife #Routine #MindfulLiving

---

## Alternate short caption (for Reels, Stories or a tight feed)

8 goals. 1 score. Zero guesswork. One app for habits, timeblocks, deep focus, training and the numbers behind them — built around your rhythm. The 2027 waitlist is open: the first 20 members who subscribe after their 7-day trial lock £3.99/month or £29.99/year for life. Link in bio. 🌿

---

## Alt text (add in Instagram → Advanced settings → Write alt text)

1. Dark title card with the Cadence app icon, a "2027 waitlist · open" badge, and the headline "8 goals. 1 score. Zero guesswork." A large sage progress ring fills the centre with "99%" and "Today's score" inside it. Below: "Habits, focus, training, food, water, sleep, screen time and reading — one score for a well-lived day", a cream button "Join the 2027 waitlist", and "Swipe to see the app".
2. Slide titled "Your day is not short. It is leaking." Five tilted dark app-style cards: To-do list (14 open tasks, untouched since Tuesday), Focus timer (23:41 left, in another tab), Gym log (Skipped legs, probably fine), Habit tracker (3 days on, then 9 days off), Notes app (17 half-plans, no idea which is current). Bottom line: "Five tabs. No single picture of the day."
3. Slide titled "One calm place for the whole day." A framed Cadence Overview screen: "Good morning, Maya", a 99% daily master progress score, goal tiles for habits, water, reading, sleep, screen time, study, workout and nutrition, and a strip of timeblocks.
4. Slide titled "Plan the day, not just the list." A framed Cadence Planning screen: a weekly timetable filled with colour-coded deep work, study, fitness, personal, break and admin blocks.
5. Slide titled "Protect your attention." A framed Cadence Study & Focus screen: a 25:00 countdown timer, subject chips, a daily study target of 150 of 120 minutes, focus backdrop options and a study log.
6. Slide titled "Small wins, made visible." A framed Cadence Overview: habit tracker with 6 of 6 habits done, today's Push workout with 5 exercises, water 8 of 8 glasses, reading 26 of 20 pages and nutrition 1935 of 2100 kcal. Below the card, a small round Mochi avatar sits beside the line "Mochi, your companion, grows with every good day."
7. Slide titled "See the patterns. Keep what works." A framed Cadence Stats screen: a 16-week consistency heatmap, a study breakdown donut chart showing 2.5 total hours by subject, and wellness trend bars for sleep, screen time and water.
8. Slide titled "Lock in the founding price for life." A "Founding 20 member" badge above two price cards: Monthly £3.99/month and Annual £29.99/year with a "Save 37%" tag. A "Founding spots left — 20 of 20" panel shows twenty sage squares. Chips below: 7-day free trial, Every feature included, No payment details to join.
9. Slide titled "Be first in line for a calmer day." A cream button reads "Join the 2027 waitlist", followed by "Link in bio · tally.so/r/jex1vE". Three fact cards: 7-day free trial for waitlist members; Founding 20, £3.99/mo or £29.99/yr locked for life; One short form, no payment details needed.

---

## Before you post

1. **Link in bio** → `https://tally.so/r/jex1vE` (the waitlist form). The caption and slide 09 say "link in bio".
2. **Upload order** → `slide-01.png` first, then 02 → 09. Instagram keeps the order you select them.
3. **Share to Feed** (not Reels) so the 4:5 crop and carousel arrows show.
4. Optional first comment: "Happy to answer any questions about the beta or founding pricing 🌿".
5. Prices and copy match the live site (`src/pages/LandingPage.tsx`, `server/billing.js`): Founding 20 = £3.99/month or £29.99/year (locked for life, save 37%), then standard pricing. If the offer changes, update slide 08 and the caption.

---

## Re-exporting after an edit

- From the repo: run `node marketing/instagram-carousel/src/build.mjs` (reads `assets/`, writes `tmp-shots/carousel/html/`). Copy that folder to `dist/__carousel__/`, open each `slide-0N.html` in the preview browser at 1080 × 1350, and take a screenshot per slide. The source screenshots come from the demo account (`server/demo.js`) in dark mode.
- From Freebuff: open the **Cadence — Instagram Carousel** artifact → Export → PNG (or the PNG zip of the page's boards). Boards are already 1080 × 1350; the PNGs in `slides/` were rendered from `src/build.mjs`, so the two differ only in small details such as glow falloff and icon strokes.
