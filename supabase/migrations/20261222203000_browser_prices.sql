-- Fiyatın nereden okunduğu: mağazanın sayfasından sunucu mu okudu, üyenin tarayıcısı mı gönderdi.
alter table public.items add column price_source text not null default 'server' check (price_source in ('server', 'browser'));
alter table public.link_previews add column source text not null default 'server' check (source in ('server', 'browser'));

-- Dönüş sütunları değiştiği için işlev yeniden oluşturulur.
drop function public.public_items(text);
create function public.public_items(profile_username text)
returns table (id uuid, url text, shop text, name text, image_url text, price numeric, currency text,
               price_checked_at timestamptz, price_source text, status text, got_at date, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, i.url, i.shop, i.name, i.image_url,
         case when p.show_prices then i.price end,
         case when p.show_prices then i.currency end,
         case when p.show_prices then i.price_checked_at end,
         i.price_source, i.status, i.got_at, i.created_at
  from public.items i join public.profiles p on p.id = i.user_id
  where p.username = profile_username and p.is_public
  order by i.created_at desc
  limit 500;
$$;
revoke execute on function public.public_items(text) from public;
grant execute on function public.public_items(text) to anon, authenticated, service_role;
