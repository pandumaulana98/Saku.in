export type UserRole = 'user' | 'super_admin';
export type AccountStatus = 'active' | 'suspended';
export type ThemeMode = 'dark' | 'light' | 'system';
export type AIStrictness = 'supportive' | 'firm' | 'strict' | 'drill_sergeant';
export type FinancialModeType = 'balanced' | 'aggressive_saving' | 'debt_free' | 'survival' | 'goal_oriented';
export type AccountType = 'cash' | 'bank' | 'ewallet' | 'savings' | 'emergency_fund' | 'investment';
export type TransactionType = 'income' | 'expense' | 'transfer';
export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface Profile {
  id: string;
  nickname: string;
  nickname_normalized?: string;
  recovery_email?: string | null;
  role: UserRole;
  status: AccountStatus;
  ai_monthly_limit: number;
  ai_used_this_month: number;
  created_at: string;
}

export interface UserPreferences {
  user_id: string;
  currency: string;
  timezone: string;
  date_format: string;
  theme: ThemeMode;
  ai_strictness: AIStrictness;
  notify_budget: boolean;
  notify_bills: boolean;
  notify_goals: boolean;
  notify_email: boolean;
}

export interface FinancialModeConfig {
  user_id: string;
  active_mode: FinancialModeType;
  target_saving_rate: number;
  max_monthly_expense: number | null;
  max_entertainment_budget: number | null;
  target_debt_payment: number | null;
  priority_categories: string[];
  custom_notes?: string | null;
}

export interface Account {
  id: string;
  user_id: string;
  name: string;
  type: AccountType;
  initial_balance: number;
  color: string;
  icon: string;
  is_archived: boolean;
  created_at: string;
}

export interface TransactionCategory {
  id: string;
  user_id: string;
  name: string;
  type: 'income' | 'expense';
  icon: string;
  color: string;
  is_essential: boolean;
}

export interface Transaction {
  id: string;
  user_id: string;
  account_id: string;
  to_account_id: string | null;
  category_id: string | null;
  category_name: string;
  subcategory?: string | null;
  name: string;
  type: TransactionType;
  amount: number;
  transaction_date: string;
  payment_method: string;
  notes?: string | null;
  attachment_path?: string | null;
  recurring_id?: string | null;
  created_at: string;
}

export interface RecurringTransaction {
  id: string;
  user_id: string;
  account_id: string;
  category_name: string;
  name: string;
  type: 'income' | 'expense';
  amount: number;
  frequency: RecurrenceFrequency;
  next_due_date: string;
  payment_method: string;
  is_active: boolean;
  is_bill: boolean;
  notes?: string | null;
}

export interface Budget {
  id: string;
  user_id: string;
  category_name: string;
  period_type: 'weekly' | 'monthly' | 'custom';
  amount_limit: number;
  start_date: string;
  end_date: string;
}

export interface SavingsGoal {
  id: string;
  user_id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  monthly_contribution: number;
  deadline: string | null;
  priority: 'low' | 'medium' | 'high';
  color: string;
  notes?: string | null;
}

export interface Debt {
  id: string;
  user_id: string;
  creditor_name: string;
  initial_amount: number;
  remaining_amount: number;
  annual_interest_rate: number;
  monthly_installment: number;
  due_day: number;
  duration_months?: number | null;
  notes?: string | null;
}

export interface DebtPayment {
  id: string;
  user_id: string;
  debt_id: string;
  amount: number;
  payment_date: string;
  account_id?: string | null;
  notes?: string | null;
}

export interface AppNotification {
  id: string;
  user_id: string;
  type: string;
  severity: 'info' | 'warning' | 'danger';
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface AIConversation {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface AIMessage {
  id: string;
  user_id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  engine_mode: 'rules' | 'hybrid_llm';
  tokens_used: number;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  target_user_id: string | null;
  action: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export type PeriodPreset = 'this_week' | 'this_month' | '3m' | '6m' | 'this_year' | 'custom';
