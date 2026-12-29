-- ==============================================================================
-- SAKU.IN — INITIAL DATABASE SCHEMA (16+ CORE TABLES + RLS + STORAGE)
-- Jalankan file ini di Supabase SQL Editor atau via `supabase db push`.
-- ==============================================================================

create extension if not exists "pgcrypto";

-- Helper function: updated_at trigger
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null,
  nickname_normalized text not null unique,
  auth_email text not null unique,
  recovery_email text,
  role text not null default 'user' check (role in ('user', 'super_admin')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  ai_monthly_limit integer not null default 100,
  ai_used_this_month integer not null default 0,
  ai_usage_reset_at timestamptz not null default date_trunc('month', now()) + interval '1 month',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Helper function: check if current user is super_admin
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'super_admin' and status = 'active'
  );
$$;

-- 2. user_preferences
create table if not exists public.user_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  currency text not null default 'IDR',
  timezone text not null default 'Asia/Jakarta',
  date_format text not null default 'dd MMM yyyy',
  theme text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  ai_strictness text not null default 'firm' check (ai_strictness in ('supportive', 'firm', 'strict', 'drill_sergeant')),
  notify_budget boolean not null default true,
  notify_bills boolean not null default true,
  notify_goals boolean not null default true,
  notify_email boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. financial_modes
create table if not exists public.financial_modes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  active_mode text not null default 'balanced' check (active_mode in ('balanced', 'aggressive_saving', 'debt_free', 'survival', 'goal_oriented')),
  target_saving_rate numeric(5,2) not null default 20,
  max_monthly_expense numeric(15,2),
  max_entertainment_budget numeric(15,2),
  target_debt_payment numeric(15,2),
  priority_categories text[] not null default array['Makanan', 'Tagihan', 'Transportasi'],
  custom_notes text,
  updated_at timestamptz not null default now()
);

-- 4. financial_settings
create table if not exists public.financial_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  monthly_income_estimate numeric(15,2) not null default 0,
  monthly_essential_estimate numeric(15,2) not null default 0,
  emergency_fund_months_target integer not null default 6,
  budget_cycle_start_day integer not null default 1 check (budget_cycle_start_day between 1 and 28),
  updated_at timestamptz not null default now()
);

-- 5. accounts
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('cash', 'bank', 'ewallet', 'savings', 'emergency_fund', 'investment')),
  initial_balance numeric(15,2) not null default 0,
  color text not null default '#6366f1',
  icon text not null default 'wallet',
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. transaction_categories
create table if not exists public.transaction_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('income', 'expense')),
  icon text not null default 'tag',
  color text not null default '#6366f1',
  is_essential boolean not null default false,
  is_system_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, name, type)
);

-- 7. transactions
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete restrict,
  to_account_id uuid references public.accounts(id) on delete restrict,
  category_id uuid references public.transaction_categories(id) on delete set null,
  category_name text not null default 'Lainnya',
  subcategory text,
  name text not null,
  type text not null check (type in ('income', 'expense', 'transfer')),
  amount numeric(15,2) not null check (amount > 0),
  transaction_date date not null default current_date,
  payment_method text not null default 'Transfer',
  notes text,
  attachment_path text,
  recurring_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transfer_requires_destination check (
    (type = 'transfer' and to_account_id is not null and to_account_id <> account_id)
    or (type <> 'transfer' and to_account_id is null)
  )
);

-- 8. recurring_transactions
create table if not exists public.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete cascade,
  category_name text not null,
  name text not null,
  type text not null check (type in ('income', 'expense')),
  amount numeric(15,2) not null check (amount > 0),
  frequency text not null check (frequency in ('daily', 'weekly', 'monthly', 'yearly')),
  next_due_date date not null,
  payment_method text not null default 'Auto Debit',
  is_active boolean not null default true,
  is_bill boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 9. budgets
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_name text not null,
  period_type text not null default 'monthly' check (period_type in ('weekly', 'monthly', 'custom')),
  amount_limit numeric(15,2) not null check (amount_limit > 0),
  start_date date not null,
  end_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valid_budget_dates check (end_date >= start_date)
);

-- 10. savings_goals
create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  target_amount numeric(15,2) not null check (target_amount > 0),
  current_amount numeric(15,2) not null default 0 check (current_amount >= 0),
  monthly_contribution numeric(15,2) not null default 0 check (monthly_contribution >= 0),
  deadline date,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  color text not null default '#10b981',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 11. debts
create table if not exists public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  creditor_name text not null,
  initial_amount numeric(15,2) not null check (initial_amount > 0),
  remaining_amount numeric(15,2) not null check (remaining_amount >= 0),
  annual_interest_rate numeric(6,3) not null default 0 check (annual_interest_rate >= 0),
  monthly_installment numeric(15,2) not null default 0 check (monthly_installment >= 0),
  due_day integer not null default 1 check (due_day between 1 and 31),
  duration_months integer,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 12. debt_payments
create table if not exists public.debt_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  debt_id uuid not null references public.debts(id) on delete cascade,
  amount numeric(15,2) not null check (amount > 0),
  payment_date date not null default current_date,
  account_id uuid references public.accounts(id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);

-- 13. notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('budget_warning', 'budget_exceeded', 'bill_due', 'debt_due', 'unusual_spending', 'goal_behind', 'savings_drop', 'negative_cashflow', 'system')),
  severity text not null default 'info' check (severity in ('info', 'warning', 'danger')),
  title text not null,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- 14. ai_conversations
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Percakapan Baru',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 15. ai_messages
create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  engine_mode text not null default 'rules' check (engine_mode in ('rules', 'hybrid_llm')),
  structured_data jsonb,
  tokens_used integer not null default 0,
  created_at timestamptz not null default now()
);

