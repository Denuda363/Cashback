-- ============================================================================
-- CashbackPro — Skema Database PostgreSQL Lengkap untuk Supabase
-- Project ID: gzbvkplipjvpsgvdbfpq
-- Cara pakai: Buka Supabase Dashboard -> SQL Editor -> Paste seluruh script ini -> Run
-- Aman dijalankan berulang kali (idempotent).
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Tabel Faktur (Invoices)
create table if not exists public.invoices (
  id text primary key,
  date text not null default '',
  invoice_number text not null default '',
  customer_name text not null default '',
  status text not null default 'pending',
  purchase_amount numeric not null default 0,
  cashback_amount numeric not null default 0,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists idx_invoices_date_desc on public.invoices (date desc);
create index if not exists idx_invoices_customer_name on public.invoices (customer_name);
create index if not exists idx_invoices_status on public.invoices (status);

-- 2. Tabel Master Konsumen (Customers)
create table if not exists public.customers (
  id text primary key,
  customer_code text not null default '',
  name text not null default '',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists idx_customers_code_asc on public.customers (customer_code asc);
create index if not exists idx_customers_name on public.customers (name);

-- 3. Tabel Pengaturan Aplikasi (Settings)
create table if not exists public.settings (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 4. Tabel Info Sistem (System Info / Init Sentinel)
create table if not exists public.system_info (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 5. Tabel Pengajuan Pembatalan Pencairan (Cancel Requests)
create table if not exists public.cancel_requests (
  id text primary key,
  requested_at text not null default '',
  status text not null default 'pending',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists idx_cancel_requests_requested_at_desc on public.cancel_requests (requested_at desc);

-- 6. Tabel Notifikasi Pencairan Cashback (Notifications)
create table if not exists public.notifications (
  id text primary key,
  type text not null default 'disbursement_completed',
  created_at text not null default '',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists idx_notifications_created_at_desc on public.notifications (created_at desc);
create index if not exists idx_notifications_type on public.notifications (type);

-- 7. Tabel Konfigurasi Developer (Developer Config & Active License)
create table if not exists public.developer_config (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 8. Tabel Permintaan Pembelian Paket Premium
create table if not exists public.package_purchase_requests (
  id text primary key,
  requested_at text not null default '',
  status text not null default 'pending',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists idx_purchase_requests_requested_at_desc on public.package_purchase_requests (requested_at desc);

-- 9. Tabel Kode Aktivasi Sekali Pakai
create table if not exists public.activation_codes (
  id text primary key,
  code text unique not null,
  status text not null default 'active',
  created_at text not null default '',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists idx_activation_codes_created_at_desc on public.activation_codes (created_at desc);

-- 10. Tabel Log Error Aplikasi
create table if not exists public.error_logs (
  id text primary key,
  last_occurred_at text not null default '',
  status text not null default 'open',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists idx_error_logs_last_occurred_at_desc on public.error_logs (last_occurred_at desc);

-- 11. Tabel Staf Terotorisasi
create table if not exists public.authorized_staff (
  id text primary key,
  email text not null default '',
  role text not null default 'petugas',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- Row Level Security (RLS)
-- Catatan: Aplikasi berjalan tanpa login email wajib sehingga policy di bawah
-- mengizinkan akses langsung menggunakan Publishable / Anon key.
-- Untuk keamanan produksi penuh, aktifkan Supabase Auth dan perketat policy
-- berdasarkan auth.uid() / role pengguna.
-- ============================================================================
alter table public.invoices enable row level security;
alter table public.customers enable row level security;
alter table public.settings enable row level security;
alter table public.system_info enable row level security;
alter table public.cancel_requests enable row level security;
alter table public.notifications enable row level security;
alter table public.developer_config enable row level security;
alter table public.package_purchase_requests enable row level security;
alter table public.activation_codes enable row level security;
alter table public.error_logs enable row level security;
alter table public.authorized_staff enable row level security;

grant usage on schema public to anon, authenticated;

do $$
declare
  tbl text;
  tables text[] := array[
    'invoices',
    'customers',
    'settings',
    'system_info',
    'cancel_requests',
    'notifications',
    'developer_config',
    'package_purchase_requests',
    'activation_codes',
    'error_logs',
    'authorized_staff'
  ];
begin
  foreach tbl in array tables loop
    execute format('grant select, insert, update, delete on table public.%I to anon, authenticated', tbl);
    execute format('drop policy if exists "cashbackpro_open_all_%s" on public.%I', tbl, tbl);
    execute format(
      'create policy "cashbackpro_open_all_%s" on public.%I for all to anon, authenticated using (true) with check (true)',
      tbl,
      tbl
    );
  end loop;
end $$;

-- ============================================================================
-- Aktifkan Supabase Realtime (sinkronisasi langsung antar perangkat)
-- ============================================================================
do $$
declare
  tbl text;
  tables text[] := array[
    'invoices',
    'customers',
    'settings',
    'system_info',
    'cancel_requests',
    'notifications',
    'developer_config',
    'package_purchase_requests',
    'activation_codes',
    'error_logs',
    'authorized_staff'
  ];
begin
  foreach tbl in array tables loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;

-- Catat status inisialisasi awal
insert into public.system_info (id, data)
values (
  'database_info',
  jsonb_build_object(
    'isInitialized', true,
    'provider', 'supabase',
    'initializedAt', now()::text
  )
)
on conflict (id) do nothing;
