import { describe, expect, it } from 'vitest';
import {
  calculateDailySafeToSpend,
  calculateFinancialHealthScore,
  calculatePeriodTotals,
  evaluateBudget,
  evaluateGoal,
  getAccountBalance,
  runWhatIfSimulation,
  simulateDebtPayoff,
} from './index';
import { parseNaturalTransaction } from './smart-input';
import type { Account, Budget, Debt, SavingsGoal, Transaction } from '@/types';

const mockAccountA: Account = {
  id: 'acc-a',
  user_id: 'u1',
  name: 'BCA',
  type: 'bank',
  initial_balance: 1_000_000,
  color: '#6366f1',
  icon: 'wallet',
  is_archived: false,
  created_at: '2026-01-01',
};

const mockAccountB: Account = {
  id: 'acc-b',
  user_id: 'u1',
  name: 'GoPay',
  type: 'ewallet',
  initial_balance: 200_000,
  color: '#10b981',
  icon: 'wallet',
  is_archived: false,
  created_at: '2026-01-01',
};

describe('Financial Calculation Engine', () => {
  it('computes account balances and prevents transfer double counting', () => {
    const txs: Transaction[] = [
      { id: '1', user_id: 'u1', account_id: 'acc-a', to_account_id: null, category_id: null, category_name: 'Gaji', name: 'Gaji', type: 'income', amount: 5_000_000, transaction_date: '2026-12-01', payment_method: 'Transfer', created_at: '' },
      { id: '2', user_id: 'u1', account_id: 'acc-a', to_account_id: 'acc-b', category_id: null, category_name: 'Transfer', name: 'Topup GoPay', type: 'transfer', amount: 500_000, transaction_date: '2026-12-02', payment_method: 'Transfer', created_at: '' },
      { id: '3', user_id: 'u1', account_id: 'acc-b', to_account_id: null, category_id: null, category_name: 'Makanan', name: 'Makan', type: 'expense', amount: 100_000, transaction_date: '2026-12-03', payment_method: 'GoPay', created_at: '' },
    ];

    expect(getAccountBalance(mockAccountA, txs)).toBe(5_500_000);
    expect(getAccountBalance(mockAccountB, txs)).toBe(600_000);

    const totals = calculatePeriodTotals(txs);
    expect(totals.income).toBe(5_000_000);
    expect(totals.expense).toBe(100_000);
    expect(totals.cashFlow).toBe(4_900_000);
  });

  it('evaluates budget usage and projection', () => {
    const budget: Budget = { id: 'b1', user_id: 'u1', category_name: 'Makanan', period_type: 'monthly', amount_limit: 1_000_000, start_date: '2026-12-01', end_date: '2026-12-31' };
    const txs: Transaction[] = [
      { id: '1', user_id: 'u1', account_id: 'acc-a', to_account_id: null, category_id: null, category_name: 'Makanan', name: 'Belanja', type: 'expense', amount: 900_000, transaction_date: '2026-12-15', payment_method: 'Cash', created_at: '' },
    ];
    const res = evaluateBudget(budget, txs, new Date('2026-12-15T00:00:00'));
    expect(res.status).toBe('warning');
    expect(res.usagePct).toBe(90);
    expect(res.remaining).toBe(100_000);
  });

  it('compares snowball vs avalanche debt payoff strategies', () => {
    const debts: Debt[] = [
      { id: 'd1', user_id: 'u1', creditor_name: 'Kartu A', initial_amount: 5_000_000, remaining_amount: 5_000_000, annual_interest_rate: 24, monthly_installment: 500_000, due_day: 10 },
      { id: 'd2', user_id: 'u1', creditor_name: 'KTA B', initial_amount: 2_000_000, remaining_amount: 2_000_000, annual_interest_rate: 12, monthly_installment: 300_000, due_day: 15 },
    ];
    const snowball = simulateDebtPayoff(debts, 'snowball', 200_000);
    const avalanche = simulateDebtPayoff(debts, 'avalanche', 200_000);
    expect(snowball.order[0]).toBe('KTA B');
    expect(avalanche.order[0]).toBe('Kartu A');
    expect(avalanche.totalInterestPaid).toBeLessThanOrEqual(snowball.totalInterestPaid);
  });

  it('flags unrealistic savings goals honestly', () => {
    const goal: SavingsGoal = {
      id: 'g1', user_id: 'u1', name: 'Rumah', target_amount: 500_000_000, current_amount: 10_000_000, monthly_contribution: 1_000_000, deadline: '2027-06-01', priority: 'high', color: '#10b981',
    };
    const ev = evaluateGoal(goal, 3_000_000, new Date('2026-12-30T00:00:00'));
    expect(ev.feasibility).toBe('unrealistic');
  });

  it('computes daily safe-to-spend excluding reserved obligations', () => {
    const res = calculateDailySafeToSpend({
      availableBalance: 6_000_000,
      upcomingBills: [{ id: 'r1', user_id: 'u1', account_id: 'acc-a', category_name: 'Tagihan', name: 'Internet', type: 'expense', amount: 500_000, frequency: 'monthly', next_due_date: '2026-12-31', payment_method: 'Auto', is_active: true, is_bill: true }],
      debts: [{ id: 'd1', user_id: 'u1', creditor_name: 'Motor', initial_amount: 10_000_000, remaining_amount: 5_000_000, annual_interest_rate: 10, monthly_installment: 1_000_000, due_day: 25 }],
      goals: [{ id: 'g1', user_id: 'u1', name: 'Darurat', target_amount: 10_000_000, current_amount: 1_000_000, monthly_contribution: 1_500_000, deadline: null, priority: 'high', color: '#10b981' }],
      monthlyEssentialReserve: 0,
      today: new Date('2026-12-22T00:00:00'), // 10 days left including 22nd
    });
    expect(res.reservedTotal).toBe(3_000_000);
    expect(res.freePool).toBe(3_000_000);
    expect(res.daysRemaining).toBe(10);
    expect(res.dailySafe).toBe(300_000);
  });

  it('scores health fairly without favoring high income', () => {
    const lowIncomeGoodHabit = calculateFinancialHealthScore({
      income: 3_000_000,
      expense: 2_100_000,
      totalDebt: 0,
      monthlyDebtInstallment: 0,
      emergencyFundBalance: 12_600_000,
      budgetStatuses: [],
      hasTransactions: true,
    });
    expect(lowIncomeGoodHabit.total).toBeGreaterThanOrEqual(80);
  });

  it('runs deterministic what-if simulations', () => {
    const sim = runWhatIfSimulation({
      baseIncome: 8_000_000,
      baseExpense: 6_000_000,
      incomeDelta: 2_000_000,
      expenseDelta: 500_000,
      extraDebtPayment: 0,
      monthlySavingTarget: 3_000_000,
      debts: [],
      goalRemaining: 30_000_000,
    });
    expect(sim.newCashFlow).toBe(4_500_000);
    expect(sim.monthsToGoal).toBe(10);
  });

  it('parses natural Indonesian transaction input', () => {
    const draft = parseNaturalTransaction('Makan siang 35 ribu pakai cash');
    expect(draft).not.toBeNull();
    expect(draft?.amount).toBe(35_000);
    expect(draft?.categoryName).toBe('Makanan');
    expect(draft?.paymentMethod).toBe('Cash');
    expect(draft?.type).toBe('expense');
  });
});
