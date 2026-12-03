-- Reference data for local development. Safe to run in production too:
-- contains only neutral starter categories (no fake events or photos).
-- Sample events/photos are created by `npm run sample:seed` and are flagged is_sample = true.
insert into public.categories (name, slug, position) values
  ('Festival', 'festival', 1),
  ('Concert', 'concert', 2),
  ('Sport', 'sport', 3),
  ('Corporate', 'corporate', 4),
  ('Nightlife', 'nightlife', 5)
on conflict (slug) do nothing;
