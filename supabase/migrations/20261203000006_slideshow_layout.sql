-- Slideshow becomes a selectable gallery layout (brief: masonry, justified, grid, editorial, slideshow).
alter table public.events drop constraint if exists events_gallery_layout_check;
alter table public.events add constraint events_gallery_layout_check
  check (gallery_layout in ('masonry', 'justified', 'grid', 'editorial', 'slideshow'));
