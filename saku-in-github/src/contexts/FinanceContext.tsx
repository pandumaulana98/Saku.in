import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import {
  calculateDailySafeToSpend,
  calculateDisciplineScore,
  calculateFinancialHealthScore,
  calculatePeriodTotals,
  evaluateBudget,
  filterTransactionsByRange,
  getAccountBalancesMap,
  getExpenseByCategory,
} from '@/lib/finance-engine';
import { endOfMonthISO, startOfMonthISO } from '@/lib/format';
import type {
  Account,
  AppNotification,
  Budget,
  Debt,
  DebtPayment,
  FinancialModeConfig,
  RecurringTransaction,
  SavingsGoal,
  Transaction,
  TransactionCategory,
} from '@/types';

interface FinanceContextValue {
  loading: boolean;
  accounts: Account[];
  categories: TransactionCategory[];
  transactions: Transaction[];
  recurring: RecurringTransaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  debts: Debt[];
  debtPayments: DebtPayment[];
  notifications: AppNotification[];
  financialMode: FinancialModeConfig | null;
  accountBalances: Record<string, number>;
  totalBalance: number;
  emergencyFundBalance: number;
  totalDebt: number;
  monthlyDebtInstallment: number;
  netWorth: number;
  thisMonthTotals: { income: number; expense: number; cashFlow: number; savingsRate: number };
  topCategoriesThisMonth: Array<{ name: string; amount: number; share: number }>;
  budgetStatuses: ReturnType<typeof evaluateBudget>[];
  dailySafe: ReturnType<typeof calculateDailySafeToSpend>;
  healthScore: ReturnType<typeof calculateFinancialHealthScore>;
  disciplineScore: number;
  refreshAll: () => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<TransactionCategory[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [recurring, setRecurring] = useState<RecurringTransaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [debtPayments, setDebtPayments] = useState<DebtPayment[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [financialMode, setFinancialMode] = useState<FinancialModeConfig | null>(null);

  const clearState = () => {
    setAccounts([]);
    setCategories([]);
    setTransactions([]);
    setRecurring([]);
    setBudgets([]);
    setGoals([]);
    setDebts([]);
    setDebtPayments([]);
    setNotifications([]);
    setFinancialMode(null);
  };

  const refreshAll = useCallback(async () => {
    if (!supabase || !user) {
      clearState();
      return;
    }
    setLoading(true);
    try {
      const [accR, catR, txR, recR, budR, goalR, debtR, dpR, notifR, modeR] = await Promise.all([
        supabase.from('accounts').select('*').eq('user_id', user.id).order('created_at', { ascending: true }),
        supabase.from('transaction_categories').select('*').eq('user_id', user.id).order('name', { ascending: true }),
        supabase.from('transactions').select('*').eq('user_id', user.id).order('transaction_date', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('recurring_transactions').select('*').eq('user_id', user.id).order('next_due_date', { ascending: true }),
        supabase.from('budgets').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
        supabase.from('savings_goals').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
        supabase.from('debts').select('*').eq('user_id', user.id).order('due_day', { ascending: true }),
        supabase.from('debt_payments').select('*').eq('user_id', user.id).order('payment_date', { ascending: false }),
        supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(30),
        supabase.from('financial_modes').select('*').eq('user_id', user.id).maybeSingle(),
      ]);

      setAccounts((accR.data ?? []) as Account[]);
      setCategories((catR.data ?? []) as TransactionCategory[]);
      setTransactions((txR.data ?? []) as Transaction[]);
      setRecurring((recR.data ?? []) as RecurringTransaction[]);
      setBudgets((budR.data ?? []) as Budget[]);
      setGoals((goalR.data ?? []) as SavingsGoal[]);
      setDebts((debtR.data ?? []) as Debt[]);
      setDebtPayments((dpR.data ?? []) as DebtPayment[]);
      setNotifications((notifR.data ?? []) as AppNotification[]);
      setFinancialMode((modeR.data as FinancialModeConfig) ?? null);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const computed = useMemo(() => {
    const accountBalances = getAccountBalancesMap(accounts, transactions);
    const totalBalance = accounts
      .filter((a) => !a.is_archived)
      .reduce((acc, a) => acc + (accountBalances[a.id] ?? 0), 0);
    const emergencyFundBalance = accounts
      .filter((a) => !a.is_archived && a.type === 'emergency_fund')
      .reduce((acc, a) => acc + (accountBalances[a.id] ?? 0), 0);
    const totalDebt = debts.reduce((acc, d) => acc + (Number(d.remaining_amount) || 0), 0);
    const monthlyDebtInstallment = debts
      .filter((d) => Number(d.remaining_amount) > 0)
      .reduce((acc, d) => acc + (Number(d.monthly_installment) || 0), 0);
    const netWorth = totalBalance - totalDebt;

    const monthTx = filterTransactionsByRange(transactions, startOfMonthISO(), endOfMonthISO());
    const thisMonthTotals = calculatePeriodTotals(monthTx);
    const topCategoriesThisMonth = getExpenseByCategory(monthTx);
    const budgetStatuses = budgets.map((b) => evaluateBudget(b, transactions));

    const dailySafe = calculateDailySafeToSpend({
      availableBalance: totalBalance,
      upcomingBills: recurring,
      debts,
      goals,
      monthlyEssentialReserve: 0,
    });

    const healthScore = calculateFinancialHealthScore({
      income: thisMonthTotals.income,
      expense: thisMonthTotals.expense,
      totalDebt,
      monthlyDebtInstallment,
      emergencyFundBalance,
      budgetStatuses,
      hasTransactions: transactions.length > 0,
    });

    const disciplineScore = calculateDisciplineScore({
      transactionsThisMonth: monthTx,
      budgetStatuses,
      goals,
      savingsRate: thisMonthTotals.savingsRate,
    });

    return {
      accountBalances,
      totalBalance,
      emergencyFundBalance,
      totalDebt,
      monthlyDebtInstallment,
      netWorth,
      thisMonthTotals,
      topCategoriesThisMonth,
      budgetStatuses,
      dailySafe,
      healthScore,
      disciplineScore,
    };
  }, [accounts, transactions, budgets, recurring, debts, goals]);

  return (
    <FinanceContext.Provider
      value={{
        loading,
        accounts,
        categories,
        transactions,
        recurring,
        budgets,
        goals,
        debts,
        debtPayments,
        notifications,
        financialMode,
        ...computed,
        refreshAll,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance harus dipakai di dalam FinanceProvider');
  return ctx;
}
