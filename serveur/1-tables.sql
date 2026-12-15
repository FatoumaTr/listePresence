-- KARNET : rappels de cours. À exécuter UNE fois dans Supabase > SQL Editor.

create table if not exists public.push_subs(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  tz text not null default 'UTC',
  lang text not null default 'fr',
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
drop policy if exists "push_subs_own_select" on public.push_subs;
drop policy if exists "push_subs_own_delete" on public.push_subs;
create policy "push_subs_own_select" on public.push_subs for select using (auth.uid() = user_id);
create policy "push_subs_own_delete" on public.push_subs for delete using (auth.uid() = user_id);

-- journal anti-doublon (lu et écrit seulement par le serveur : aucune policy)
create table if not exists public.push_sent(
  user_id uuid not null,
  k text not null,
  at timestamptz not null default now(),
  primary key (user_id, k)
);
alter table public.push_sent enable row level security;

-- l'appli enregistre l'appareil par cette fonction (l'utilisateur ne peut agir que sur lui-même)
create or replace function public.save_push_sub(p_endpoint text, p_p256dh text, p_auth text, p_tz text, p_lang text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into public.push_subs(user_id, endpoint, p256dh, auth, tz, lang)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, coalesce(nullif(p_tz,''),'UTC'), case when p_lang in ('fr','en','ar') then p_lang else 'fr' end)
  on conflict (endpoint) do update
    set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth, tz = excluded.tz, lang = excluded.lang;
end $$;
revoke all on function public.save_push_sub(text,text,text,text,text) from public, anon;
grant execute on function public.save_push_sub(text,text,text,text,text) to authenticated;
