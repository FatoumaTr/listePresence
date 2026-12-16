-- KARNET : numéro de version pour app_data. Peut être relancé sans risque.
alter table public.app_data add column if not exists version bigint not null default 1;

create or replace function public.bump_app_data_version()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  return new;
end $$;

drop trigger if exists app_data_version on public.app_data;
create trigger app_data_version before update on public.app_data
for each row execute function public.bump_app_data_version();
