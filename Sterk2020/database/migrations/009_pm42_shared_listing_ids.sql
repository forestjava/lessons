BEGIN;

ALTER TABLE listings
  ALTER COLUMN id SET DEFAULT nextval('products_id_seq'::regclass);

SELECT setval(
  'products_id_seq'::regclass,
  GREATEST(
    COALESCE((SELECT last_value FROM products_id_seq), 1),
    COALESCE((SELECT MAX(id) FROM products), 0),
    COALESCE((SELECT MAX(id) FROM listings), 0)
  ) + 1,
  false
);

COMMIT;
