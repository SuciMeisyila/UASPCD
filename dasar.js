const $ = (id) => document.getElementById(id);
let A,
  B,
  W,
  H,
  run = 0;
const cl = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
const Y = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
const make = () => new ImageData(W, H);

function map(f) {
  const o = make(),
    d = A.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = f(d[i], d[i + 1], d[i + 2], i);
    o.data.set([cl(v[0]), cl(v[1]), cl(v[2]), 255], i);
  }
  return o;
}
const gray = (f) =>
  map((r, g, b, i) => {
    const v = f(Y(A.data, i), i);
    return [v, v, v];
  });
const each = (f) => map((r, g, b) => [f(r), f(g), f(b)]);
const two = (f) =>
  map((r, g, b, i) => [f(r, B.data[i]), f(g, B.data[i + 1]), f(b, B.data[i + 2])]);

function geo(inv) {
  const o = make();
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let [u, v] = inv(x, y);
      u = Math.round(u);
      v = Math.round(v);
      const i = (y * W + x) * 4;
      if (u >= 0 && v >= 0 && u < W && v < H)
        o.data.set(A.data.subarray((v * W + u) * 4, (v * W + u) * 4 + 4), i);
      else o.data[i + 3] = 255;
    }
  return o;
}

function conv(k) {
  const o = make(),
    n = Math.sqrt(k.length),
    h = n >> 1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const s = [0, 0, 0];
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const u = Math.min(W - 1, Math.max(0, x + i - h)),
            v = Math.min(H - 1, Math.max(0, y + j - h));
          for (let c = 0; c < 3; c++) s[c] += A.data[(v * W + u) * 4 + c] * k[j * n + i];
        }
      o.data.set([...s.map(cl), 255], (y * W + x) * 4);
    }
  return o;
}

function hist(img, c) {
  const h = Array(256).fill(0),
    d = img.data;
  for (let i = 0; i < d.length; i += 4) h[c < 0 ? Math.round(Y(d, i)) : d[i + c]]++;
  return h;
}
const cdf = (h) => {
  let s = 0;
  const t = h.reduce((a, b) => a + b);
  return h.map((v) => (s += v) / t);
};
function adaptive(r, C) {
  const S = new Float64Array((W + 1) * (H + 1)),
    w = W + 1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      S[(y + 1) * w + x + 1] =
        Y(A.data, (y * W + x) * 4) + S[y * w + x + 1] + S[(y + 1) * w + x] - S[y * w + x];
  return gray((g, i) => {
    const x = (i / 4) % W,
      y = (i / 4 / W) | 0,
      a = Math.max(0, x - r),
      b = Math.max(0, y - r),
      c = Math.min(W, x + r + 1),
      d = Math.min(H, y + r + 1);
    const m =
      (S[d * w + c] - S[b * w + c] - S[d * w + a] + S[b * w + a]) / ((c - a) * (d - b));
    return g > m - C ? 255 : 0;
  });
}

function dct(q) {
  const o = gray((g) => g),
    T = [
      16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40,
      57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24,
      35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98,
      112, 100, 103, 99,
    ];
  const s = q < 50 ? 5000 / q : 200 - 2 * q,
    Q = T.map((t) => Math.max(1, Math.floor((t * s + 50) / 100)));
  const C = [...Array(8)].map((_, u) =>
    [...Array(8)].map(
      (_, x) => (u ? 0.5 : Math.SQRT1_2 / 2) * Math.cos(((2 * x + 1) * u * Math.PI) / 16),
    ),
  );
  let nz = 0,
    n = 0;
  for (let by = 0; by < H; by += 8)
    for (let bx = 0; bx < W; bx += 8) {
      const at = (x, y) => (Math.min(H - 1, by + y) * W + Math.min(W - 1, bx + x)) * 4,
        F = [],
        px = [];
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) px.push(Y(A.data, at(x, y)) - 128);
      for (let v = 0; v < 8; v++)
        for (let u = 0; u < 8; u++) {
          let s = 0;
          for (let y = 0; y < 8; y++)
            for (let x = 0; x < 8; x++) s += px[y * 8 + x] * C[u][x] * C[v][y];
          const k = Math.round(s / Q[v * 8 + u]);
          if (k) nz++;
          n++;
          F.push(k * Q[v * 8 + u]);
        }
      for (let y = 0; y < 8 && by + y < H; y++)
        for (let x = 0; x < 8 && bx + x < W; x++) {
          let s = 0;
          for (let v = 0; v < 8; v++)
            for (let u = 0; u < 8; u++) s += F[v * 8 + u] * C[u][x] * C[v][y];
          const p = cl(s + 128);
          o.data.set([p, p, p, 255], at(x, y));
        }
    }
  o.note = `Koefisien DCT bukan nol setelah kuantisasi: ${((nz / n) * 100).toFixed(1)}%. PSNR: ${psnr(
    gray((g) => g),
    o,
  )} dB.`;
  return o;
}
function psnr(a, b) {
  let e = 0;
  for (let i = 0; i < a.data.length; i += 4) e += (a.data[i] - b.data[i]) ** 2;
  e /= W * H;
  return e ? (10 * Math.log10(65025 / e)).toFixed(2) : "∞";
}
function lossless() {
  const o = gray((g) => g),
    n = W * H;
  let runs = 0,
    len = 0,
    last = -1;
  for (let i = 0; i < n * 4; i += 4) {
    const v = o.data[i];
    if (v !== last || len === 255) {
      runs++;
      len = 0;
      last = v;
    }
    len++;
  }
  const f = hist(o, 0).filter((v) => v);
  let bits = f.length < 2 ? n : 0;
  while (f.length > 1) {
    f.sort((a, b) => a - b);
    const s = f.shift() + f.shift();
    bits += s;
    f.push(s);
  }
  const row = (nm, s) =>
    `\n${nm}: ${(s / 1024).toFixed(1)} KB, rasio ${(n / s).toFixed(2)} : 1`;
  o.note = `Data asli grayscale: ${(n / 1024).toFixed(1)} KB${row("RLE", runs * 2)}${row("Huffman (tanpa tabel kode)", Math.ceil(bits / 8))}\nLossless: citra kembali persis sama (PSNR ∞).`;
  return o;
}
async function jpeg(q) {
  const g = gray((v) => v),
    c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  c.getContext("2d").putImageData(g, 0, 0);
  const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", q / 100));
  const x = c.getContext("2d");
  x.drawImage(await createImageBitmap(blob), 0, 0);
  const o = x.getImageData(0, 0, W, H);
  o.note = `Data asli grayscale: ${((W * H) / 1024).toFixed(1)} KB\nJPEG: ${(blob.size / 1024).toFixed(1)} KB, rasio ${((W * H) / blob.size).toFixed(2)} : 1\nLossy: PSNR ${psnr(g, o)} dB.`;
  return o;
}
