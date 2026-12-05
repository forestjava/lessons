BEGIN;

ALTER TABLE listings
  ALTER COLUMN id SET DEFAULT nextval('products_id_seq'::regclass);

SELECT setval(
  'products_id_seq'::regclass,
  GREATEST(
    COALESCE((SELECT MAX(id) FROM products), 0),
    COALESCE((SELECT MAX(id) FROM listings), 0)
  ) + 1,
  false
);

GRANT USAGE, SELECT ON SEQUENCE products_id_seq TO sterkuser;

COMMIT;
