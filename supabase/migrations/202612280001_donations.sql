create table if not exists public.donations (
  id bigint generated always as identity primary key,
  provider text not null check (provider in ('stripe','btcpay')),
  external_id text not null,
  amount_cents bigint not null check (amount_cents > 0),
  currency text not null check (currency = 'USD'),
  status text not null check (status in ('pending','settled','expired','invalid','failed')),
  campaign text not null default 'general',
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  unique(provider, external_id)
);

alter table public.donations enable row level security;
revoke all on public.donations from anon, authenticated;
grant all on public.donations to service_role;
