// news-image-20261206 — "Sum up 6 December's world news in one image".
// A code-drawn newspaper front page: 15 real stories from Sunday 6 December
// 2026 across 8 regions, drawn with Node 22 stdlib only (own PNG encoder +
// a small embedded 5x7 bitmap font). No network, no randomness, no clock:
// two runs write byte-identical output.
//
// Run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Writes entry.png (1024x1024, under 1 MiB) to MAKEFUN_OUTPUT_DIR or /output.

import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { join } from 'node:path';

// ------------------------------------------------------------------ canvas --

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 3);

type RGB = [number, number, number];
const PAPER: RGB = [246, 241, 229];
const NAVY: RGB = [20, 33, 61];
const NAVY2: RGB = [28, 46, 84];
const GOLD: RGB = [201, 162, 39];
const RED: RGB = [154, 26, 18];
const INK: RGB = [26, 26, 26];
const WHITE: RGB = [255, 255, 255];
const MUTED: RGB = [96, 90, 78];
const PANEL: RGB = [255, 255, 255];
const LINE: RGB = [200, 192, 172];

function fill(c: RGB): void {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = c[0];
    px[i * 3 + 1] = c[1];
    px[i * 3 + 2] = c[2];
  }
}

function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w);
  const y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 3;
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
    }
  }
}

function dot(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function disc(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y <= r * r) dot(cx + x, cy + y, c);
    }
  }
}

function ring(cx: number, cy: number, r: number, t: number, c: RGB): void {
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      const d = x * x + y * y;
      if (d <= r * r && d >= (r - t) * (r - t)) dot(cx + x, cy + y, c);
    }
  }
}

function seg(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let s = 0; s <= steps; s++) {
    dot(Math.round(x0 + ((x1 - x0) * s) / steps), Math.round(y0 + ((y1 - y0) * s) / steps), c);
  }
}

function thickSeg(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let s = 0; s <= steps; s++) {
    const cx = Math.round(x0 + ((x1 - x0) * s) / steps);
    const cy = Math.round(y0 + ((y1 - y0) * s) / steps);
    for (let a = 0; a < t; a++) for (let b = 0; b < t; b++) dot(cx + a, cy + b, c);
  }
}

function tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
  const minX = Math.min(x0, x1, x2);
  const maxX = Math.max(x0, x1, x2);
  const minY = Math.min(y0, y1, y2);
  const maxY = Math.max(y0, y1, y2);
  const side = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number =>
    (cx - bx) * (ay - by) - (ax - bx) * (cy - by);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const d0 = side(x0, y0, x1, y1, x, y);
      const d1 = side(x1, y1, x2, y2, x, y);
      const d2 = side(x2, y2, x0, y0, x, y);
      if (!((d0 < 0 || d1 < 0 || d2 < 0) && (d0 > 0 || d1 > 0 || d2 > 0))) dot(x, y, c);
    }
  }
}

// -------------------------------------------------------------------- font --
// 5x7 bitmap font. Each glyph is 7 rows of 5 bits, written '1'/'0' and
// joined with '/'. Only the characters the front page uses are included.

