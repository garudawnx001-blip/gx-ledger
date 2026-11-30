// Small shared helpers: formatting, dates, ids, escaping.

export const uid = (p = '') =>
  p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 });

/** ₹ 1,24,80,000 style. */
export const money = (v, opts = {}) => {
  const n = num(v);
  const s = (opts.decimals ? inr2 : inr).format(Math.abs(n));
  return (n < 0 ? '-' : '') + '₹' + (opts.space ? ' ' : '') + s;
};

/** Compact: ₹1.24 Cr, ₹57.5 L, ₹45 K */
export const moneyShort = (v) => {
  const n = num(v), a = Math.abs(n), sign = n < 0 ? '-' : '';
  if (a >= 1e7) return sign + '₹' + (a / 1e7).toFixed(2).replace(/\.?0+$/, '') + ' Cr';
  if (a >= 1e5) return sign + '₹' + (a / 1e5).toFixed(2).replace(/\.?0+$/, '') + ' L';
  if (a >= 1e3) return sign + '₹' + (a / 1e3).toFixed(1).replace(/\.0$/, '') + ' K';
  return sign + '₹' + a.toFixed(0);
};

export const pct = (v) => (Number.isFinite(v) ? (v >= 0 ? '+' : '') + v.toFixed(1) + '%' : '—');

// ---------- dates ----------
export const today = () => isoDate(new Date());
export const isoDate = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtDate = (s) => {
  if (!s) return '';
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  if (!y) return s;
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
export const monthKey = (s) => String(s || '').slice(0, 7);
export const monthLabel = (k) => {
  const [y, m] = k.split('-').map(Number);
  return `${MONTHS[m - 1]} ${String(y).slice(2)}`;
};
export const addDays = (s, n) => {
  const d = new Date(s + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return isoDate(d);
};
export const addMonths = (s, n) => {
  const d = new Date(s + 'T00:00:00');
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return isoDate(d);
};
export const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

/** Indian financial year: Apr–Mar. fyOf('2026-11-30') -> '2026-27' */
export const fyOf = (s) => {
  const d = new Date(s || Date.now());
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${y}-${String(y + 1).slice(2)}`;
};
export const fyRange = (fy) => {
  const y = parseInt(fy, 10);
  return { from: `${y}-04-01`, to: `${y + 1}-03-31` };
};
export const fyMonths = (fy) => {
  const y = parseInt(fy, 10);
  return Array.from({ length: 12 }, (_, i) => {
    const m = (3 + i) % 12, yy = y + (3 + i >= 12 ? 1 : 0);
    return `${yy}-${String(m + 1).padStart(2, '0')}`;
  });
};
export const inRange = (d, from, to) => (!from || d >= from) && (!to || d <= to);

// ---------- amount in words (Indian system) ----------
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const two = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''));
const three = (n) => (n >= 100 ? ONES[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + two(n % 100) : '') : two(n));
function intWords(n) {
  if (n === 0) return 'Zero';
  const parts = [];
  const cr = Math.floor(n / 1e7); n %= 1e7;
  const lk = Math.floor(n / 1e5); n %= 1e5;
  const th = Math.floor(n / 1e3); n %= 1e3;
  if (cr) parts.push(intWords(cr) + ' Crore');
  if (lk) parts.push(two(lk) + ' Lakh');
  if (th) parts.push(two(th) + ' Thousand');
  if (n) parts.push(three(n));
  return parts.join(' ');
}
export const amountInWords = (v) => {
  const n = Math.abs(num(v));
  const rupees = Math.floor(n), paise = Math.round((n - rupees) * 100);
  return 'Rupees ' + intWords(rupees) + (paise ? ' and ' + two(paise) + ' Paise' : '') + ' Only';
};

export const sum = (arr, f = (x) => x) => arr.reduce((a, x) => a + num(f(x)), 0);
export const groupBy = (arr, f) => arr.reduce((m, x) => ((m[f(x)] ||= []).push(x), m), {});
export const debounce = (fn, ms = 250) => {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
};
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(-2).map((w) => w[0]).join('').toUpperCase();

/** Shrink an uploaded image to a small data URL so it fits in a Sheet cell. */
export function fileToDataUrl(file, maxSize = 220, type = 'image/png') {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = reject;
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, maxSize / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s);
        c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL(type, 0.85));
      };
      img.onerror = reject;
      img.src = r.result;
    };
    r.readAsDataURL(file);
  });
}
export const fileToBase64 = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = reject;
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.readAsDataURL(file);
  });
