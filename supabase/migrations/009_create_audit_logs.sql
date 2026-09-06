-- Module 02 (Admin) — Audit log
-- Who / What / When / Entity / Action.
--
-- Rows are written ONLY by SECURITY DEFINER functions (migration 010).
-- No role is ever granted INSERT/UPDATE/DELETE, so the log cannot be
-- forged or edited from the client — not even by an admin.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'audit_action') then
    create type public.audit_action as enum (
      'USER_APPROVED',
      'USER_REJECTED',
      'USER_ROLE_CHANGED',
      'USER_ACTIVATED',
      'USER_DEACTIVATED',
      'CREATED',
      'UPDATED',
      'DELETED',
      'ASSIGNED',
      'UNASSIGNED'
    );
  end if;
end $$;

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  -- Denormalized so the log still reads correctly after an actor is deleted.
  actor_email text,
  action public.audit_action not null,
  entity_type text not null,
  entity_id uuid,
  -- Short human summary, e.g. 'Approved Ayesha Khan as TEACHER'.
  summary text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_at_idx on public.audit_logs (created_at desc);
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_id);
create index if not exists audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);

comment on table public.audit_logs is
  'Append-only admin audit trail. Written exclusively by SECURITY DEFINER '
  'functions in migration 010 — no client role holds write privileges.';

-- Internal helper. Not granted to any role; only callable from inside other
-- SECURITY DEFINER functions running as the owner.
create or replace function public.write_audit_log(
  p_action public.audit_action,
  p_entity_type text,
  p_entity_id uuid,
  p_summary text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_email text;
begin
  select email into v_email from public.profiles where id = v_actor;

  insert into public.audit_logs (actor_id, actor_email, action, entity_type, entity_id, summary, metadata)
  values (v_actor, v_email, p_action, p_entity_type, p_entity_id, p_summary, coalesce(p_metadata, '{}'::jsonb));
end;
$$;

revoke all on function public.write_audit_log(
  public.audit_action, text, uuid, text, jsonb
) from public, anon, authenticated;
