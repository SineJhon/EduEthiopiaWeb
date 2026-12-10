begin;

create table public.admin_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid not null references public.profiles(id) on delete restrict,
  action text not null check (char_length(btrim(action)) between 1 and 100),
  target_type text not null check (char_length(btrim(target_type)) between 1 and 80),
  target_id text not null check (char_length(btrim(target_id)) between 1 and 128),
  occurred_at timestamptz not null default now(),
  before_context jsonb,
  after_context jsonb,
  check (before_context is null or jsonb_typeof(before_context) = 'object'),
  check (after_context is null or jsonb_typeof(after_context) = 'object')
);

create index admin_audit_logs_occurred_at_idx
  on public.admin_audit_logs (occurred_at desc);
create index admin_audit_logs_target_idx
  on public.admin_audit_logs (target_type, target_id, occurred_at desc);

alter table public.admin_audit_logs enable row level security;
revoke all on public.admin_audit_logs from public, anon, authenticated, service_role;
grant select on public.admin_audit_logs to authenticated;

create policy "Admins can read audit logs"
  on public.admin_audit_logs
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'admin'
    )
  );

comment on table public.admin_audit_logs is
  'Append-only record foundation for future privileged actions. Add action-specific database routines that perform and audit each change atomically before enabling writes.';
comment on column public.admin_audit_logs.before_context is
  'Optional redacted JSON object; never store passwords, tokens, credentials, or other secrets.';
comment on column public.admin_audit_logs.after_context is
  'Optional redacted JSON object; never store passwords, tokens, credentials, or other secrets.';

commit;
