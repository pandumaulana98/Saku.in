import type { AIStrictness } from '@/types';
import { formatIDR, formatPercent } from '@/lib/format';

export interface FinancialSummarySnapshot {
  totalBalance: number;
  monthlyIncome: number;
  monthlyExpense: number;
  savingsRate: number;
  totalDebt: number;
  netWorth: number;
  dailySafeToSpend: number;
  healthScore: number;
  disciplineScore: number;
  topCategories: Array<{ name: string; amount: number; share: number }>;
  budgetAlerts: Array<{ category: string; usagePct: number; remaining: number }>;
  transactionCount: number;
  activeMode: string;
  totalSavings?: number;
  goalTargetTotal?: number;
  monthlyDebtInstallment?: number;
}

export interface StructuredRecommendation {
  finding: string;
  evidence: string;
  risk: string;
  recommendation: string;
  expectedImpact: string;
}

function tonePrefix(strictness: AIStrictness): string {
  switch (strictness) {
    case 'supportive':
      return 'Keren nih lu udah ngecek duit lu. ';
    case 'strict':
      return 'Gua ngomong apa adanya ya: ';
    case 'drill_sergeant':
      return 'Ayo fokus, liat duit lu sekarang: ';
    default:
      return 'Gua udah itungin duit lu nih: ';
  }
}

/**
 * Batas wajar maksimal per kategori.
 * null = tidak ada batasan (contoh: Kesehatan).
 */
export const CATEGORY_REASONABLE_LIMITS: Record<string, { type: 'daily' | 'monthly'; amount: number } | null> = {
  Makan: { type: 'daily', amount: 100_000 },
  Jajan: { type: 'daily', amount: 50_000 },
  Transport: { type: 'monthly', amount: 500_000 },
  Tagihan: { type: 'monthly', amount: 2_000_000 },
  Belanja: { type: 'monthly', amount: 500_000 },
  Liburan: { type: 'monthly', amount: 1_000_000 },
  Hiburan: { type: 'monthly', amount: 500_000 },
  Kesehatan: null,
  'Rumah / Kos': { type: 'monthly', amount: 5_000_000 },
};

export function getMonthlyReasonableLimit(categoryName: string, now = new Date()): number | null {
  const rule = CATEGORY_REASONABLE_LIMITS[categoryName];
  if (!rule) return null;
  if (rule.type === 'monthly') return rule.amount;
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return rule.amount * daysInMonth;
}

