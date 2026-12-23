import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const outDir = fileURLToPath(new URL('../public/icons/', import.meta.url));
await mkdir(outDir, { recursive: true });

const mark = (scale = 1) => `
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <rect x="148" y="300" width="64" height="70" rx="12" fill="#F4F2EC"/>
    <rect x="224" y="214" width="64" height="156" rx="12" fill="#F4F2EC"/>
    <rect x="300" y="258" width="64" height="112" rx="12" fill="#F4F2EC"/>
    <circle cx="332" cy="188" r="30" fill="#8FB8A0"/>
  </g>`;

const iconSvg = (maskable = false) => `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${maskable ? 0 : 112}" fill="#1B1B19"/>
  ${maskable ? mark(0.76) : mark(1)}
</svg>`;

const targets = [
  { file: 'icon-192.png', size: 192, svg: iconSvg(false) },
  { file: 'icon-512.png', size: 512, svg: iconSvg(false) },
  { file: 'icon-maskable-512.png', size: 512, svg: iconSvg(true) },
  { file: 'apple-touch-icon.png', size: 180, svg: iconSvg(true) },
];

for (const target of targets) {
  await sharp(Buffer.from(target.svg)).resize(target.size, target.size).png().toFile(`${outDir}/${target.file}`);
  console.log(`created ${target.file}`);
}
