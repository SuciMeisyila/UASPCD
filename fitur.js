const keGray = () => gray((g) => g);
const keBiner = (t) => gray((g) => (g > t ? 255 : 0));

function hsv(r, g, b) {
  const maks = Math.max(r, g, b);
  const selisih = maks - Math.min(r, g, b);
  let h = 0;
  if (selisih > 0) {
    if (maks === r) h = ((g - b) / selisih + 6) % 6;
    else if (maks === g) h = (b - r) / selisih + 2;
    else h = (r - g) / selisih + 4;
  }
  const s = maks ? selisih / maks : 0;
  return [(h / 6) * 255, s * 255, maks];
}

function ycbcr(r, g, b) {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.1687 * r - 0.3313 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.4187 * g - 0.0813 * b;
  return [y, cb, cr];
}

const negatif = () => each((v) => 255 - v);
const kecerahan = (b) => each((v) => v + b);
const kontras = (persen) => each((v) => (persen / 100) * (v - 128) + 128);

function stretching() {
  const h = hist(A, -1);
  const min = h.findIndex((n) => n > 0);
  const maks = 255 - [...h].reverse().findIndex((n) => n > 0);
  return each((v) => ((v - min) * 255) / (maks - min || 1));
}

function matching() {
  const asal = cdf(hist(A, -1));
  const acuan = cdf(hist(B, -1));
  const peta = asal.map((nilai) => {
    const j = acuan.findIndex((c) => c >= nilai - 1e-9);
    return j < 0 ? 255 : j;
  });
  return gray((g) => peta[Math.round(g)]);
}

const translasi = (tx, ty) => geo((x, y) => [x - tx, y - ty]);
const scaling = (persen) =>
  geo((x, y) => [
    ((x - W / 2) * 100) / persen + W / 2,
    ((y - H / 2) * 100) / persen + H / 2,
  ]);
const flipping = (arah) =>
  geo((x, y) => (arah ? [x, H - 1 - y] : [W - 1 - x, y]));

function rotasi(derajat) {
  const sudut = (derajat * Math.PI) / 180;
  const cos = Math.cos(sudut);
  const sin = Math.sin(sudut);
  const cx = W / 2;
  const cy = H / 2;
  return geo((x, y) => [
    cos * (x - cx) + sin * (y - cy) + cx,
    -sin * (x - cx) + cos * (y - cy) + cy,
  ]);
}

function meanFilter(radius) {
  const n = 2 * radius + 1;
  return conv(Array(n * n).fill(1 / (n * n)));
}

function sharpening(kekuatan) {
  const k = kekuatan / 10;
  return conv([0, -k, 0, -k, 1 + 4 * k, -k, 0, -k, 0]);
}

const AMBANG = ["Ambang T", 0, 255, 128];
const KUALITAS = ["Kualitas", 1, 100, 50];
const fitur = (grup, nama, rumus, proses, ...slider) =>
  [grup, nama, rumus, proses, ...slider];

const F = [
  fitur("Konversi warna", "Grayscale", "Gray = 0,299R + 0,587G + 0,114B", keGray),
  fitur("Konversi warna", "Biner", "Piksel > T menjadi 255, selain itu 0", keBiner, AMBANG),
  fitur("Konversi warna", "HSV", "Ditampilkan sebagai kanal R=H, G=S, B=V", () => map(hsv)),
  fitur("Konversi warna", "YCbCr", "Ditampilkan sebagai kanal R=Y, G=Cb, B=Cr", () => map(ycbcr)),

  fitur("Aritmetika", "Penjumlahan", "A + B (dibatasi 255)", () => two((a, b) => a + b)),
  fitur("Aritmetika", "Pengurangan", "A - B (dibatasi 0)", () => two((a, b) => a - b)),
  fitur("Aritmetika", "Perkalian", "A x B / 255", () => two((a, b) => (a * b) / 255)),
  fitur("Aritmetika", "Pembagian", "A x 255 / (B + 1)", () => two((a, b) => (a * 255) / (b + 1))),

  fitur("Logika", "AND", "A AND B (per bit)", () => two((a, b) => a & b)),
  fitur("Logika", "OR", "A OR B (per bit)", () => two((a, b) => a | b)),
  fitur("Logika", "XOR", "A XOR B (per bit)", () => two((a, b) => a ^ b)),
  fitur("Logika", "NOT", "NOT A = 255 - A", negatif),

  fitur("Intensitas", "Brightness", "g = f + b", kecerahan, ["Nilai b", -255, 255, 50]),
  fitur("Intensitas", "Contrast", "g = a(f - 128) + 128", kontras, ["Kontras (%)", 0, 300, 150]),
  fitur("Intensitas", "Negative", "g = 255 - f", negatif),

  fitur("Thresholding", "Global", "Satu nilai T untuk seluruh citra", keBiner, AMBANG),
  fitur("Thresholding", "Adaptive", "T = rata-rata tetangga - C", adaptive,
    ["Radius blok", 1, 40, 10], ["Konstanta C", -30, 30, 5]),

  fitur("Histogram", "Stretching", "g = (f - min) x 255 / (maks - min)", stretching),
  fitur("Histogram", "Matching", "CDF grayscale A dipetakan ke CDF grayscale B", matching),

  fitur("Geometri", "Translasi", "x' = x + tx, y' = y + ty", translasi,
    ["tx", -300, 300, 60], ["ty", -300, 300, 40]),
  fitur("Geometri", "Rotasi", "Putar θ terhadap pusat citra", rotasi, ["Sudut θ", -180, 180, 30]),
  fitur("Geometri", "Scaling", "x' = s·x (dari pusat)", scaling, ["Skala (%)", 10, 300, 150]),
  fitur("Geometri", "Flipping", "Cermin: 0 = horizontal, 1 = vertikal", flipping, ["Arah", 0, 1, 0]),

  fitur("Filter spasial", "Mean (low-pass)", "Rata-rata jendela n x n", meanFilter, ["Radius", 1, 5, 1]),
  fitur("Filter spasial", "High-pass sharpening", "Kernel [0 -k 0; -k 1+4k -k; 0 -k 0]", sharpening,
    ["Kekuatan k (x0,1)", 1, 30, 10]),

  fitur("Kompresi", "JPEG (lossy)", "DCT, kuantisasi, lalu pengkodean entropi", jpeg, KUALITAS),
  fitur("Kompresi", "DCT + Kuantisasi", "Blok 8x8: DCT, bagi tabel Q, bulatkan, balikkan", dct, KUALITAS),
  fitur("Kompresi", "RLE dan Huffman (lossless)", "RLE: (jumlah, nilai). Huffman: kode pendek untuk nilai sering", lossless),
];