-- 16. audit_logs (administrative activity only, no private financial dump)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  target_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- App global config (Super Admin manageable)
create table if not exists public.app_config (
  key text primary key,
  value jsonb not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Login attempt rate-limit log (accessed only by service_role)
create table if not exists public.auth_attempts (
  id uuid primary key default gen_random_uuid(),
  nickname_normalized text not null,
  ip_address text,
  succeeded boolean not null default false,
  created_at timestamptz not null default now()
);

-- Indexes for performance
create index if not exists idx_transactions_user_date on public.transactions(user_id, transaction_date desc);
create index if not exists idx_transactions_account on public.transactions(account_id);
create index if not exists idx_budgets_user_dates on public.budgets(user_id, start_date, end_date);
create index if not exists idx_recurring_user_due on public.recurring_transactions(user_id, next_due_date);
create index if not exists idx_debts_user on public.debts(user_id);
create index if not exists idx_debt_payments_debt on public.debt_payments(debt_id, payment_date desc);
create index if not exists idx_goals_user on public.savings_goals(user_id);
create index if not exists idx_notifications_user_read on public.notifications(user_id, is_read, created_at desc);
create index if not exists idx_ai_messages_conv on public.ai_messages(conversation_id, created_at asc);
create index if not exists idx_audit_logs_created on public.audit_logs(created_at desc);
create index if not exists idx_auth_attempts_lookup on public.auth_attempts(nickname_normalized, created_at desc);

-- Updated_at triggers
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'user_preferences', 'financial_modes', 'financial_settings',
    'accounts', 'transactions', 'recurring_transactions', 'budgets',
    'savings_goals', 'debts', 'ai_conversations'
  ] loop
    execute format('drop trigger if exists trg_%s_updated_at on public.%I;', t, t);
    execute format('create trigger trg_%s_updated_at before update on public.%I for each row execute function public.handle_updated_at();', t, t);
  end loop;
end $$;

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) — STRICT PER-USER DATA ISOLATION
-- ==============================================================================
alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.financial_modes enable row level security;
alter table public.financial_settings enable row level security;
alter table public.accounts enable row level security;
alter table public.transaction_categories enable row level security;
alter table public.transactions enable row level security;
alter table public.recurring_transactions enable row level security;
alter table public.budgets enable row level security;
alter table public.savings_goals enable row level security;
alter table public.debts enable row level security;
alter table public.debt_payments enable row level security;
alter table public.notifications enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.audit_logs enable row level security;
alter table public.app_config enable row level security;
alter table public.auth_attempts enable row level security;

-- profiles: user reads/updates own non-privileged fields; super_admin reads metadata via admin API
create policy "profiles_select_own" on public.profiles for select using (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id)
  with check (auth.uid() = id and role = (select role from public.profiles where id = auth.uid()) and status = (select status from public.profiles where id = auth.uid()));

-- Generic strict isolation policies for all user-owned financial tables
do $$
declare
  t text;
begin
  foreach t in array array[
    'user_preferences', 'financial_modes', 'financial_settings',
    'accounts', 'transaction_categories', 'transactions',
    'recurring_transactions', 'budgets', 'savings_goals',
    'debts', 'debt_payments', 'notifications',
    'ai_conversations', 'ai_messages'
  ] loop
    execute format('drop policy if exists "%s_select_own" on public.%I;', t, t);
    execute format('drop policy if exists "%s_insert_own" on public.%I;', t, t);
    execute format('drop policy if exists "%s_update_own" on public.%I;', t, t);
    execute format('drop policy if exists "%s_delete_own" on public.%I;', t, t);
    execute format('create policy "%s_select_own" on public.%I for select using (auth.uid() = user_id);', t, t);
    execute format('create policy "%s_insert_own" on public.%I for insert with check (auth.uid() = user_id);', t, t);
    execute format('create policy "%s_update_own" on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id);', t, t);
    execute format('create policy "%s_delete_own" on public.%I for delete using (auth.uid() = user_id);', t, t);
  end loop;
end $$;

-- audit_logs: only super_admin can read; writes done via service_role
create policy "audit_logs_admin_select" on public.audit_logs for select using (public.is_super_admin());

-- app_config: authenticated users can read non-sensitive flags, only super_admin updates
create policy "app_config_read" on public.app_config for select using (auth.role() = 'authenticated');
create policy "app_config_admin_write" on public.app_config for all using (public.is_super_admin()) with check (public.is_super_admin());

-- auth_attempts: locked down (no anon/authenticated access; service_role bypasses RLS)

-- Storage bucket for transaction receipts (private per user folder: {user_id}/*)
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

create policy "receipts_select_own" on storage.objects for select
  using (bucket_id = 'receipts' and auth.uid()::text = (storage.foldername(name))[1]);
create policy "receipts_insert_own" on storage.objects for insert
  with check (bucket_id = 'receipts' and auth.uid()::text = (storage.foldername(name))[1]);
create policy "receipts_delete_own" on storage.objects for delete
  using (bucket_id = 'receipts' and auth.uid()::text = (storage.foldername(name))[1]);

-- Default app configuration
insert into public.app_config (key, value) values
  ('default_ai_monthly_limit', '100'::jsonb),
  ('allow_registration', 'true'::jsonb),
  ('maintenance_mode', 'false'::jsonb)
on conflict (key) do nothing;