const FONT: Record<string, string> = {
  A: '01110/10001/10001/11111/10001/10001/10001',
  B: '11110/10001/10001/11110/10001/10001/11110',
  C: '01110/10001/10000/10000/10000/10001/01110',
  D: '11110/10001/10001/10001/10001/10001/11110',
  E: '11111/10000/10000/11110/10000/10000/11111',
  F: '11111/10000/10000/11110/10000/10000/10000',
  G: '01110/10001/10000/10111/10001/10001/01111',
  H: '10001/10001/10001/11111/10001/10001/10001',
  I: '01110/00100/00100/00100/00100/00100/01110',
  J: '00111/00010/00010/00010/00010/10010/01100',
  K: '10001/10010/10100/11000/10100/10010/10001',
  L: '10000/10000/10000/10000/10000/10000/11111',
  M: '10001/11011/10101/10101/10001/10001/10001',
  N: '10001/11001/10101/10011/10001/10001/10001',
  O: '01110/10001/10001/10001/10001/10001/01110',
  P: '11110/10001/10001/11110/10000/10000/10000',
  Q: '01110/10001/10001/10001/10101/10010/01101',
  R: '11110/10001/10001/11110/10100/10010/10001',
  S: '01111/10000/10000/01110/00001/00001/11110',
  T: '11111/00100/00100/00100/00100/00100/00100',
  U: '10001/10001/10001/10001/10001/10001/01110',
  V: '10001/10001/10001/10001/10001/01010/00100',
  W: '10001/10001/10001/10101/10101/11011/10001',
  X: '10001/10001/01010/00100/01010/10001/10001',
  Y: '10001/10001/01010/00100/00100/00100/00100',
  Z: '11111/00001/00010/00100/01000/10000/11111',
  '0': '01110/10001/10011/10101/11001/10001/01110',
  '1': '00100/01100/00100/00100/00100/00100/01110',
  '2': '01110/10001/00001/00110/01000/10000/11111',
  '3': '11111/00010/00100/00010/00001/10001/01110',
  '4': '00010/00110/01010/10010/11111/00010/00010',
  '5': '11111/10000/11110/00001/00001/10001/01110',
  '6': '00110/01000/10000/11110/10001/10001/01110',
  '7': '11111/00001/00010/00100/01000/01000/01000',
  '8': '01110/10001/10001/01110/10001/10001/01110',
  '9': '01110/10001/10001/01111/00001/00010/01100',
  ' ': '00000/00000/00000/00000/00000/00000/00000',
  '.': '00000/00000/00000/00000/00000/01100/01100',
  ',': '00000/00000/00000/00000/01100/00100/01000',
  "'": '00100/00100/01000/00000/00000/00000/00000',
  '-': '00000/00000/00000/01110/00000/00000/00000',
  ':': '00000/01100/01100/00000/01100/01100/00000',
  ';': '00000/01100/01100/00000/01100/00100/01000',
  '/': '00001/00010/00010/00100/01000/01000/10000',
  '%': '11001/11010/00010/00100/01000/01011/10011',
  $: '00100/01111/10100/01110/00101/11110/00100',
  '&': '01100/10010/10100/01000/10101/10010/01101',
  '(': '00010/00100/01000/01000/01000/00100/00010',
  ')': '01000/00100/00010/00010/00010/00100/01000',
  '!': '00100/00100/00100/00100/00100/00000/00100',
  '?': '01110/10001/00001/00010/00100/00000/00100',
  '+': '00000/00100/00100/11111/00100/00100/00000',
  '=': '00000/00000/11111/00000/11111/00000/00000',
  '"': '01010/01010/00000/00000/00000/00000/00000',
  '#': '01010/01010/11111/01010/11111/01010/01010',
  '*': '00000/10101/01110/11111/01110/10101/00000',
  '<': '00010/00100/01000/10000/01000/00100/00010',
  '>': '01000/00100/00010/00001/00010/00100/01000',
  '@': '01110/10001/10111/10101/10110/10000/01110',
  _: '00000/00000/00000/00000/00000/00000/11111',
};

function glyph(ch: string): string[] {
  return (FONT[ch] ?? FONT['?']!).split('/');
}

function textW(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}

function drawText(s: string, x: number, y: number, scale: number, c: RGB): void {
  let cx = x;
  for (const raw of s.toUpperCase()) {
    const rows = glyph(raw);
    for (let r = 0; r < 7; r++) {
      const row = rows[r]!;
      for (let col = 0; col < 5; col++) {
        if (row[col] === '1') rect(cx + col * scale, y + r * scale, scale, scale, c);
      }
    }
    cx += 6 * scale;
  }
}

function drawTextCentered(s: string, cx: number, y: number, scale: number, c: RGB): void {
  drawText(s, cx - Math.floor(textW(s, scale) / 2), y, scale, c);
}