export function generateRulesRecommendations(summary: FinancialSummarySnapshot): StructuredRecommendation[] {
  if (summary.transactionCount < 2) {
    return [
      {
        finding: 'Catatan duit lu masih dikit banget nih.',
        evidence: `Baru ada ${summary.transactionCount} catatan yang masuk.`,
        risk: 'Kalau datanya belum lengkap, saran gua bisa kurang pas buat lu.',
        recommendation: 'Catet dulu 3–5 kali lu dapet duit atau jajan di menu Transaksi.',
        expectedImpact: 'Habis itu gua bisa langsung kasih tau jajan paling boros & batas aman harian lu.',
      },
    ];
  }

  const recs: StructuredRecommendation[] = [];

  if (summary.monthlyExpense > summary.monthlyIncome && summary.monthlyIncome > 0) {
    const deficit = summary.monthlyExpense - summary.monthlyIncome;
    recs.push({
      finding: 'Duit keluar lu lebih gede dari duit masuk bulan ini.',
      evidence: `Masuk ${formatIDR(summary.monthlyIncome)}, tapi keluarnya ${formatIDR(summary.monthlyExpense)} (kurang ${formatIDR(deficit)}).`,
      risk: 'Kalau terus gini, tabungan lu bakal kepake atau malah harus ngutang.',
      recommendation: 'Rem dulu jajan yang nggak wajib sampe bulan depan.',
      expectedImpact: `Bisa nutup kurangnya ${formatIDR(deficit)} biar dompet lu aman lagi.`,
    });
  }

  // Cek terhadap batas wajar maksimal per kategori
  for (const cat of summary.topCategories) {
    const limit = getMonthlyReasonableLimit(cat.name);
    if (limit === null) continue; // contoh: Kesehatan tanpa batasan
    const rule = CATEGORY_REASONABLE_LIMITS[cat.name];
    const limitLabel =
      rule?.type === 'daily'
        ? `${formatIDR(rule.amount)}/hari (${formatIDR(limit)}/bln)`
        : `${formatIDR(limit)}/bln`;

    if (cat.amount > limit) {
      const over = cat.amount - limit;
      recs.push({
        finding: `Pengeluaran kategori ${cat.name} udah lewat batas wajar.`,
        evidence: `Bulan ini udah abis ${formatIDR(cat.amount)}, padahal batas wajarnya ${limitLabel} (kelebihan ${formatIDR(over)}).`,
        risk: 'Kalau kebablasan di kategori ini, jatah kebutuhan lain & tabungan lu bakal keganggu.',
        recommendation: `Rem dulu pengeluaran kategori ${cat.name} sampe akhir bulan.`,
        expectedImpact: `Bisa nyelametin sekitar ${formatIDR(over)} biar duit lu tetep aman.`,
      });
    } else if (cat.amount >= limit * 0.85) {
      const left = limit - cat.amount;
      recs.push({
        finding: `Pengeluaran kategori ${cat.name} udah mepet batas wajar.`,
        evidence: `Udah kepake ${formatIDR(cat.amount)} dari batas wajar ${limitLabel} (sisa ${formatIDR(left)}).`,
        risk: 'Tinggal dikit lagi bakal lewat batas wajar bulan ini.',
        recommendation: `Atur pengeluaran kategori ${cat.name} biar nggak lewat ${formatIDR(left)} sampe ganti bulan.`,
        expectedImpact: 'Pengeluaran lu tetep wajar dan terkendali.',
      });
    }
  }

  for (const alert of summary.budgetAlerts.slice(0, 2)) {
    if (alert.usagePct >= 80) {
      recs.push({
        finding: `Jatah buat kategori ${alert.category} udah hampir habis.`,
        evidence: `Udah kepake ${formatPercent(alert.usagePct)}, sisa ${formatIDR(alert.remaining)} doang.`,
        risk: 'Kalau bablas, duit tabungan atau bayar tagihan lu bisa ikut kepake.',
        recommendation: `Stop dulu jajan di kategori ${alert.category} sampe ganti bulan/minggu.`,
        expectedImpact: 'Jatah duit lu tetep aman dan nggak bocor.',
      });
    }
  }

  // Insight khusus Tabungan
  const saved = summary.totalSavings ?? 0;
  const target = summary.goalTargetTotal ?? 0;
  if (target > 0) {
    const pct = Math.min(100, Math.round((saved / target) * 100));
    const left = Math.max(0, target - saved);
    recs.push({
      finding: `Tabungan lu udah terkumpul ${pct}% dari target.`,
      evidence: `Udah kekumpul ${formatIDR(saved)} dari total target ${formatIDR(target)} (kurang ${formatIDR(left)}).`,
      risk: pct < 30 ? 'Kalau nabungnya jarang-jarang, targetnya bakal lama tercapai.' : 'Tetep jaga konsistensi biar nggak kepake buat jajan.',
      recommendation: left > 0 ? 'Sisihin sedikit tiap dapet duit biar progresnya jalan terus.' : 'Target lu udah tembus, bisa bikin target baru!',
      expectedImpact: left > 0 ? 'Makin cepet nyampe target tanpa terasa berat.' : 'Duit lu makin aman buat masa depan.',
    });
  } else {
    recs.push({
      finding: 'Lu belum punya target tabungan nih.',
      evidence: 'Belum ada tabungan yang dicatet di menu Dompet → Tabungan.',
      risk: 'Tanpa target, duit sisa gampang banget kepake hal yang nggak penting.',
      recommendation: 'Bikin minimal 1 target tabungan (misal Dana Darurat) di menu Dompet.',
      expectedImpact: 'Nabung jadi lebih jelas tujuannya dan lebih semangat.',
    });
  }

  // Insight khusus Utang
  if (summary.totalDebt > 0) {
    const cicilan = summary.monthlyDebtInstallment ?? 0;
    const heavyDebt = summary.monthlyIncome > 0 && cicilan > summary.monthlyIncome * 0.35;
    recs.push({
      finding: heavyDebt ? 'Cicilan utang lu lumayan berat bulan ini.' : 'Lu masih punya sisa utang yang perlu dipantau.',
      evidence: `Total sisa utang ${formatIDR(summary.totalDebt)}${cicilan > 0 ? ` dengan cicilan ${formatIDR(cicilan)}/bln` : ''}.`,
      risk: heavyDebt ? 'Cicilan gede bikin ruang duit buat kebutuhan & nabung jadi sempit.' : 'Kalau telat bayar, beban utang bisa makin numpuk.',
      recommendation: 'Cek menu Utang buat atur urutan bayar (nominal terkecil dulu atau bunga tertinggi dulu).',
      expectedImpact: 'Utang beres lebih cepet dan kepala jadi lebih lega.',
    });
  } else {
    recs.push({
      finding: 'Mantap, lu lagi bebas utang!',
      evidence: 'Total sisa utang yang kecatet sekarang Rp0.',
      risk: 'Tetep hati-hati jangan sampai ngutang buat hal yang nggak perlu.',
      recommendation: 'Manfaatin momen bebas utang ini buat nebelin tabungan.',
      expectedImpact: 'Keuangan lu jauh lebih santai & aman.',
    });
  }

  if (recs.length === 0) {
    recs.push({
      finding: 'Duit lu bulan ini aman & masih di bawah batas wajar!',
      evidence: `Duit masuk ${formatIDR(summary.monthlyIncome)}, duit keluar ${formatIDR(summary.monthlyExpense)}.`,
      risk: 'Hati-hati aja, duit lebih kalau nggak dipisahin gampang kepake iseng.',
      recommendation: `Simpan sisanya ke tabungan, dan tahan jajan harian maksimal ${formatIDR(summary.dailySafeToSpend)}.`,
      expectedImpact: 'Tabungan lu makin tebel dan lu jadi lebih tenang.',
    });
  }

  return recs;
}

