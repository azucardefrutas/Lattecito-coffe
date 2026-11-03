begin;

create table if not exists public.gallery_categories (
  key text primary key
    check (char_length(key) between 2 and 64 and key ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null
    check (char_length(btrim(name)) between 2 and 50),
  sort_order integer not null default 0
    check (sort_order between 0 and 1000000),
  created_by text not null
    check (char_length(btrim(created_by)) between 3 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists gallery_categories_name_unique_idx
  on public.gallery_categories (lower(btrim(name)));

insert into public.gallery_categories (key, name, sort_order, created_by)
values
  ('local', 'Nuestro espacio', 0, 'system'),
  ('bebidas', 'Bebidas', 1, 'system'),
  ('alimentos', 'Alimentos', 2, 'system'),
  ('equipo', 'Equipo', 3, 'system'),
  ('eventos', 'Eventos', 4, 'system'),
  ('otro', 'Otros momentos', 5, 'system')
on conflict (key) do nothing;

alter table public.gallery_items
  drop constraint if exists gallery_items_category_check;

alter table public.gallery_items
  drop constraint if exists gallery_items_category_fkey;

alter table public.gallery_items
  add constraint gallery_items_category_fkey
  foreign key (category) references public.gallery_categories(key)
  on update cascade on delete restrict;

alter table public.gallery_categories enable row level security;
revoke all on table public.gallery_categories from public, anon, authenticated;
grant select, insert, update, delete on table public.gallery_categories to service_role;

commit;