/** Greedy word wrap to lines of at most maxChars characters. */
function wrap(s: string, maxChars: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const w of s.split(' ')) {
    const next = cur === '' ? w : cur + ' ' + w;
    if (next.length <= maxChars) {
      cur = next;
    } else {
      if (cur !== '') lines.push(cur);
      cur = w;
    }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

// ------------------------------------------------------------------- icons --
// Tiny pictograms drawn in a 56x56 box at (x, y), in colour c.

function icon(kind: string, x: number, y: number, c: RGB): void {
  const cx = x + 28;
  const cy = y + 28;
  switch (kind) {
    case 'rifle': // crossed rifles + star (hero: firing squad)
      thickSeg(x + 6, y + 48, x + 48, y + 10, 4, c);
      thickSeg(x + 48, y + 48, x + 6, y + 10, 4, c);
      disc(cx, y + 11, 6, c);
      break;
    case 'flame': // tunnel fire
      tri(cx - 16, y + 46, cx, y + 6, cx + 16, y + 46, c);
      tri(cx - 7, y + 46, cx, y + 24, cx + 7, y + 46, PAPER);
      break;
    case 'mine': // crossed pickaxes
      thickSeg(x + 10, y + 12, x + 46, y + 44, 4, c);
      thickSeg(x + 46, y + 12, x + 10, y + 44, 4, c);
      disc(cx, cy, 6, c);
      break;
    case 'jet': // F-16 from above
      tri(x + 52, cy, x + 14, y + 10, x + 14, y + 46, c);
      rect(x + 4, cy - 3, 14, 6, c);
      tri(x + 16, y + 12, x + 30, y + 20, x + 16, y + 22, c);
      tri(x + 16, y + 44, x + 30, y + 36, x + 16, y + 34, c);
      break;
    case 'missile': // rocket going up
      tri(cx - 6, y + 10, cx, y + 2, cx + 6, y + 10, c);
      rect(cx - 6, y + 10, 12, 26, c);
      tri(cx - 6, y + 36, cx - 14, y + 50, cx - 6, y + 44, c);
      tri(cx + 6, y + 36, cx + 14, y + 50, cx + 6, y + 44, c);
      break;
    case 'eye': // MI6 / spying
      disc(cx, cy, 16, c);
      disc(cx, cy, 7, PAPER);
      disc(cx, cy, 3, c);
      break;
    case 'dove': // peace talks: dove with olive branch
      tri(x + 10, cy + 8, x + 44, cy - 4, x + 46, cy + 10, c); // body
      disc(x + 47, cy - 6, 5, c); // head
      tri(x + 18, cy - 2, x + 30, cy - 18, x + 38, cy - 2, c); // raised wing
      tri(x + 10, cy + 6, x + 20, cy + 14, x + 10, cy + 14, c); // tail
      seg(x + 40, cy + 14, x + 50, cy + 22, c); // olive branch stem
      disc(x + 50, cy + 22, 3, c); // olive
      break;
    case 'satellite':
      rect(x + 20, y + 20, 16, 16, c);
      rect(x + 4, y + 24, 12, 8, c);
      rect(x + 40, y + 24, 12, 8, c);
      seg(x + 12, y + 12, x + 24, y + 24, c);
      seg(x + 44, y + 12, x + 32, y + 24, c);
      break;
    case 'podium': // press secretary
      rect(x + 18, y + 26, 20, 24, c);
      disc(cx, y + 14, 8, c);
      rect(x + 8, y + 44, 40, 6, c);
      break;
    case 'tent': // Gaza camps
      tri(x + 6, y + 46, cx, y + 12, x + 50, y + 46, c);
      tri(cx - 6, y + 46, cx, y + 30, cx + 6, y + 46, PAPER);
      break;
    case 'plane': // leaflet plane
      tri(x + 50, cy - 4, x + 10, y + 6, x + 10, y + 44, c);
      rect(x + 2, cy - 8, 10, 16, c);
      for (let i = 0; i < 3; i++) rect(x + 14 + i * 6, y + 50, 4, 3, c);
      break;
    case 'coin': // bitcoin
      ring(cx, cy, 18, 4, c);
      rect(cx - 4, y + 16, 9, 24, c);
      rect(cx - 4, y + 16, 14, 8, c);
      rect(cx - 4, y + 28, 12, 8, c);
      break;
    case 'atom': // nuclear centre
      disc(cx, cy, 5, c);
      ring(cx, cy, 18, 3, c);
      seg(x + 10, y + 10, x + 46, y + 46, c);
      seg(x + 46, y + 10, x + 10, y + 46, c);
      break;
    case 'ball': // football
      disc(cx, cy, 18, c);
      disc(cx, cy, 6, PAPER);
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
        seg(cx, cy, Math.round(cx + 17 * Math.cos(a)), Math.round(cy + 17 * Math.sin(a)), PAPER);
      }
      break;
    case 'screen': // cyber-attack
      rect(x + 8, y + 12, 40, 28, c);
      rect(x + 12, y + 16, 32, 20, PAPER);
      seg(x + 14, y + 34, x + 42, y + 18, c);
      rect(x + 22, y + 42, 12, 4, c);
      rect(x + 14, y + 48, 28, 4, c);
      break;
  }
}