export interface DetailedInsightItem {
  label: string;
  text: string;
  tone: 'ok' | 'warn' | 'danger' | 'info';
}

export interface DetailedInsights {
  modeAdvice: string;
  expenses: DetailedInsightItem[];
  income: DetailedInsightItem[];
  savings: DetailedInsightItem[];
  debts: DetailedInsightItem[];
}

export function generateDetailedInsights(params: {
  activeMode: string;
  monthlyIncome: number;
  monthlyExpense: number;
  dailySafeToSpend: number;
  topCategories: Array<{ name: string; amount: number; share: number }>;
  goals: Array<{ id: string; name: string; target_amount: number; current_amount: number; monthly_contribution: number }>;
  debts: Array<{ id: string; creditor_name: string; remaining_amount: number; monthly_installment: number; annual_interest_rate: number }>;
  transactionCount: number;
}): DetailedInsights {
  const modeLabelMap: Record<string, string> = {
    balanced: 'Lu lagi pakai Mode Seimbang — pastikan duit masuk selalu lebih gede dari duit keluar dan jangan bolong nabung tiap bulan.',
    aggressive_saving: 'Lu lagi pakai Mode Nabung Ketat — potong semua jajan nggak penting sekarang juga, tahan ego biar tabungan cepet tebel.',
    debt_free: 'Lu lagi pakai Mode Bebas Utang — prioritas lu satu: beresin cicilan sampai lunas, tahan dulu gaya hidup yang nggak wajib.',
    survival: 'Lu lagi pakai Mode Bertahan — fokus cuma ke makan, transport, dan tagihan wajib. Jangan keluar duit buat hal iseng dulu.',
    goal_oriented: 'Lu lagi pakai Mode Kejar Target — tiap dapet duit, langsung sisihin ke target tabungan duluan sebelum kepake buat yang lain.',
  };

  // Pengaruh Mode Keuangan terhadap batas wajar & target sisa duit
  const limitMultiplierMap: Record<string, number> = {
    balanced: 1.0,
    aggressive_saving: 0.7,
    debt_free: 0.8,
    survival: 0.5,
    goal_oriented: 0.8,
  };
  const savingTargetPctMap: Record<string, number> = {
    balanced: 15,
    aggressive_saving: 35,
    debt_free: 20,
    survival: 5,
    goal_oriented: 30,
  };
  const multiplier = limitMultiplierMap[params.activeMode] ?? 1.0;
  const savingTargetPct = savingTargetPctMap[params.activeMode] ?? 15;

  // 1. Pengeluaran — berubah sesuai mode (batas wajar ikut ketat/longgar!)
  const expenses: DetailedInsightItem[] = [];
  if (params.topCategories.length === 0) {
    expenses.push({
      label: 'Pengeluaran',
      text: 'Lu belum nyatet pengeluaran sama sekali. Mulai catet dari hari ini biar keliatan duit lu bocor di mana, jangan cuma ngira-ngira.',
      tone: 'info',
    });
  } else {
    const overCats: string[] = [];
    const warnCats: string[] = [];
    const okCats: string[] = [];

    for (const cat of params.topCategories) {
      const baseLimit = getMonthlyReasonableLimit(cat.name);
      if (baseLimit === null) continue;
      const limit = Math.round(baseLimit * multiplier);
      if (cat.amount > limit) {
        overCats.push(`${cat.name} (kelebihan ${formatIDR(cat.amount - limit)})`);
      } else if (cat.amount >= limit * 0.8) {
        warnCats.push(`${cat.name} (sisa ${formatIDR(limit - cat.amount)})`);
      } else {
        okCats.push(cat.name);
      }
    }

    if (params.activeMode === 'survival' && overCats.length > 0) {
      expenses.push({
        label: 'Pengeluaran',
        text: `Di Mode Bertahan, ${overCats.join(', ')} udah terlalu gede. Stop total semua belanja yang bukan buat bertahan hidup sampai kondisi duit lu pulih.`,
        tone: 'danger',
      });
    } else if (params.activeMode === 'aggressive_saving' && overCats.length > 0) {
      expenses.push({
        label: 'Pengeluaran',
        text: `Di Mode Nabung Ketat, ${overCats.join(', ')} udah kelebihan. Potong sekarang biar tabungan lu beneran jalan.`,
        tone: 'danger',
      });
    } else if (overCats.length > 0) {
      expenses.push({
        label: 'Pengeluaran',
        text: `Rem sekarang juga buat ${overCats.join(', ')} karena udah kelebihan. Jangan ditambahin lagi sampai bulan depan kalau lu nggak mau dompet makin jebol.${warnCats.length > 0 ? ` Hati-hati juga sama ${warnCats.join(', ')} yang udah mepet.` : ''}`,
        tone: 'danger',
      });
    } else if (warnCats.length > 0) {
      expenses.push({
        label: 'Pengeluaran',
        text: `Pengeluaran lu di ${warnCats.join(', ')} udah hampir kelebihan. Kalau nggak ditahan mulai hari ini, bulan ini bakal kebablasan.${okCats.length > 0 ? ` Kategori lain (${okCats.join(', ')}) masih aman.` : ''}`,
        tone: 'warn',
      });
    } else {
      expenses.push({
        label: 'Pengeluaran',
        text: `Mantap, semua pengeluaran lu bulan ini masih aman dan nggak ada yang kelebihan. Jangan kendor sampai akhir bulan.`,
        tone: 'ok',
      });
    }
  }

  // 2. Pemasukan — berubah sesuai target sisa duit tiap mode
  const income: DetailedInsightItem[] = [];
  const sisa = params.monthlyIncome - params.monthlyExpense;
  if (params.monthlyIncome <= 0) {
    income.push({
      label: 'Pemasukan',
      text: 'Belum ada duit masuk yang lu catet bulan ini. Segera input biar gua bisa ngitung apakah penghasilan lu cukup buat hidup dan nabung.',
      tone: 'info',
    });
  } else if (sisa <= 0) {
    income.push({
      label: 'Pemasukan',
      text: `Duit masuk lu nggak cukup buat nutup pengeluaran bulan ini — lu lagi tekor ${formatIDR(Math.abs(sisa))}. Lu harus langsung pangkas pengeluaran nggak wajib dan serius cari penghasilan tambahan kayak freelance, lembur, atau jualan sampingan.`,
      tone: 'danger',
    });
  } else if (sisa < (params.monthlyIncome * savingTargetPct) / 100) {
    const gap = Math.round((params.monthlyIncome * savingTargetPct) / 100 - sisa);
    const modeFocus =
      params.activeMode === 'debt_free'
        ? 'biar utang lu lebih cepet kelar'
        : params.activeMode === 'aggressive_saving'
        ? `buat nyampe target Nabung Ketat (${savingTargetPct}%)`
        : params.activeMode === 'goal_oriented'
        ? `biar target tabungan lu nggak molor (${savingTargetPct}%)`
        : 'biar lu punya napas lega buat nabung';
    income.push({
      label: 'Pemasukan',
      text: `Sisa duit lu (${formatIDR(sisa)}) belum cukup buat mode ini — masih kurang sekitar ${formatIDR(gap)} ${modeFocus}. Cari penghasilan tambahan kayak freelance atau pangkas jajan sekarang.`,
      tone: 'warn',
    });
  } else {
    const actionText =
      params.activeMode === 'debt_free'
        ? 'Langsung lempar sisa duit ini buat nyicil utang lebih cepat.'
        : params.activeMode === 'goal_oriented'
        ? 'Langsung masukin sisa duit ini ke target tabungan utama lu.'
        : 'Jangan biarin duit ini nganggur — langsung pisahin ke tabungan.';
    income.push({
      label: 'Pemasukan',
      text: `Pemasukan lu udah memenuhi target mode ini dengan sisa ${formatIDR(sisa)}. ${actionText}`,
      tone: 'ok',
    });
  }

  // 3. Tabungan — disatukan dalam 1 kalimat rapi biar nggak double
  const savings: DetailedInsightItem[] = [];
  if (params.goals.length === 0) {
    savings.push({
      label: 'Tabungan',
      text: 'Lu belum punya satu pun target tabungan. Tanpa target yang jelas, duit sisa bakal habis buat hal nggak penting — bikin minimal satu tabungan hari ini di menu Dompet.',
      tone: 'warn',
    });
  } else {
    const done: string[] = [];
    const far: string[] = [];
    const mid: string[] = [];
    for (const g of params.goals) {
      const target = Number(g.target_amount) || 0;
      const cur = Number(g.current_amount) || 0;
      const left = Math.max(0, target - cur);
      const pct = target > 0 ? Math.min(100, Math.round((cur / target) * 100)) : 0;
      if (left <= 0) done.push(g.name);
      else if (pct < 25) far.push(`${g.name} (${pct}%, kurang ${formatIDR(left)})`);
      else mid.push(`${g.name} (${pct}%, kurang ${formatIDR(left)})`);
    }
    const parts: string[] = [];
    if (done.length > 0) parts.push(`${done.join(', ')} udah tembus 100%, mantap.`);
    if (far.length > 0) parts.push(`Fokus kejar ${far.join(' dan ')} karena masih jauh — kalau nggak mulai rutin sekarang, cuma bakal jadi wacana.`);
    if (mid.length > 0) parts.push(`Jaga konsistensi buat ${mid.join(' dan ')}, jangan kegoda ngambil duitnya sebelum beres.`);
    savings.push({
      label: 'Tabungan',
      text: parts.join(' '),
      tone: far.length > 0 ? 'warn' : done.length === params.goals.length ? 'ok' : 'info',
    });
  }

  // 4. Utang — kalimat tegas per cicilan
  const debts: DetailedInsightItem[] = [];
  const activeDebts = params.debts.filter((d) => Number(d.remaining_amount) > 0);
  if (activeDebts.length === 0) {
    debts.push({
      label: 'Utang',
      text: 'Lu lagi bebas utang dan itu posisi yang enak banget. Jangan dirusak dengan ngutang buat hal konsumtif.',
      tone: 'ok',
    });
  } else {
    for (const d of activeDebts) {
      const heavy = params.monthlyIncome > 0 && d.monthly_installment > params.monthlyIncome * 0.25;
      if (heavy) {
        debts.push({
          label: d.creditor_name,
          text: `Cicilan ${d.creditor_name} terlalu berat buat pemasukan lu sekarang. Prioritaskan lunasin ini duluan, tambah bayar ekstra tiap ada duit lebih, dan jangan nambah utang baru.`,
          tone: 'danger',
        });
      } else {
        debts.push({
          label: d.creditor_name,
          text: `Jangan sampai telat bayar ${d.creditor_name} (sisa ${formatIDR(d.remaining_amount)}). Kalau ada uang lebih bulan ini, lempar sebagian ke sini biar lebih cepet lunas dan nggak kepikiran.`,
          tone: 'warn',
        });
      }
    }
  }

  return {
    modeAdvice: modeLabelMap[params.activeMode] ?? modeLabelMap.balanced,
    expenses,
    income,
    savings,
    debts,
  };
}

