import type { TransactionType } from '@/types';

export interface ParsedTransactionDraft {
  name: string;
  amount: number;
  categoryName: string;
  paymentMethod: string;
  type: TransactionType;
  confidence: 'high' | 'medium' | 'low';
}

const CATEGORY_KEYWORDS: Array<{ category: string; type: TransactionType; words: string[] }> = [
  { category: 'Gaji', type: 'income', words: ['gaji', 'salary', 'payroll', 'upah'] },
  { category: 'Freelance', type: 'income', words: ['freelance', 'proyek', 'project', 'fee', 'komisi'] },
  { category: 'Bonus', type: 'income', words: ['bonus', 'thr', 'insentif', 'cashback'] },
  { category: 'Makanan', type: 'expense', words: ['makan', 'kopi', 'coffee', 'sarapan', 'siang', 'malam', 'bakso', 'mie', 'nasi', 'jajan', 'minum', 'snack', 'restoran', 'cafe'] },
  { category: 'Transportasi', type: 'expense', words: ['bensin', 'pertamax', 'pertalite', 'grab', 'gojek', 'ojol', 'parkir', 'tol', 'mrt', 'krl', 'busway', 'uber', 'maxim'] },
  { category: 'Tagihan', type: 'expense', words: ['listrik', 'pln', 'air', 'pdam', 'internet', 'wifi', 'indihome', 'pulsa', 'paket', 'kuota', 'bpjs', 'tagihan'] },
  { category: 'Tempat Tinggal', type: 'expense', words: ['kos', 'kost', 'sewa', 'kontrakan', 'cicilan rumah', 'kpr'] },
  { category: 'Kesehatan', type: 'expense', words: ['obat', 'apotek', 'dokter', 'rumah sakit', 'klinik', 'vitamin', 'gym'] },
  { category: 'Hiburan', type: 'expense', words: ['nonton', 'bioskop', 'netflix', 'spotify', 'game', 'konser', 'liburan', 'hotel'] },
  { category: 'Belanja', type: 'expense', words: ['belanja', 'shopee', 'tokopedia', 'lazada', 'baju', 'sepatu', 'alfamart', 'indomaret', 'supermarket'] },
  { category: 'Pendidikan', type: 'expense', words: ['kursus', 'buku', 'kuliah', 'spp', 'kelas', 'seminar'] },
];

const PAYMENT_KEYWORDS: Array<{ label: string; words: string[] }> = [
  { label: 'Cash', words: ['cash', 'tunai', 'kontan'] },
  { label: 'GoPay', words: ['gopay'] },
  { label: 'OVO', words: ['ovo'] },
  { label: 'DANA', words: ['dana'] },
  { label: 'ShopeePay', words: ['shopeepay', 'spay'] },
  { label: 'QRIS', words: ['qris'] },
  { label: 'BCA', words: ['bca'] },
  { label: 'Mandiri', words: ['mandiri'] },
  { label: 'BNI', words: ['bni'] },
  { label: 'BRI', words: ['bri'] },
  { label: 'Kartu Kredit', words: ['kredit', 'cc'] },
];

/**
 * Parser bahasa natural lokal (Indonesia) untuk Smart Transaction Input.
 * Contoh: "Makan siang 35 ribu pakai cash" -> { name: "Makan siang", amount: 35000, categoryName: "Makanan", paymentMethod: "Cash", type: "expense" }
 */
export function parseNaturalTransaction(raw: string): ParsedTransactionDraft | null {
  const text = raw.trim();
  if (!text) return null;
  const lower = text.toLowerCase();

  // Extract amount: supports "35 ribu", "35rb", "1.5 juta", "2,5 jt", "35000", "Rp 50.000"
  let amount = 0;
  let amountMatchStr = '';

  const jtMatch = lower.match(/(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(?:juta|jt)\b/);
  const rbMatch = lower.match(/(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(?:ribu|rb|k)\b/);
  const numMatch = lower.match(/(?:rp\.?\s*)?(\d{1,3}(?:\.\d{3})+|\d{4,})\b/);

  if (jtMatch) {
    amount = Math.round(parseFloat(jtMatch[1].replace(',', '.')) * 1_000_000);
    amountMatchStr = jtMatch[0];
  } else if (rbMatch) {
    amount = Math.round(parseFloat(rbMatch[1].replace(',', '.')) * 1_000);
    amountMatchStr = rbMatch[0];
  } else if (numMatch) {
    amount = parseInt(numMatch[1].replace(/\./g, ''), 10);
    amountMatchStr = numMatch[0];
  }

  if (!amount || amount <= 0) return null;

  let paymentMethod = 'Cash';
  let paymentFound = false;
  for (const p of PAYMENT_KEYWORDS) {
    if (p.words.some((w) => new RegExp(`\\b${w}\\b`, 'i').test(lower))) {
      paymentMethod = p.label;
      paymentFound = true;
      break;
    }
  }

  let categoryName = 'Lainnya';
  let type: TransactionType = 'expense';
  let categoryFound = false;
  for (const c of CATEGORY_KEYWORDS) {
    if (c.words.some((w) => lower.includes(w))) {
      categoryName = c.category;
      type = c.type;
      categoryFound = true;
      break;
    }
  }

  // Clean up transaction name
  let cleanName = text
    .replace(new RegExp(amountMatchStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '')
    .replace(/\b(pakai|pake|dengan|via|dari|ke|sebesar|rp\.?)\b/gi, '')
    .replace(new RegExp(`\\b${paymentMethod}\\b`, 'gi'), '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[-–,.\s]+|[-–,.\s]+$/g, '')
    .trim();

  if (!cleanName) cleanName = categoryName;
  cleanName = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);

  const confidence: ParsedTransactionDraft['confidence'] =
    categoryFound && paymentFound ? 'high' : categoryFound || paymentFound ? 'medium' : 'low';

  return {
    name: cleanName,
    amount,
    categoryName,
    paymentMethod,
    type,
    confidence,
  };
}
