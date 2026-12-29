import type {
  Account,
  Budget,
  Debt,
  FinancialModeConfig,
  PeriodPreset,
  RecurringTransaction,
  SavingsGoal,
  Transaction,
} from '@/types';

/**
 * SAKU.IN — DETERMINISTIC FINANCIAL CALCULATION ENGINE
 * Seluruh kalkulasi saldo, rasio, budget, debt payoff, goal feasibility,
 * daily safe-to-spend, dan skor kesehatan keuangan dilakukan di modul ini.
 * LLM TIDAK PERNAH menghitung angka finansial sendiri.
 */

export function getAccountBalance(account: Account, transactions: Transaction[]): number {
  let balance = Number(account.initial_balance) || 0;
  for (const tx of transactions) {
    const amount = Number(tx.amount) || 0;
    if (tx.type === 'income' && tx.account_id === account.id) {
      balance += amount;
    } else if (tx.type === 'expense' && tx.account_id === account.id) {
      balance -= amount;
    } else if (tx.type === 'transfer') {
      if (tx.account_id === account.id) balance -= amount;
      if (tx.to_account_id === account.id) balance += amount;
    }
  }
  return balance;
}

export function getAccountBalancesMap(accounts: Account[], transactions: Transaction[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const acc of accounts) {
    map[acc.id] = Number(acc.initial_balance) || 0;
  }
  for (const tx of transactions) {
    const amount = Number(tx.amount) || 0;
    if (tx.type === 'income' && map[tx.account_id] !== undefined) {
      map[tx.account_id] += amount;
    } else if (tx.type === 'expense' && map[tx.account_id] !== undefined) {
      map[tx.account_id] -= amount;
    } else if (tx.type === 'transfer') {
      if (map[tx.account_id] !== undefined) map[tx.account_id] -= amount;
      if (tx.to_account_id && map[tx.to_account_id] !== undefined) map[tx.to_account_id] += amount;
    }
  }
  return map;
}

export function getDateRangeFromPreset(
  preset: PeriodPreset,
  customStart?: string,
  customEnd?: string,
  now = new Date()
): { start: string; end: string } {
  const pad = (n: number) => String(n).padStart(2, '0');
  const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  if (preset === 'custom' && customStart && customEnd) {
    return { start: customStart, end: customEnd };
  }
  if (preset === 'this_week') {
    const day = now.getDay();
    const diff = day === 0 ? 6 : day - 1;
    const start = new Date(now);
    start.setDate(now.getDate() - diff);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return { start: fmt(start), end: fmt(end) };
  }
  if (preset === '3m') {
    const start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { start: fmt(start), end: fmt(end) };
  }
  if (preset === '6m') {
    const start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { start: fmt(start), end: fmt(end) };
  }
  if (preset === 'this_year') {
    return { start: `${now.getFullYear()}-01-01`, end: `${now.getFullYear()}-12-31` };
  }
  // default: this_month
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return { start: fmt(start), end: fmt(end) };
}

export function filterTransactionsByRange(transactions: Transaction[], start: string, end: string): Transaction[] {
  return transactions.filter((t) => t.transaction_date >= start && t.transaction_date <= end);
}

/** Transfer antar akun TIDAK dihitung sebagai income atau expense. */
export function calculatePeriodTotals(transactions: Transaction[]) {
  let income = 0;
  let expense = 0;
  for (const tx of transactions) {
    if (tx.type === 'income') income += Number(tx.amount) || 0;
    else if (tx.type === 'expense') expense += Number(tx.amount) || 0;
  }
  const cashFlow = income - expense;
  const savingsRate = income > 0 ? Math.max(-100, Math.min(100, (cashFlow / income) * 100)) : 0;
  return { income, expense, cashFlow, savingsRate };
}