export function answerWithRulesEngine(
  question: string,
  summary: FinancialSummarySnapshot,
  strictness: AIStrictness
): string {
  const q = question.toLowerCase();
  const prefix = tonePrefix(strictness);

  if (summary.transactionCount < 1 && summary.totalBalance === 0) {
    return `${prefix}Catatan duit lu masih kosong nih. Catet dulu satu kali jajan atau dapet duit di menu Transaksi, nanti gua bantu itungin!`;
  }

  if (q.includes('sehari') || q.includes('harian') || q.includes('safe')) {
    return [
      `${prefix}**Batas Jajan Aman Hari Ini**`,
      `• **Intinya:** Lu aman jajan maksimal **${formatIDR(summary.dailySafeToSpend)}** sehari.`,
      `• **Angkanya:** Saldo lu ${formatIDR(summary.totalBalance)}, udah gua sisihin buat tagihan, cicilan, sama tabungan.`,
      `• **Bahayanya:** Kalau lewat angka ini, duit nabung atau bayar tagihan lu bisa kepake.`,
      `• **Yang Perlu Lu Lakuin:** Inget angka ${formatIDR(summary.dailySafeToSpend)} buat patokan jajan tiap hari.`,
      `• **Efeknya:** Akhir bulan tetep ada sisa duit, nggak bokek.`,
    ].join('\n');
  }

  if (q.includes('kategori') || q.includes('boros') || q.includes('paling banyak') || q.includes('habis')) {
    const top = summary.topCategories.slice(0, 3);
    if (top.length === 0) {
      return `${prefix}Belum ada catatan duit keluar nih, jadi gua belum tau lu paling boros di mana.`;
    }
    const listText = top.map((c, i) => `  ${i + 1}. Kategori ${c.name}: ${formatIDR(c.amount)}`).join('\n');
    return [
      `${prefix}**Duit Lu Paling Banyak Ke Mana?**`,
      `• **Intinya:** Paling banyak lari ke **kategori ${top[0].name}**.`,
      `• **Angkanya:**\n${listText}`,
      `• **Bahayanya:** Kalau dibiarin, duit lu cepet abis sebelum gajian.`,
      `• **Yang Perlu Lu Lakuin:** Kurangin dikit di kategori ${top[0].name}, sekitar ${formatIDR(top[0].amount * 0.1)}.`,
      `• **Efeknya:** Lu punya tambahan ${formatIDR(top[0].amount * 0.1)} buat ditabung.`,
    ].join('\n');
  }

  if (q.includes('utang') || q.includes('cicilan') || q.includes('lunas')) {
    if (summary.totalDebt <= 0) {
      return `${prefix}Mantap, lu lagi nggak punya utang! Fokus nabung aja biar makin tenang.`;
    }
    return [
      `${prefix}**Cara Biar Utang Cepet Kelar**`,
      `• **Intinya:** Sisa utang lu sekarang **${formatIDR(summary.totalDebt)}**.`,
      `• **Angkanya:** Duit masuk ${formatIDR(summary.monthlyIncome)}, duit keluar ${formatIDR(summary.monthlyExpense)}.`,
      `• **Bahayanya:** Kalau bayarnya cuma segitu-gitu aja, utangnya lama kelarnya.`,
      `• **Yang Perlu Lu Lakuin:** Buka menu **Rencana → Utang**, pilih mau lunasin yang paling kecil dulu atau yang bunganya paling gede.`,
      `• **Efeknya:** Utang kelar lebih cepet dan beban lu berkurang.`,
    ].join('\n');
  }

  const rec = generateRulesRecommendations(summary)[0];
  return [
    `${prefix}**Ringkasan Duit Lu Sekarang**`,
    `• **Intinya:** ${rec.finding}`,
    `• **Angkanya:** Saldo ${formatIDR(summary.totalBalance)} · Masuk ${formatIDR(summary.monthlyIncome)} · Keluar ${formatIDR(summary.monthlyExpense)} · Utang ${formatIDR(summary.totalDebt)}.`,
    `• **Bahayanya:** ${rec.risk}`,
    `• **Yang Perlu Lu Lakuin:** ${rec.recommendation}`,
    `• **Efeknya:** ${rec.expectedImpact}`,
  ].join('\n');
}