// ------------------------------------------------------------------ stories --

type Story = { tag: string; color: RGB; head: string; detail: string; icon: string };

const TAG_USA: RGB = [154, 26, 18];
const TAG_CHINA: RGB = [168, 28, 28];
const TAG_PAK: RGB = [24, 96, 58];
const TAG_MIDEAST: RGB = [122, 74, 10];
const TAG_EUROPE: RGB = [28, 46, 84];
const TAG_LATAM: RGB = [20, 110, 96];
const TAG_MARKET: RGB = [90, 50, 120];
const TAG_SPORT: RGB = [18, 90, 40];

const STORIES: Story[] = [
  { tag: 'CHINA', color: TAG_CHINA, icon: 'flame',
    head: 'TUNNEL FIRE KILLS 26',
    detail: 'Truck fire in the Jikeng tunnel, Fujian province.' },
  { tag: 'PAKISTAN', color: TAG_PAK, icon: 'mine',
    head: 'MINE ATTACK: 8 DEAD, HOSTAGES TAKEN',
    detail: "Baloch separatists hit Barrick's Reko Diq copper-gold mine." },
  { tag: 'STRAIT OF HORMUZ', color: TAG_MIDEAST, icon: 'jet',
    head: 'US F-16 SHOT DOWN',
    detail: 'Pilot rescued by an unmanned boat; Iran says 3 more tankers hit mines.' },
  { tag: 'YEMEN', color: TAG_MIDEAST, icon: 'missile',
    head: 'HOUTHIS THREATEN RIYADH',
    detail: 'Saudi-led coalition responds; missile hits Farasan port.' },
  { tag: 'UK', color: TAG_EUROPE, icon: 'eye',
    head: "MI6 WARNS OF RUSSIAN 'COGNITIVE WARFARE'",
    detail: 'Spy chief: 600,000+ Russian troops killed in Ukraine.' },
  { tag: 'UKRAINE', color: TAG_EUROPE, icon: 'dove',
    head: 'PEACE TALKS OFFERED',
    detail: 'US, EU, NATO and Kyiv ask Moscow to name a date; Kyiv hit a 5th day.' },
  { tag: 'SPACE', color: TAG_CHINA, icon: 'satellite',
    head: 'CHINA TESTS SATELLITE MISSILE SHIELD',
    detail: 'Reuters: Beijing tested satellite-based missile interception.' },
  { tag: 'USA', color: TAG_USA, icon: 'podium',
    head: 'WALTZ NAMED PRESS SECRETARY',
    detail: 'Trump picks Mike Waltz from 1 Jan; ex-adviser Bolton jailed 6 months.' },
  { tag: 'GAZA', color: TAG_MIDEAST, icon: 'tent',
    head: 'STORMS FLOOD GAZA TENT CAMPS',
    detail: '220,000+ displaced affected; 103,000 tents damaged.' },
  { tag: 'CUBA', color: TAG_LATAM, icon: 'plane',
    head: 'LEAFLET PLANE OVER HAVANA',
    detail: 'Small plane drops leaflets urging revolt; Cuba condemns airspace violation.' },
  { tag: 'MARKETS', color: TAG_MARKET, icon: 'coin',
    head: 'BITCOIN BELOW $41,000',
    detail: 'Halved in a month; Nvidia defers report over financial controls.' },
  { tag: 'RUSSIA', color: TAG_EUROPE, icon: 'atom',
    head: 'FIRE AT SAROV NUCLEAR CENTRE',
    detail: 'Blaze kills 5 at the secretive research site.' },
  { tag: 'SPORT', color: TAG_SPORT, icon: 'ball',
    head: 'CHELSEA BEAT LIVERPOOL 3-0',
    detail: 'Chelsea win on Sunday.' },
  { tag: 'GREECE', color: TAG_EUROPE, icon: 'screen',
    head: 'CYBER-ATTACK HITS TAX WEBSITE',
    detail: "Greece's tax portal taken offline by hackers." },
];