export function getExpenseByCategory(transactions: Transaction[]) {
  const map = new Map<string, number>();
  let total = 0;
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const amt = Number(tx.amount) || 0;
    map.set(tx.category_name || 'Lainnya', (map.get(tx.category_name || 'Lainnya') ?? 0) + amt);
    total += amt;
  }
  return Array.from(map.entries())
    .map(([name, amount]) => ({
      name,
      amount,
      share: total > 0 ? (amount / total) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export interface BudgetStatus {
  budget: Budget;
  spent: number;
  remaining: number;
  usagePct: number;
  projectedEndSpend: number;
  status: 'safe' | 'warning' | 'exceeded';
}

export function evaluateBudget(budget: Budget, transactions: Transaction[], today = new Date()): BudgetStatus {
  const spent = transactions
    .filter(
      (t) =>
        t.type === 'expense' &&
        t.category_name.toLowerCase() === budget.category_name.toLowerCase() &&
        t.transaction_date >= budget.start_date &&
        t.transaction_date <= budget.end_date
    )
    .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);

  const limit = Number(budget.amount_limit) || 0;
  const remaining = limit - spent;
  const usagePct = limit > 0 ? (spent / limit) * 100 : 0;

  const startMs = new Date(`${budget.start_date}T00:00:00`).getTime();
  const endMs = new Date(`${budget.end_date}T00:00:00`).getTime();
  const totalDays = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);
  const elapsedDays = Math.max(1, Math.min(totalDays, Math.round((today.getTime() - startMs) / 86400000) + 1));
  const projectedEndSpend = (spent / elapsedDays) * totalDays;

  const status: BudgetStatus['status'] = usagePct >= 100 ? 'exceeded' : usagePct >= 80 ? 'warning' : 'safe';
  return { budget, spent, remaining, usagePct, projectedEndSpend, status };
}

export function calculateDailySafeToSpend(params: {
  availableBalance: number;
  upcomingBills: RecurringTransaction[];
  debts: Debt[];
  goals: SavingsGoal[];
  monthlyEssentialReserve: number;
  today?: Date;
}) {
  const today = params.today ?? new Date();
  const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  const daysRemaining = Math.max(1, endOfMonth.getDate() - today.getDate() + 1);

  const billsDue = params.upcomingBills
    .filter((b) => b.is_active && b.type === 'expense' && b.is_bill)
    .reduce((acc, b) => acc + (Number(b.amount) || 0), 0);

  const mandatoryDebt = params.debts
    .filter((d) => Number(d.remaining_amount) > 0)
    .reduce((acc, d) => acc + (Number(d.monthly_installment) || 0), 0);

  const targetSavings = params.goals.reduce((acc, g) => acc + (Number(g.monthly_contribution) || 0), 0);

  const reservedTotal = billsDue + mandatoryDebt + targetSavings + Math.max(0, params.monthlyEssentialReserve);
  const freePool = params.availableBalance - reservedTotal;
  const dailySafe = Math.max(0, freePool / daysRemaining);

  return {
    availableBalance: params.availableBalance,
    billsDue,
    mandatoryDebt,
    targetSavings,
    essentialReserve: Math.max(0, params.monthlyEssentialReserve),
    reservedTotal,
    freePool,
    daysRemaining,
    dailySafe,
  };
}

export interface DebtPayoffResult {
  strategy: 'snowball' | 'avalanche';
  monthsToPayoff: number | null; // null if cannot finish within 600 months (payment <= interest)
  totalInterestPaid: number;
  totalPaid: number;
  order: string[];
}

export function simulateDebtPayoff(
  debts: Debt[],
  strategy: 'snowball' | 'avalanche',
  extraMonthlyPayment = 0
): DebtPayoffResult {
  const active = debts
    .filter((d) => Number(d.remaining_amount) > 0)
    .map((d) => ({
      id: d.id,
      name: d.creditor_name,
      balance: Number(d.remaining_amount),
      monthlyRate: (Number(d.annual_interest_rate) || 0) / 100 / 12,
      minPayment: Math.max(0, Number(d.monthly_installment) || 0),
    }));

  if (active.length === 0) {
    return { strategy, monthsToPayoff: 0, totalInterestPaid: 0, totalPaid: 0, order: [] };
  }

  const ordered = [...active].sort((a, b) =>
    strategy === 'snowball' ? a.balance - b.balance : b.monthlyRate - a.monthlyRate
  );
  const order = ordered.map((d) => d.name);

  let months = 0;
  let totalInterest = 0;
  let totalPaid = 0;
  const maxMonths = 600;

  while (ordered.some((d) => d.balance > 0.01) && months < maxMonths) {
    months += 1;
    let extra = Math.max(0, extraMonthlyPayment);

    for (const d of ordered) {
      if (d.balance <= 0.01) continue;
      const interest = d.balance * d.monthlyRate;
      d.balance += interest;
      totalInterest += interest;

      const pay = Math.min(d.balance, d.minPayment);
      d.balance -= pay;
      totalPaid += pay;
    }

    for (const d of ordered) {
      if (extra <= 0 || d.balance <= 0.01) continue;
      const pay = Math.min(d.balance, extra);
      d.balance -= pay;
      extra -= pay;
      totalPaid += pay;
    }
  }

  return {
    strategy,
    monthsToPayoff: ordered.some((d) => d.balance > 0.01) ? null : months,
    totalInterestPaid: Math.round(totalInterest),
    totalPaid: Math.round(totalPaid),
    order,
  };
}

export interface GoalEvaluation {
  goal: SavingsGoal;
  remaining: number;
  progressPct: number;
  monthsUntilDeadline: number | null;
  requiredMonthly: number | null;
  estimatedMonthsAtCurrent: number | null;
  feasibility: 'achieved' | 'on_track' | 'at_risk' | 'unrealistic' | 'no_deadline';
  gapMonthly: number;
}

export function evaluateGoal(goal: SavingsGoal, monthlyCashFlow: number, today = new Date()): GoalEvaluation {
  const target = Number(goal.target_amount) || 0;
  const current = Number(goal.current_amount) || 0;
  const remaining = Math.max(0, target - current);
  const progressPct = target > 0 ? Math.min(100, (current / target) * 100) : 0;

  if (remaining <= 0) {
    return {
      goal,
      remaining: 0,
      progressPct: 100,
      monthsUntilDeadline: 0,
      requiredMonthly: 0,
      estimatedMonthsAtCurrent: 0,
      feasibility: 'achieved',
      gapMonthly: 0,
    };
  }

  const contrib = Number(goal.monthly_contribution) || 0;
  const estimatedMonthsAtCurrent = contrib > 0 ? Math.ceil(remaining / contrib) : null;

  if (!goal.deadline) {
    return {
      goal,
      remaining,
      progressPct,
      monthsUntilDeadline: null,
      requiredMonthly: null,
      estimatedMonthsAtCurrent,
      feasibility: 'no_deadline',
      gapMonthly: 0,
    };
  }

  const deadlineDate = new Date(`${goal.deadline}T00:00:00`);
  const diffDays = (deadlineDate.getTime() - today.getTime()) / 86400000;
  const monthsUntilDeadline = Math.max(1, Math.ceil(diffDays / 30));
  const requiredMonthly = Math.ceil(remaining / monthsUntilDeadline);
  const gapMonthly = requiredMonthly - contrib;

  let feasibility: GoalEvaluation['feasibility'] = 'on_track';
  if (diffDays <= 0 && remaining > 0) {
    feasibility = 'unrealistic';
  } else if (monthlyCashFlow > 0 && requiredMonthly > monthlyCashFlow * 0.9) {
    feasibility = 'unrealistic';
  } else if (contrib < requiredMonthly) {
    feasibility = 'at_risk';
  }

  return {
    goal,
    remaining,
    progressPct,
    monthsUntilDeadline,
    requiredMonthly,
    estimatedMonthsAtCurrent,
    feasibility,
    gapMonthly,
  };
}

export interface ScoreBreakdown {
  total: number;
  indicators: Array<{ key: string; label: string; score: number; weight: number; note: string }>;
  strengths: string[];
  weaknesses: string[];
}

/**
 * FINANCIAL HEALTH SCORE (0–100)
 * Formula transparan berbasis PERILAKU & RASIO, BUKAN besarnya pendapatan/kekayaan.
 */
export function calculateFinancialHealthScore(params: {
  income: number;
  expense: number;
  totalDebt: number;
  monthlyDebtInstallment: number;
  emergencyFundBalance: number;
  budgetStatuses: BudgetStatus[];
  hasTransactions: boolean;
}): ScoreBreakdown {
  if (!params.hasTransactions && params.income === 0 && params.expense === 0) {
    return {
      total: 0,
      indicators: [
        { key: 'cashflow', label: 'Cash Flow', score: 0, weight: 25, note: 'Belum ada data transaksi.' },
        { key: 'savings', label: 'Savings Rate', score: 0, weight: 20, note: 'Belum ada data pemasukan.' },
        { key: 'debt', label: 'Beban Utang', score: 100, weight: 20, note: 'Tidak ada utang tercatat.' },
        { key: 'emergency', label: 'Dana Darurat', score: 0, weight: 15, note: 'Belum ada estimasi pengeluaran.' },
        { key: 'budget', label: 'Disiplin Budget', score: 0, weight: 20, note: 'Belum ada anggaran aktif.' },
      ],
      strengths: [],
      weaknesses: ['Data keuangan belum cukup untuk menilai skor kesehatan secara akurat.'],
    };
  }

  const cashFlow = params.income - params.expense;
  const savingsRate = params.income > 0 ? (cashFlow / params.income) * 100 : 0;

  const cashflowScore = cashFlow > 0 ? Math.min(100, 65 + Math.min(35, savingsRate * 1.2)) : cashFlow === 0 ? 45 : 20;
  const savingsScore = savingsRate >= 20 ? 100 : savingsRate >= 10 ? 75 : savingsRate > 0 ? 50 : 15;

  const debtRatio = params.income > 0 ? (params.monthlyDebtInstallment / params.income) * 100 : params.totalDebt > 0 ? 100 : 0;
  const debtScore =
    params.totalDebt === 0 ? 100 : debtRatio <= 20 ? 85 : debtRatio <= 30 ? 70 : debtRatio <= 40 ? 45 : 20;

  const targetEmergency = params.expense > 0 ? params.expense * 6 : 0;
  const emergencyScore =
    targetEmergency > 0 ? Math.min(100, Math.round((params.emergencyFundBalance / targetEmergency) * 100)) : 50;

  const budgetScore =
    params.budgetStatuses.length === 0
      ? 60
      : Math.round(
          params.budgetStatuses.reduce((acc, b) => {
            if (b.usagePct <= 85) return acc + 100;
            if (b.usagePct <= 100) return acc + 75;
            return acc + Math.max(0, 100 - (b.usagePct - 100) * 2);
          }, 0) / params.budgetStatuses.length
        );

  const indicators = [
    { key: 'cashflow', label: 'Cash Flow', score: Math.round(cashflowScore), weight: 25, note: cashFlow >= 0 ? 'Arus kas positif.' : 'Pengeluaran melebihi pemasukan.' },
    { key: 'savings', label: 'Savings Rate', score: Math.round(savingsScore), weight: 20, note: `${savingsRate.toFixed(1)}% dari pemasukan.` },
    { key: 'debt', label: 'Beban Utang', score: Math.round(debtScore), weight: 20, note: params.totalDebt === 0 ? 'Bebas utang.' : `Cicilan ${debtRatio.toFixed(1)}% dari pemasukan.` },
    { key: 'emergency', label: 'Dana Darurat', score: Math.round(emergencyScore), weight: 15, note: targetEmergency > 0 ? `${(params.emergencyFundBalance / Math.max(1, params.expense)).toFixed(1)} bulan pengeluaran.` : 'Belum ada patokan pengeluaran.' },
    { key: 'budget', label: 'Disiplin Budget', score: Math.round(budgetScore), weight: 20, note: params.budgetStatuses.length ? `${params.budgetStatuses.filter((b) => b.status !== 'exceeded').length}/${params.budgetStatuses.length} anggaran terjaga.` : 'Belum ada budget aktif.' },
  ];

  const total = Math.round(indicators.reduce((acc, i) => acc + (i.score * i.weight) / 100, 0));
  const strengths = indicators.filter((i) => i.score >= 75).map((i) => `${i.label} (${i.score}/100)`);
  const weaknesses = indicators.filter((i) => i.score < 60).map((i) => `${i.label} (${i.score}/100) — ${i.note}`);

  return { total, indicators, strengths, weaknesses };
}

/**
 * FINANCIAL DISCIPLINE SCORE (0–100)
 * Mengukur konsistensi perilaku, bukan nominal kekayaan.
 */
export function calculateDisciplineScore(params: {
  transactionsThisMonth: Transaction[];
  budgetStatuses: BudgetStatus[];
  goals: SavingsGoal[];
  savingsRate: number;
}): number {
  const uniqueDays = new Set(params.transactionsThisMonth.map((t) => t.transaction_date)).size;
  const consistencyScore = Math.min(100, uniqueDays * 10);

  const budgetScore =
    params.budgetStatuses.length === 0
      ? 50
      : (params.budgetStatuses.filter((b) => b.status !== 'exceeded').length / params.budgetStatuses.length) * 100;

  const savingConsistency = params.savingsRate >= 15 ? 100 : params.savingsRate > 0 ? 70 : 25;

  const activeGoalsWithContrib = params.goals.filter((g) => Number(g.monthly_contribution) > 0).length;
  const goalScore = params.goals.length === 0 ? 60 : Math.min(100, (activeGoalsWithContrib / params.goals.length) * 100);

  return Math.round(consistencyScore * 0.3 + budgetScore * 0.3 + savingConsistency * 0.25 + goalScore * 0.15);
}

export function evaluateModeFeasibility(mode: FinancialModeConfig, income: number, expense: number, totalDebt: number) {
  const targetSaveAmount = income > 0 ? (income * mode.target_saving_rate) / 100 : 0;
  const currentCashFlow = income - expense;
  const warnings: string[] = [];

  if (income <= 0) {
    return { feasible: false, warnings: ['Data pemasukan belum tersedia untuk mengevaluasi kelayakan mode ini.'] };
  }
  if (mode.target_saving_rate > 60) {
    warnings.push(`Target saving rate ${mode.target_saving_rate}% sangat agresif. Pastikan kebutuhan dasar tetap terpenuhi.`);
  }
  if (targetSaveAmount > Math.max(0, currentCashFlow) && currentCashFlow >= 0) {
    warnings.push(
      `Arus kas saat ini belum cukup untuk menabung ${mode.target_saving_rate}% per bulan tanpa mengurangi pengeluaran.`
    );
  }
  if (currentCashFlow < 0) {
    warnings.push('Arus kas sedang negatif. Pertimbangkan beralih sementara ke Survival Mode.');
  }
  if (mode.active_mode === 'debt_free' && totalDebt === 0) {
    warnings.push('Tidak ada utang aktif tercatat. Kamu bisa beralih ke Balanced atau Goal-Oriented Mode.');
  }

  return { feasible: warnings.length === 0, warnings };
}

export function runWhatIfSimulation(params: {
  baseIncome: number;
  baseExpense: number;
  incomeDelta: number;
  expenseDelta: number;
  extraDebtPayment: number;
  monthlySavingTarget: number;
  debts: Debt[];
  goalRemaining: number;
}) {
  const newIncome = Math.max(0, params.baseIncome + params.incomeDelta);
  const newExpense = Math.max(0, params.baseExpense - params.expenseDelta);
  const baseCashFlow = params.baseIncome - params.baseExpense;
  const newCashFlow = newIncome - newExpense - params.extraDebtPayment;
  const baseSavingsRate = params.baseIncome > 0 ? (baseCashFlow / params.baseIncome) * 100 : 0;
  const newSavingsRate = newIncome > 0 ? (newCashFlow / newIncome) * 100 : 0;

  const baseDebtSim = simulateDebtPayoff(params.debts, 'avalanche', 0);
  const newDebtSim = simulateDebtPayoff(params.debts, 'avalanche', params.extraDebtPayment);

  const monthsToGoal =
    params.monthlySavingTarget > 0 && params.goalRemaining > 0
      ? Math.ceil(params.goalRemaining / params.monthlySavingTarget)
      : null;

  const risks: string[] = [];
  if (newCashFlow < 0) risks.push('Arus kas hasil simulasi negatif. Skenario ini tidak berkelanjutan.');
  if (newSavingsRate < 5 && newCashFlow >= 0) risks.push('Sisa margin tabungan sangat tipis (<5%).');
  if (params.monthlySavingTarget > newCashFlow && newCashFlow >= 0) {
    risks.push('Target tabungan melebihi cash flow tersedia setelah simulasi.');
  }

  return {
    newIncome,
    newExpense,
    baseCashFlow,
    newCashFlow,
    cashFlowChange: newCashFlow - baseCashFlow,
    baseSavingsRate,
    newSavingsRate,
    baseDebtMonths: baseDebtSim.monthsToPayoff,
    newDebtMonths: newDebtSim.monthsToPayoff,
    interestSaved: Math.max(0, baseDebtSim.totalInterestPaid - newDebtSim.totalInterestPaid),
    monthsToGoal,
    risks,
  };
}
