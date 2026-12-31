-- Motovance shop: run this once in Supabase > SQL Editor, then run seed.sql.

create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null check (length(name) between 1 and 120),
  category text not null,
  description text not null default '',
  price integer check (price > 0),            -- whole taka; null = price on request
  image text not null default '',
  active boolean not null default true,
  in_stock boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no bigint generated always as identity (start with 1001) unique,
  request_id uuid not null unique,            -- a retried order is never saved twice
  customer_name text not null,
  phone text not null,
  address text not null,
  district text not null,
  note text not null default '',
  status text not null default 'new'
    check (status in ('new','confirmed','shipped','delivered','cancelled')),
  delivery_fee integer check (delivery_fee >= 0),
  created_at timestamptz not null default now()
);
create index orders_phone_idx on public.orders (phone, created_at);

create table public.order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders on delete cascade,
  product_id uuid references public.products on delete set null,
  name text not null,
  qty integer not null check (qty between 1 and 50),
  unit_price integer check (unit_price > 0)
);
create index order_items_order_idx on public.order_items (order_id);

create table public.admins (
  user_id uuid primary key references auth.users on delete cascade
);

create function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.admins where user_id = (select auth.uid())) $$;

alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.admins enable row level security;

create policy "anyone reads active products" on public.products
  for select to anon, authenticated using (active or (select public.is_admin()));
create policy "admins add products" on public.products
  for insert to authenticated with check ((select public.is_admin()));
create policy "admins edit products" on public.products
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admins read orders" on public.orders
  for select to authenticated using ((select public.is_admin()));
create policy "admins edit orders" on public.orders
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admins read items" on public.order_items
  for select to authenticated using ((select public.is_admin()));
create policy "admins edit items" on public.order_items
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

revoke all on public.products, public.orders, public.order_items, public.admins from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on public.products to anon, authenticated;
grant insert, update on public.products to authenticated;
grant select on public.orders, public.order_items to authenticated;
grant update (status, delivery_fee) on public.orders to authenticated;
grant update (unit_price) on public.order_items to authenticated;

-- Customers can only create orders through this function. Prices come from the
-- database, never from the browser.
create function public.place_order(
  p_request_id uuid, p_name text, p_phone text, p_address text,
  p_district text, p_note text, p_items jsonb
) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_no bigint;
  v_id uuid;
  v_item record;
  v_product public.products;
begin
  select order_no into v_no from public.orders where request_id = p_request_id;
  if found then return v_no; end if;

  if p_request_id is null then raise exception 'Missing request id'; end if;
  if coalesce(length(trim(p_name)), 0) not between 2 and 100 then
    raise exception 'Enter your name'; end if;
  if coalesce(p_phone, '') !~ '^01[3-9][0-9]{8}$' then
    raise exception 'Enter a valid 11-digit mobile number'; end if;
  if coalesce(length(trim(p_address)), 0) not between 8 and 500 then
    raise exception 'Enter your full address'; end if;
  if coalesce(length(trim(p_district)), 0) not between 2 and 60 then
    raise exception 'Enter your district'; end if;
  if length(coalesce(p_note, '')) > 500 then raise exception 'Note is too long'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'Your cart is empty'; end if;
  -- One order at a time per phone, so the limit below cannot be raced.
  perform pg_advisory_xact_lock(hashtext(p_phone));
  if (select count(*) from public.orders
      where phone = p_phone and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many orders from this number. Please try again in an hour'; end if;

  insert into public.orders (request_id, customer_name, phone, address, district, note)
  values (p_request_id, trim(p_name), p_phone, trim(p_address), trim(p_district), trim(coalesce(p_note, '')))
  returning id, order_no into v_id, v_no;

  for v_item in
    select x.product_id, sum(x.qty)::integer as qty
    from jsonb_to_recordset(p_items) as x(product_id uuid, qty integer)
    group by x.product_id
  loop
    select * into v_product from public.products where id = v_item.product_id and active;
    if not found then raise exception 'A product in your cart is no longer sold'; end if;
    if not v_product.in_stock then raise exception '% is out of stock', v_product.name; end if;
    if v_item.qty is null or v_item.qty not between 1 and 50 then
      raise exception 'Quantity must be between 1 and 50'; end if;
    insert into public.order_items (order_id, product_id, name, qty, unit_price)
    values (v_id, v_product.id, v_product.name, v_item.qty, v_product.price);
  end loop;
  return v_no;
end $$;

revoke all on function public.place_order(uuid,text,text,text,text,text,jsonb) from public;
grant execute on function public.place_order(uuid,text,text,text,text,text,jsonb) to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- Photos uploaded from the admin page.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 2097152, array['image/jpeg']);
create policy "admins upload product images" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and (select public.is_admin()));
