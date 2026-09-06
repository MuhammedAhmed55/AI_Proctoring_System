-- Module 02 (Admin) — Global application appearance settings
--
-- One row, for the whole deployment: theme presets, accent, gradient, and
-- font. These are NOT per-user preferences — the administrator sets the look
-- of the product and every visitor sees it, including signed-out visitors on
-- the marketing and login pages. That is why `anon` may SELECT this table.
--
-- Writes follow the same rule as every other privileged change in this module
-- (migration 010): no role is granted INSERT/UPDATE/DELETE, and the only path
-- is a SECURITY DEFINER function that re-checks is_admin() itself and writes
-- an audit entry. A student or teacher can read the settings and can never
-- change them.
--
-- Allowed values are CHECK-constrained rather than left to the application:
-- these strings are written into `data-*` attributes that select a CSS token
-- block, so an unknown value would silently fall back to the default theme
-- with no error anywhere. The database is the source of truth for the set.

create table if not exists public.app_settings (
  -- Singleton: the CHECK pins the primary key to exactly one possible value,
  -- so a second row cannot be inserted even by the table owner.
  id boolean primary key default true,
  light_theme text not null default 'default',
  dark_theme  text not null default 'default',
  accent      text not null default 'auto',
  gradient    text not null default 'subtle',
  font        text not null default 'inter',
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles (id) on delete set null,

  constraint app_settings_singleton check (id),
  constraint app_settings_light_theme_valid
    check (light_theme in ('default', 'ocean', 'emerald', 'violet', 'rose', 'amber')),
  constraint app_settings_dark_theme_valid
    check (dark_theme in ('default', 'midnight', 'ocean', 'emerald', 'violet')),
  -- 'auto' means "use the primary the selected theme preset defines"; any
  -- other value overrides it, which is what makes preset + custom accent
  -- compose instead of the accent always winning.
  constraint app_settings_accent_valid
    check (accent in ('auto', 'teal', 'blue', 'violet', 'amber', 'rose', 'emerald')),
  constraint app_settings_gradient_valid
    check (gradient in ('none', 'subtle', 'ocean', 'aurora', 'sunset', 'violet')),
  constraint app_settings_font_valid
    check (font in ('inter', 'geist', 'jakarta', 'dm-sans', 'manrope', 'poppins'))
);

comment on table public.app_settings is
  'Single-row global appearance configuration. Readable by everyone '
  '(including anon, so signed-out pages render the chosen theme); writable '
  'only through public.admin_update_app_settings().';

-- Seed the singleton. Safe to re-run.
insert into public.app_settings (id) values (true)
on conflict (id) do nothing;

drop trigger if exists set_app_settings_updated_at on public.app_settings;
create trigger set_app_settings_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- RLS: world-readable, nobody writes directly
-- ---------------------------------------------------------------------

alter table public.app_settings enable row level security;

grant select on public.app_settings to anon, authenticated;
-- Explicitly withheld. The update path is the SECURITY DEFINER function
-- below, which runs as the owner and bypasses these grants.
revoke insert, update, delete on public.app_settings from anon, authenticated;

drop policy if exists app_settings_select_all on public.app_settings;
create policy app_settings_select_all
  on public.app_settings
  for select
  to anon, authenticated
  using (true);

-- ---------------------------------------------------------------------
-- Admin-only update
-- ---------------------------------------------------------------------
-- Every argument is optional: the settings form may submit a single changed
-- field, and coalesce() leaves the rest untouched. Invalid values are caught
-- by the CHECK constraints above and surface as a 23514, which the service
-- layer maps to a friendly message.

create or replace function public.admin_update_app_settings(
  p_light_theme text default null,
  p_dark_theme  text default null,
  p_accent      text default null,
  p_gradient    text default null,
  p_font        text default null
)
returns public.app_settings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := public.assert_admin();
  v_row public.app_settings;
begin
  update public.app_settings
  set light_theme = coalesce(p_light_theme, light_theme),
      dark_theme  = coalesce(p_dark_theme,  dark_theme),
      accent      = coalesce(p_accent,      accent),
      gradient    = coalesce(p_gradient,    gradient),
      font        = coalesce(p_font,        font),
      updated_by  = v_admin
  where id = true
  returning * into v_row;

  if not found then
    raise exception 'Application settings row is missing' using errcode = 'P0002';
  end if;

  perform public.write_audit_log(
    'UPDATED', 'app_settings', null,
    'Updated appearance settings',
    jsonb_build_object(
      'light_theme', v_row.light_theme,
      'dark_theme',  v_row.dark_theme,
      'accent',      v_row.accent,
      'gradient',    v_row.gradient,
      'font',        v_row.font
    )
  );

  return v_row;
end;
$$;

grant execute on function public.admin_update_app_settings(text, text, text, text, text)
  to authenticated;
