-- Module 02 (Admin) — More appearance presets, a display font, and a motion setting
--
-- Purely additive. No row is rewritten, no existing value becomes invalid, and
-- every new column has a default that reproduces today's behaviour exactly:
--   heading_font = 'match'     headings keep using the body font
--   motion       = 'standard'  transitions keep their current durations
--
-- Three things happen here:
--
--   1. The theme, accent and gradient CHECK constraints are widened to accept
--      the new preset ids. The constraints exist because these strings select
--      a CSS token block by name — an unknown value would silently render the
--      default with no error anywhere — so the set has to be widened in the
--      database, not only in the application.
--
--   2. Two new columns. heading_font picks a display face for headings, kept
--      separate from `font` because the two do different jobs: a body face has
--      to stay readable at 13px in a table of marks, a display face only has
--      to have character at 32px once per page.
--
--   3. admin_update_app_settings() gains two parameters. Adding parameters to
--      a Postgres function creates an OVERLOAD rather than replacing it, and
--      two candidates that both accept five text arguments would make every
--      existing call ambiguous (42725). The old signature is therefore dropped
--      explicitly before the new one is created.

-- ---------------------------------------------------------------------
-- 1. Widen the allowed value sets
-- ---------------------------------------------------------------------

alter table public.app_settings
  drop constraint if exists app_settings_light_theme_valid;
alter table public.app_settings
  add constraint app_settings_light_theme_valid
  check (light_theme in (
    'default', 'graphite', 'ocean', 'indigo', 'teal',
    'emerald', 'violet', 'rose', 'amber', 'cocoa'
  ));

alter table public.app_settings
  drop constraint if exists app_settings_dark_theme_valid;
alter table public.app_settings
  add constraint app_settings_dark_theme_valid
  check (dark_theme in (
    'default', 'carbon', 'midnight', 'slate', 'ocean',
    'teal', 'emerald', 'violet', 'rose', 'amber'
  ));

alter table public.app_settings
  drop constraint if exists app_settings_accent_valid;
alter table public.app_settings
  add constraint app_settings_accent_valid
  check (accent in (
    'auto', 'teal', 'cyan', 'blue', 'indigo',
    'violet', 'fuchsia', 'emerald', 'amber', 'rose'
  ));

alter table public.app_settings
  drop constraint if exists app_settings_gradient_valid;
alter table public.app_settings
  add constraint app_settings_gradient_valid
  check (gradient in ('none', 'subtle', 'ocean', 'aurora', 'sunset', 'violet', 'nebula', 'ember'));

alter table public.app_settings
  drop constraint if exists app_settings_font_valid;
alter table public.app_settings
  add constraint app_settings_font_valid
  check (font in (
    'inter', 'geist', 'jakarta', 'dm-sans',
    'manrope', 'poppins', 'outfit', 'figtree'
  ));

-- ---------------------------------------------------------------------
-- 2. New columns
-- ---------------------------------------------------------------------

alter table public.app_settings
  add column if not exists heading_font text not null default 'match';

alter table public.app_settings
  add column if not exists motion text not null default 'standard';

alter table public.app_settings
  drop constraint if exists app_settings_heading_font_valid;
alter table public.app_settings
  add constraint app_settings_heading_font_valid
  -- 'match' means "no display face": headings inherit the body font, and the
  -- second webfont is never requested.
  check (heading_font in (
    'match', 'playfair', 'instrument', 'bricolage',
    'syne', 'sora', 'space-grotesk'
  ));

alter table public.app_settings
  drop constraint if exists app_settings_motion_valid;
alter table public.app_settings
  add constraint app_settings_motion_valid
  check (motion in ('standard', 'expressive', 'reduced'));

comment on column public.app_settings.heading_font is
  'Display face for headings, chosen independently of the body font. '
  '''match'' inherits the body font and loads no extra webfont.';

comment on column public.app_settings.motion is
  'Global interface motion level. Can only reduce motion relative to the '
  'default; a viewer''s own prefers-reduced-motion is always honoured.';

-- ---------------------------------------------------------------------
-- 3. Update path
-- ---------------------------------------------------------------------
-- Dropped rather than replaced: the parameter list changes, and create or
-- replace cannot change a function's signature.

drop function if exists public.admin_update_app_settings(text, text, text, text, text);

create or replace function public.admin_update_app_settings(
  p_light_theme  text default null,
  p_dark_theme   text default null,
  p_accent       text default null,
  p_gradient     text default null,
  p_font         text default null,
  p_heading_font text default null,
  p_motion       text default null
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
  set light_theme  = coalesce(p_light_theme,  light_theme),
      dark_theme   = coalesce(p_dark_theme,   dark_theme),
      accent       = coalesce(p_accent,       accent),
      gradient     = coalesce(p_gradient,     gradient),
      font         = coalesce(p_font,         font),
      heading_font = coalesce(p_heading_font, heading_font),
      motion       = coalesce(p_motion,       motion),
      updated_by   = v_admin
  where id = true
  returning * into v_row;

  if not found then
    raise exception 'Application settings row is missing' using errcode = 'P0002';
  end if;

  perform public.write_audit_log(
    'UPDATED', 'app_settings', null,
    'Updated appearance settings',
    jsonb_build_object(
      'light_theme',  v_row.light_theme,
      'dark_theme',   v_row.dark_theme,
      'accent',       v_row.accent,
      'gradient',     v_row.gradient,
      'font',         v_row.font,
      'heading_font', v_row.heading_font,
      'motion',       v_row.motion
    )
  );

  return v_row;
end;
$$;

grant execute on function public.admin_update_app_settings(
  text, text, text, text, text, text, text
) to authenticated;

-- ---------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------
-- Must be 1: an overload would make every existing call ambiguous.
select 'admin_update_app_settings overloads (must be 1)' as check,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname = 'admin_update_app_settings')::text as value
union all
select 'heading_font column',
       (select count(*)::text from information_schema.columns
        where table_schema = 'public' and table_name = 'app_settings'
          and column_name = 'heading_font')
union all
select 'motion column',
       (select count(*)::text from information_schema.columns
        where table_schema = 'public' and table_name = 'app_settings'
          and column_name = 'motion')
union all
select 'current settings row',
       (select light_theme || ' / ' || dark_theme || ' / ' || accent || ' / '
               || gradient || ' / ' || font || ' / ' || heading_font || ' / ' || motion
        from public.app_settings where id = true);
