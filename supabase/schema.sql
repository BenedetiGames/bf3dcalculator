-- =====================================================================
-- BF3DCALCULATOR · esquema do banco (Supabase / PostgreSQL)
-- Rode este arquivo inteiro UMA vez em: Supabase > SQL Editor > New query > Run.
-- Pode rodar de novo sem medo: ele só cria o que ainda não existe.
-- Cada linha pertence a um usuário (user_id) e só o dono enxerga e altera.
-- =====================================================================

-- ---------- configurações (uma linha por usuário) ----------
create table if not exists public.settings (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------- estoque: filamentos e consumíveis ----------
create table if not exists public.inventory_items (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind         text not null check (kind in ('filamento','consumivel')),
  name         text not null,
  category     text,
  brand        text,
  color        text,
  unit         text not null default 'kg',
  price_mode   text not null default 'media' check (price_mode in ('media','ultima','manual')),
  manual_price numeric(12,4),
  life_amount  numeric(12,2),
  life_basis   text check (life_basis in ('hora','peca')),
  min_stock    numeric(12,3),
  active       boolean not null default true,
  notes        text,
  created_at   timestamptz not null default now()
);

-- ---------- movimentações de estoque: compra (+), baixa (-) e ajuste (+/-) ----------
create table if not exists public.stock_moves (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_id     uuid not null references public.inventory_items(id) on delete cascade,
  kind        text not null check (kind in ('compra','baixa','ajuste')),
  moved_on    date not null default current_date,
  qty         numeric(12,3) not null,
  total_price numeric(12,2),
  supplier    text,
  note        text,
  created_at  timestamptz not null default now()
);

-- ---------- catálogo de produtos ----------
create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  category    text,
  description text,
  notes       text,
  material_id uuid references public.inventory_items(id) on delete set null,
  weight_g    numeric(10,2) not null default 0,
  time_h      numeric(8,2)  not null default 0,
  time_m      numeric(8,2)  not null default 0,
  per_plate   integer       not null default 1 check (per_plate >= 1),
  components  numeric(12,4) not null default 0,
  packaging   numeric(12,4),
  labor_min   numeric(8,2)  not null default 0,
  fail_pct    numeric(6,2),
  price       numeric(12,2),
  channel_id  text,
  extras      jsonb not null default '[]'::jsonb,
  photo_paths text[] not null default '{}',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------- vendas ----------
create table if not exists public.sales (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  product_id   uuid references public.products(id) on delete set null,
  product_name text not null,
  sold_on      date not null default current_date,
  qty          integer not null check (qty >= 1),
  price        numeric(12,2) not null,
  channel_id   text,
  channel_name text,
  cost_unit    numeric(12,4) not null default 0,
  fee_unit     numeric(12,4) not null default 0,
  created_at   timestamptz not null default now()
);

create index if not exists stock_moves_item_idx   on public.stock_moves (item_id, moved_on);
create index if not exists products_user_idx      on public.products (user_id, updated_at desc);
create index if not exists sales_user_idx         on public.sales (user_id, sold_on desc);
create index if not exists sales_product_idx      on public.sales (product_id);

-- ---------- atualiza updated_at sozinho ----------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists products_updated_at on public.products;
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists settings_updated_at on public.settings;
create trigger settings_updated_at before update on public.settings
  for each row execute function public.set_updated_at();

-- ---------- segurança: só o dono lê e escreve ----------
alter table public.settings        enable row level security;
alter table public.inventory_items enable row level security;
alter table public.stock_moves     enable row level security;
alter table public.products        enable row level security;
alter table public.sales           enable row level security;

drop policy if exists "dono acessa settings" on public.settings;
create policy "dono acessa settings" on public.settings
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "dono acessa estoque" on public.inventory_items;
create policy "dono acessa estoque" on public.inventory_items
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "dono acessa movimentacoes" on public.stock_moves;
create policy "dono acessa movimentacoes" on public.stock_moves
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "dono acessa produtos" on public.products;
create policy "dono acessa produtos" on public.products
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "dono acessa vendas" on public.sales;
create policy "dono acessa vendas" on public.sales
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- fotos: bucket privado, uma pasta por usuário ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "fotos: dono le" on storage.objects;
create policy "fotos: dono le" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "fotos: dono envia" on storage.objects;
create policy "fotos: dono envia" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "fotos: dono troca" on storage.objects;
create policy "fotos: dono troca" on storage.objects
  for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "fotos: dono apaga" on storage.objects;
create policy "fotos: dono apaga" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
