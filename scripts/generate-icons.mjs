import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve('public/icons');
fs.mkdirSync(outDir, { recursive: true });

// Precompute CRC32 table
const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', compressed),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * vx + (py - y1) * vy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

function roundedRectSDF(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - hw + r;
  const qy = Math.abs(y - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function renderIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const pad = maskable ? 0 : size * 0.03;
  const radius = maskable ? 0 : size * 0.22;
  const scale = maskable ? 0.68 : 0.82;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = x / size;
      const ny = y / size;

      // Background rounded rect SDF
      const bgDist = maskable
        ? -10
        : roundedRectSDF(x + 0.5, y + 0.5, size / 2, size / 2, size / 2 - pad, size / 2 - pad, radius);

      if (bgDist > 0.75) {
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
        continue;
      }

      const bgAlpha = maskable ? 1 : clamp(0.75 - bgDist);

      // Rich obsidian-emerald radial background gradient
      const gx = (nx - 0.5) * 1.4;
      const gy = (ny - 0.3) * 1.4;
      const rad = clamp(Math.hypot(gx, gy));
      let r = lerp(22, 10, rad);
      let g = lerp(42, 15, rad);
      let b = lerp(48, 24, rad);

      // Subtle emerald glow behind emblem
      const glow = Math.exp(-((nx - 0.5) ** 2 + (ny - 0.48) ** 2) * 7.5);
      r = lerp(r, 16, glow * 0.42);
      g = lerp(g, 185, glow * 0.42);
      b = lerp(b, 129, glow * 0.42);

      // Map into normalized emblem coordinates [-1, 1]
      const ex = (nx - 0.5) / (0.5 * scale);
      const ey = (ny - 0.5) / (0.5 * scale);

      // Draw circular progress ring ("Never Break" ring)
      const dCircle = Math.hypot(ex, ey);
      const ringDist = Math.abs(dCircle - 0.72);
      const ringWidth = 0.115;

      // Subtle inner dark disk
      if (dCircle < 0.72) {
        r = lerp(r, 9, 0.25);
        g = lerp(g, 14, 0.25);
        b = lerp(b, 22, 0.25);
      }

      // Ring color: emerald -> teal -> warm amber flame spark at top right
      if (ringDist < ringWidth + 0.03) {
        const angle = Math.atan2(ey, ex); // -PI..PI
        const t = (angle + Math.PI) / (2 * Math.PI);
        const rr = lerp(16, 52, Math.sin(t * Math.PI));
        const gg = lerp(185, 211, Math.sin(t * Math.PI));
        const bb = lerp(129, 153, Math.cos(t * Math.PI * 0.5));
        const aRing = clamp((ringWidth + 0.015 - ringDist) / 0.03);
        // Make slight amber-gold accent at top arc
        const sparkFactor = Math.exp(-(((ex - 0.42) ** 2 + (ey + 0.58) ** 2) * 14));
        const fr = lerp(rr, 251, sparkFactor * 0.85);
        const fg = lerp(gg, 191, sparkFactor * 0.85);
        const fb = lerp(bb, 36, sparkFactor * 0.85);
        r = lerp(r, fr, aRing);
        g = lerp(g, fg, aRing);
        b = lerp(b, fb, aRing);
      }

      // Draw bold crisp checkmark inside the ring
      const d1 = distToSegment(ex, ey, -0.34, 0.03, -0.09, 0.29);
      const d2 = distToSegment(ex, ey, -0.09, 0.29, 0.38, -0.26);
      const checkDist = Math.min(d1, d2);
      const checkThickness = 0.115;
      if (checkDist < checkThickness + 0.03) {
        const aCheck = clamp((checkThickness + 0.015 - checkDist) / 0.03);
        // Bright emerald-to-white gradient on checkmark
        const kt = clamp((ex + 0.34) / 0.72);
        const cr = lerp(240, 255, kt);
        const cg = lerp(253, 255, kt);
        const cb = lerp(244, 255, kt);
        r = lerp(r, cr, aCheck);
        g = lerp(g, cg, aCheck);
        b = lerp(b, cb, aCheck);
      }

      // Subtle inner border shine on non-maskable rounded icon
      if (!maskable && bgDist > -size * 0.028 && bgDist < -size * 0.005) {
        r = lerp(r, 110, 0.14);
        g = lerp(g, 231, 0.14);
        b = lerp(b, 183, 0.14);
      }

      rgba[idx] = Math.round(clamp(r, 0, 255));
      rgba[idx + 1] = Math.round(clamp(g, 0, 255));
      rgba[idx + 2] = Math.round(clamp(b, 0, 255));
      rgba[idx + 3] = Math.round(clamp(bgAlpha, 0, 1) * 255);
    }
  }

  return encodePNG(size, size, rgba);
}

const targets = [
  { name: 'icon-192.png', size: 192, maskable: false },
  { name: 'icon-512.png', size: 512, maskable: false },
  { name: 'icon-maskable-512.png', size: 512, maskable: true },
  { name: 'apple-touch-icon.png', size: 180, maskable: true },
];

for (const t of targets) {
  const buf = renderIcon(t.size, t.maskable);
  const full = path.join(outDir, t.name);
  fs.writeFileSync(full, buf);
  console.log(`Generated ${t.name} (${t.size}x${t.size}, ${buf.length} bytes)`);
}
