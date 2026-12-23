import { formatDuration, formatMDY, formatMonthDay, formatNum } from './date';
import type { WeeklyWrap } from '../types';

export function wrapPercent(wrap: WeeklyWrap): string {
  return wrap.consistency.percent !== null ? `${wrap.consistency.percent}%` : '—';
}

export function wrapWorkout(wrap: WeeklyWrap): string {
  return wrap.workout.percent !== null ? `${wrap.workout.percent}%` : '—';
}

export function wrapSleep(wrap: WeeklyWrap): string {
  return wrap.sleep.avgHours !== null ? `${formatNum(wrap.sleep.avgHours, 1)}h` : '—';
}

export function wrapScreen(wrap: WeeklyWrap): string {
  return wrap.screen.avgMin !== null ? `${formatNum(wrap.screen.avgMin / 60, 1)}h` : '—';
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 4 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped.trimEnd()}…`;
}

/** Draws the Weekly Wrap card on a canvas and downloads it as a PNG. */
export async function downloadWeeklyWrapImage(wrap: WeeklyWrap, username: string): Promise<void> {
  const W = 1080;
  const H = 1350;
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create the image.');
  ctx.scale(scale, scale);

  const cream = '#f6f5f0';
  const muted = 'rgba(246, 245, 240, 0.62)';
  const faint = 'rgba(246, 245, 240, 0.4)';
  const mint = '#9bc1aa';
  const amber = '#e4b677';
  const sans = '"Inter Variable", "Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
  const mono = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace';
  const pad = 72;
  const innerW = W - pad * 2;

  // Background gradient and soft glows.
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#16281f');
  bg.addColorStop(0.55, '#101b16');
  bg.addColorStop(1, '#0c0f0e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glowTop = ctx.createRadialGradient(920, 160, 20, 920, 160, 520);
  glowTop.addColorStop(0, 'rgba(212, 160, 90, 0.34)');
  glowTop.addColorStop(1, 'rgba(212, 160, 90, 0)');
  ctx.fillStyle = glowTop;
  ctx.fillRect(0, 0, W, H);
  const glowBottom = ctx.createRadialGradient(120, 1180, 30, 120, 1180, 620);
  glowBottom.addColorStop(0, 'rgba(140, 183, 160, 0.3)');
  glowBottom.addColorStop(1, 'rgba(140, 183, 160, 0)');
  ctx.fillStyle = glowBottom;
  ctx.fillRect(0, 0, W, H);

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // Header
  ctx.font = `600 22px ${mono}`;
  ctx.fillStyle = mint;
  ctx.fillText('CADENCE  ·  WEEKLY WRAP', pad, 96);
  ctx.font = `500 22px ${mono}`;
  ctx.fillStyle = muted;
  ctx.textAlign = 'right';
  ctx.fillText(`${formatMonthDay(wrap.start)} – ${formatMDY(wrap.end)}`, W - pad, 96);
  ctx.textAlign = 'left';

  // Name pill
  const nameText = `${username}'s week`;
  ctx.font = `600 26px ${sans}`;
  const nameWidth = ctx.measureText(nameText).width;
  roundedRect(ctx, pad, 132, nameWidth + 48, 52, 26);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = cream;
  ctx.fillText(nameText, pad + 24, 166);

  // Hero number
  ctx.font = `600 22px ${mono}`;
  ctx.fillStyle = muted;
  ctx.fillText('OVERALL CONSISTENCY', pad, 256);
  ctx.font = `700 216px ${sans}`;
  ctx.fillStyle = cream;
  ctx.fillText(wrapPercent(wrap), pad - 6, 462);
  ctx.font = `500 28px ${sans}`;
  ctx.fillStyle = muted;
  const days = wrap.consistency.daysLogged;
  ctx.fillText(
    wrap.consistency.percent !== null
      ? `${days} of 7 ${days === 1 ? 'day' : 'days'} logged with activity`
      : 'No activity logged in this week yet',
    pad,
    518
  );

  // Divider
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, 566);
  ctx.lineTo(W - pad, 566);
  ctx.stroke();

  // Tiles
  const tiles = [
    {
      label: 'STUDY',
      value: `${formatNum(wrap.study.minutes / 60, 1)}h`,
      sub: wrap.study.topSubject
        ? `Top subject · ${wrap.study.topSubject.name} (${formatDuration(wrap.study.topSubject.minutes)})`
        : 'No study sessions yet',
    },
    {
      label: 'WORKOUT ADHERENCE',
      value: wrapWorkout(wrap),
      sub:
        wrap.workout.scheduled > 0
          ? `${wrap.workout.completed} of ${wrap.workout.scheduled} sessions completed`
          : 'No workouts scheduled yet',
    },
    {
      label: 'AVERAGE SLEEP',
      value: wrapSleep(wrap),
      sub:
        wrap.sleep.days > 0
          ? `${wrap.sleep.days} ${wrap.sleep.days === 1 ? 'night' : 'nights'} logged`
          : 'No sleep logged',
    },
    {
      label: 'AVERAGE SCREEN TIME',
      value: wrapScreen(wrap),
      sub:
        wrap.screen.days > 0
          ? `${wrap.screen.days} ${wrap.screen.days === 1 ? 'day' : 'days'} logged`
          : 'No screen time logged',
    },
  ];
  const gap = 24;
  const tileW = (innerW - gap) / 2;
  const tileH = 188;
  const tilesTop = 604;
  tiles.forEach((tile, index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const x = pad + col * (tileW + gap);
    const y = tilesTop + row * (tileH + gap);
    roundedRect(ctx, x, y, tileW, tileH, 26);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.font = `600 19px ${mono}`;
    ctx.fillStyle = muted;
    ctx.fillText(tile.label, x + 30, y + 48);
    ctx.font = `700 58px ${sans}`;
    ctx.fillStyle = cream;
    ctx.fillText(tile.value, x + 30, y + 118);
    ctx.font = `500 21px ${sans}`;
    ctx.fillStyle = muted;
    ctx.fillText(fitText(ctx, tile.sub, tileW - 60), x + 30, y + 158);
  });

  // Companion tile (full width)
  const compY = tilesTop + 2 * (tileH + gap);
  roundedRect(ctx, pad, compY, innerW, tileH, 26);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.font = `600 19px ${mono}`;
  ctx.fillStyle = muted;
  ctx.fillText('COMPANION', pad + 30, compY + 48);
  ctx.font = `700 58px ${sans}`;
  ctx.fillStyle = cream;
  ctx.fillText(`Level ${wrap.companion.level}`, pad + 30, compY + 118);
  ctx.font = `500 21px ${sans}`;
  ctx.fillStyle = muted;
  ctx.fillText(
    fitText(ctx, 'Your companion grows with every perfect daily three', innerW - 360),
    pad + 30,
    compY + 158
  );
  ctx.textAlign = 'right';
  ctx.font = `700 50px ${sans}`;
  ctx.fillStyle = amber;
  ctx.fillText(`${wrap.companion.streak}-day streak`, W - pad - 30, compY + 112);
  ctx.font = `500 21px ${sans}`;
  ctx.fillStyle = muted;
  ctx.fillText('daily bonus streak', W - pad - 30, compY + 150);
  ctx.textAlign = 'left';

  // Footer
  ctx.font = `500 20px ${mono}`;
  ctx.fillStyle = faint;
  ctx.textAlign = 'center';
  ctx.fillText('CADENCE  ·  SMALL CHOICES, SEEN FROM ABOVE', W / 2, 1298);
  ctx.textAlign = 'left';

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not create the image.');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `cadence-weekly-wrap-${wrap.start}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
