-- KARNET : copies automatiques des données. Ajout seulement, rien n'est supprimé. Peut être relancé.
-- À exécuter après 3-version.sql.
create table if not exists public.app_data_history(
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  data jsonb not null,
  saved_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.app_data_history enable row level security;
-- chaque prof lit ses copies ; personne ne peut les écrire ni les effacer depuis l'application
drop policy if exists "history_own_select" on public.app_data_history;
create policy "history_own_select" on public.app_data_history for select using ((select auth.uid()) = user_id);
revoke all on public.app_data_history from anon, authenticated;
grant select on public.app_data_history to authenticated;

-- avant la première modification de la journée, on garde l'état précédent (14 jours)
create or replace function public.keep_app_data_copy()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.data is distinct from new.data then
    insert into public.app_data_history(user_id, day, data)
    values (old.user_id, current_date, old.data)
    on conflict (user_id, day) do nothing;
    delete from public.app_data_history where user_id = old.user_id and day < current_date - 14;
  end if;
  return new;
end $$;
revoke all on function public.keep_app_data_copy() from public, anon, authenticated;

drop trigger if exists app_data_history_copy on public.app_data;
create trigger app_data_history_copy before update on public.app_data
for each row execute function public.keep_app_data_copy();
