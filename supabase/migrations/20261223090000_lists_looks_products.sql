-- Listeler, profil görünümü ve ortak ürün sayfası.

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  -- items tablosu listeyi sahibiyle birlikte gösterir; böylece ürün başkasının listesine konamaz.
  unique (user_id, id)
);

create function public.limit_lists() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.lists where user_id = new.user_id) >= 30 then
    raise exception 'too many lists' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke execute on function public.limit_lists() from public, anon, authenticated;
create trigger lists_limit before insert on public.lists
  for each row execute function public.limit_lists();

-- Aynı ürünü ekleyen üyelerin buluştuğu kayıt. Yalnızca sunucunun mağazadan kendi okuduğu bilgiyi tutar.
create table public.products (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  url text not null check (url ~ '^https?://' and char_length(url) <= 2048),
  shop text not null,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  image_url text check (image_url ~ '^https://'),
  price numeric(14, 2) check (price > 0),
  currency text check (currency ~ '^[A-Z]{3}$'),
  price_checked_at timestamptz,
  created_at timestamptz not null default now(),
  check ((price is null) = (currency is null))
);

alter table public.items
  add column list_id uuid,
  add column product_id uuid references public.products (id) on delete set null,
  add foreign key (user_id, list_id) references public.lists (user_id, id) on delete set null (list_id);
create index items_list_idx on public.items (user_id, list_id);
create index items_product_idx on public.items (product_id);

-- Mağazanın sayfada bildirdiği asıl ürün adresi.
alter table public.link_previews add column canonical text;

-- Seçenekler src/lib/look.ts ile aynı kalmalı.
alter table public.profiles
  add column look_bg text not null default 'none' check (look_bg in ('none', 'sand', 'ice', 'sage', 'rose', 'night', 'forest', 'wine')),
  add column look_accent text not null default 'green' check (look_accent in ('green', 'blue', 'purple', 'red', 'orange', 'pink')),
  add column look_font text not null default 'plain' check (look_font in ('plain', 'serif', 'round', 'block', 'mono')),
  add column look_effect text not null default 'none' check (look_effect in ('none', 'shine', 'glow', 'wave'));

-- Dönüş sütunları değiştiği için işlev yeniden oluşturulur. Gizli listedeki ürün hiç gönderilmez.
drop function public.public_items(text);
create function public.public_items(profile_username text)
returns table (id uuid, url text, shop text, name text, image_url text, price numeric, currency text,
               price_checked_at timestamptz, price_source text, status text, got_at date, created_at timestamptz,
               list_id uuid, product_id uuid)
language sql stable security definer set search_path = '' as $$
  select i.id, i.url, i.shop, i.name, i.image_url,
         case when p.show_prices then i.price end,
         case when p.show_prices then i.currency end,
         case when p.show_prices then i.price_checked_at end,
         i.price_source, i.status, i.got_at, i.created_at, i.list_id, i.product_id
  from public.items i
  join public.profiles p on p.id = i.user_id
  left join public.lists l on l.id = i.list_id
  where p.username = profile_username and p.is_public and (l.id is null or l.is_public)
  order by i.created_at desc
  limit 500;
$$;

-- Ürün sayfasında adı görünebilecek üyeler: profili ve listesi herkese açık olanlar.
create function public.product_people(product uuid)
returns table (username text, display_name text, avatar_path text, status text)
language sql stable security definer set search_path = '' as $$
  select p.username, p.display_name, p.avatar_path, min(i.status) -- alfabede got önce gelir: birini bile aldıysa almış sayılır
  from public.items i
  join public.profiles p on p.id = i.user_id
  left join public.lists l on l.id = i.list_id
  where i.product_id = product and p.is_public and p.username is not null and (l.id is null or l.is_public)
  group by p.id
  order by max(i.created_at) desc
  limit 200;
$$;

-- Yalnızca gizli profillerde bulunan ürünün sayfası, ekleyenin kendisi dışında kimseye açılmaz.
create function public.product_page(product uuid)
returns table (id uuid, url text, shop text, name text, image_url text, price numeric, currency text, price_checked_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.url, r.shop, r.name, r.image_url, r.price, r.currency, r.price_checked_at
  from public.products r
  where r.id = product and (
    exists (select 1 from public.product_people(product))
    or exists (select 1 from public.items i where i.product_id = product and i.user_id = (select auth.uid())));
$$;

alter table public.lists enable row level security;
alter table public.products enable row level security;

create policy "own lists or public lists of public profiles" on public.lists for select to anon, authenticated
  using (user_id = (select auth.uid())
    or (is_public and exists (select 1 from public.profiles p where p.id = user_id and p.is_public)));
create policy "add own lists" on public.lists for insert to authenticated with check (user_id = (select auth.uid()));
create policy "update own lists" on public.lists for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own lists" on public.lists for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.lists, public.products from anon, authenticated;
grant select on public.lists to anon, authenticated;
grant insert (name, is_public), update (name, is_public), delete on public.lists to authenticated;
grant update (list_id) on public.items to authenticated;
grant update (look_bg, look_accent, look_font, look_effect) on public.profiles to authenticated;
grant all on public.lists, public.products to service_role;

revoke execute on function public.public_items(text), public.product_people(uuid), public.product_page(uuid) from public;
grant execute on function public.public_items(text), public.product_people(uuid), public.product_page(uuid) to anon, authenticated, service_role;
