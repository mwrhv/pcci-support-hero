-- Staging migration: server-only delivery ledger. No existing policies are replaced.
create table if not exists public.sla_email_deliveries (
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  due_at timestamptz not null,
  claimed_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key (ticket_id, due_at)
);
alter table public.sla_email_deliveries enable row level security;
revoke all on public.sla_email_deliveries from public, anon, authenticated;
grant select, insert, update on public.sla_email_deliveries to service_role;
create index if not exists tickets_sla_pending_v2_idx on public.tickets(due_at,id)
where due_at is not null and status not in ('Resolved','Closed','Canceled');
