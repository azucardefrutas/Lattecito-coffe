begin;

create index if not exists gallery_items_category_idx
  on public.gallery_items (category);

commit;
