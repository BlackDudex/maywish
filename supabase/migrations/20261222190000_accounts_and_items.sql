-- Hesap profilleri, linkten eklenen ürünler ve profil fotoğrafları.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  -- Google/Discord ile gelen kullanıcı adını /welcome ekranında seçer; o ana kadar boştur.
  username text unique
    check (username ~ '^[a-z0-9_]{3,20}$')
    -- Site adresleriyle çakışan adlar. src/lib/validation.ts içindeki listeyle aynı kalmalı.
    check (username <> all (array[
      'about','account','admin','api','app','auth','blog','contact','explore','help',
      'home','item','items','legal','list','lists','login','logout','maywish','me','mod','moderator',
      'new','official','privacy','profile','register','root','search','settings',
      'share','signin','signup','static','staff','support','system','terms','welcome','www'])),
  display_name text not null default '' check (char_length(display_name) <= 40),
  bio text not null default '' check (char_length(bio) <= 160),
  avatar_path text check (avatar_path like id::text || '/%'),
  is_public boolean not null default true,
  show_prices boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  url text not null check (url ~ '^https?://' and char_length(url) <= 2048),
  shop text not null,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  image_url text check (image_url ~ '^https://'),
  price numeric(14, 2) check (price > 0),
  currency text check (currency ~ '^[A-Z]{3}$'),
  price_checked_at timestamptz,
  status text not null default 'want' check (status in ('want', 'got')),
  got_at date,
  created_at timestamptz not null default now(),
  check ((price is null) = (currency is null)),
  check ((status = 'got') = (got_at is not null))
);
create index items_user_created_idx on public.items (user_id, created_at desc);

-- Mağaza sayfasından okunan bilgiler. Yalnızca sunucu yazar ve okur; böylece fiyat tarayıcıdan değiştirilemez.
create table public.link_previews (
  id uuid primary key default gen_random_uuid(),
  requested_by uuid not null references public.profiles (id) on delete cascade,
  url text not null,
  status text not null check (status in ('ok', 'partial', 'unsupported', 'failed')),
  name text,
  image_url text,
  price numeric(14, 2),
  currency text,
  fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index link_previews_url_idx on public.link_previews (url, fetched_at desc);
create index link_previews_rate_idx on public.link_previews (requested_by, created_at desc);

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Yeni hesap açılınca profil satırını oluşturur. Kullanıcı adı uygun değilse boş bırakır, kaydı engellemez.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  wanted text := lower(new.raw_user_meta_data ->> 'username');
  shown text := left(coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    wanted, ''), 40);
begin
  begin
    insert into public.profiles (id, username, display_name) values (new.id, wanted, shown);
  exception when unique_violation or check_violation then
    insert into public.profiles (id, display_name) values (new.id, shown);
  end;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Gizli profiller görünmediği için "bu ad boş mu" sorusunu yalnızca bu işlev cevaplar.
create function public.username_available(candidate text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where username = lower(candidate));
$$;

-- Ziyaretçilerin ürünleri gördüğü tek yol. Fiyatlar gizliyse hiç gönderilmez.
create function public.public_items(profile_username text)
returns table (id uuid, url text, shop text, name text, image_url text, price numeric, currency text,
               price_checked_at timestamptz, status text, got_at date, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, i.url, i.shop, i.name, i.image_url,
         case when p.show_prices then i.price end,
         case when p.show_prices then i.currency end,
         case when p.show_prices then i.price_checked_at end,
         i.status, i.got_at, i.created_at
  from public.items i join public.profiles p on p.id = i.user_id
  where p.username = profile_username and p.is_public
  order by i.created_at desc
  limit 500;
$$;

alter table public.profiles enable row level security;
alter table public.items enable row level security;
alter table public.link_previews enable row level security;

create policy "public or own profile" on public.profiles for select to anon, authenticated
  using (is_public or id = (select auth.uid()));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "read own items" on public.items for select to authenticated
  using (user_id = (select auth.uid()));
create policy "update own items" on public.items for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own items" on public.items for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.profiles, public.items, public.link_previews from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (username, display_name, bio, avatar_path, is_public, show_prices) on public.profiles to authenticated;
grant select, delete on public.items to authenticated;
grant update (name, status, got_at) on public.items to authenticated;
grant all on public.profiles, public.items, public.link_previews to service_role;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.username_available(text), public.public_items(text) to anon, authenticated, service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/webp', 'image/jpeg', 'image/png']);
create policy "read own avatar files" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "add own avatar" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "delete own avatar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