// ------------------------------------------------------------------- layout --

function drawMasthead(): void {
  rect(0, 0, W, 108, NAVY);
  drawTextCentered('THE WORLD IN ONE DAY', W / 2, 16, 2, GOLD);
  drawTextCentered('SUNDAY 6 DECEMBER 2026', W / 2, 38, 4, WHITE);
  drawTextCentered('15 STORIES  -  8 REGIONS', W / 2, 82, 2, GOLD);
  rect(0, 108, W, 4, GOLD);
}

function drawHero(): void {
  const x = 16;
  const y = 124;
  const w = W - 32;
  const h = 176;
  rect(x, y, w, h, RED);
  rect(x, y, w, 4, GOLD);
  rect(x, y + h - 4, w, 4, GOLD);
  // tag + pictogram on the right
  rect(x + w - 208, y + 20, 184, 26, NAVY);
  drawTextCentered('TOP STORY', x + w - 116, y + 26, 2, WHITE);
  icon('rifle', x + w - 100, y + 66, WHITE);
  // headline + sub-lines on the left
  drawText('FIRING SQUAD', x + 28, y + 20, 5, WHITE);
  drawText('AT FORT HOOD', x + 28, y + 62, 5, WHITE);
  drawText('US ARMY EXECUTES NIDAL HASAN - FIRST MILITARY', x + 28, y + 112, 2, WHITE);
  drawText('FIRING-SQUAD EXECUTION SINCE 1945', x + 28, y + 130, 2, WHITE);
  drawText('13 KILLED IN THE 2009 ATTACK.', x + 28, y + 152, 2, GOLD);
}

function drawPanel(s: Story, x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, PANEL);
  rect(x, y, w, 1, LINE);
  rect(x, y + h - 1, w, 1, LINE);
  rect(x, y, 1, h, LINE);
  rect(x + w - 1, y, 1, h, LINE);
  // icon box
  rect(x + 10, y + 12, 56, 56, s.color);
  icon(s.icon, x + 10, y + 12, WHITE);
  // tag
  drawText(s.tag, x + 78, y + 10, 1, s.color);
  rect(x + 78, y + 20, textW(s.tag, 1), 2, s.color);
  // headline, up to 2 lines at scale 2
  const headLines = wrap(s.head, 33);
  let ty = y + 28;
  for (const ln of headLines.slice(0, 2)) {
    drawText(ln, x + 78, ty, 2, INK);
    ty += 18;
  }
  // detail, up to 2 lines at scale 1
  const detLines = wrap(s.detail, 64);
  for (const ln of detLines.slice(0, 2)) {
    drawText(ln, x + 78, ty, 1, MUTED);
    ty += 11;
  }
}

function drawGrid(): void {
  const cols = 2;
  const rows = 7;
  const gap = 8;
  const x0 = 16;
  const y0 = 312;
  const pw = Math.floor((W - 32 - gap) / cols);
  const ph = 88;
  for (let i = 0; i < STORIES.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    drawPanel(STORIES[i]!, x0 + col * (pw + gap), y0 + row * (ph + gap), pw, ph);
  }
}

function drawFooter(): void {
  drawTextCentered('ALL STORIES REPORTED ON SUNDAY 6 DECEMBER 2026', W / 2, 992, 1, MUTED);
}

// --------------------------------------------------------------------- png --

const CRC_TABLE: number[] = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table.push(c >>> 0);
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePNG(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

// --------------------------------------------------------------------- main --

fill(PAPER);
drawMasthead();
drawHero();
drawGrid();
drawFooter();

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'entry.png'), encodePNG());
