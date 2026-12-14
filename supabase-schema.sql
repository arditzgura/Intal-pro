-- Ekzekuto këtë SQL në Supabase → SQL Editor

create table if not exists clients (
  id text not null,
  user_id text not null,
  data jsonb not null,
  updated_at timestamptz default now(),
  primary key (id, user_id)
);

create table if not exists items (
  id text not null,
  user_id text not null,
  data jsonb not null,
  updated_at timestamptz default now(),
  primary key (id, user_id)
);

create table if not exists invoices (
  id text not null,
  user_id text not null,
  data jsonb not null,
  updated_at timestamptz default now(),
  primary key (id, user_id)
);

create table if not exists stock_entries (
  id text not null,
  user_id text not null,
  data jsonb not null,
  updated_at timestamptz default now(),
  primary key (id, user_id)
);

create table if not exists cash_entries (
  id text not null,
  user_id text not null,
  data jsonb not null,
  updated_at timestamptz default now(),
  primary key (id, user_id)
);

create table if not exists business_config (
  id text not null primary key,
  user_id text not null,
  data jsonb not null,
  updated_at timestamptz default now()
);

-- RLS: çaktivizo për tani (mund të aktivizohet me auth më vonë)
alter table clients disable row level security;
alter table items disable row level security;
alter table invoices disable row level security;
alter table stock_entries disable row level security;
alter table cash_entries disable row level security;
alter table business_config disable row level security;
