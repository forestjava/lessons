CREATE TABLE IF NOT EXISTS products (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    price NUMERIC(12,2) NOT NULL CHECK (price >= 0),
    city TEXT NOT NULL,
    category TEXT NOT NULL,
    image TEXT NOT NULL DEFAULT ''
);

INSERT INTO products (id, title, price, city, category, image)
VALUES
(1, 'Уютная квартира с видом на море', 650, 'Bar', 'Недвижимость', 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=700&q=80'),
(2, 'iPhone 13, 128 GB', 280, 'Budva', 'Электроника', 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&w=700&q=80'),
(3, 'Диван раскладной, почти новый', 190, 'Podgorica', 'Мебель', 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=700&q=80'),
(4, 'Сантехник — выезд по побережью', 25, 'Bar', 'Сантехника', 'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=700&q=80'),
(5, 'Volkswagen Golf 6 · 2011', 5900, 'Tivat', 'Транспорт', 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=700&q=80'),
(6, 'Профессиональная уборка квартир', 35, 'Kotor', 'Уборка', 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=700&q=80'),
(7, 'Набор инструментов для дома', 45, 'Sutomore', 'Товары для дома', 'https://images.unsplash.com/photo-1581147036324-c1c89c2c8a39?auto=format&fit=crop&w=700&q=80'),
(8, 'Перевозка вещей и небольшие переезды', 20, 'Herceg Novi', 'Перевозки', 'https://images.unsplash.com/photo-1600518464441-9306b1b9d7c5?auto=format&fit=crop&w=700&q=80')
ON CONFLICT (id) DO NOTHING;

SELECT setval(
    pg_get_serial_sequence('products', 'id'),
    GREATEST((SELECT COALESCE(MAX(id), 1) FROM products), 1),
    true
);

-- ПМ-43: схема базы данных пилота

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    contact TEXT NOT NULL,
    is_admin BOOLEAN NOT NULL DEFAULT FALSE,
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'blocked')),
    charter_accepted_at TIMESTAMPTZ,
    charter_version TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
        (charter_accepted_at IS NULL AND charter_version IS NULL)
        OR
        (charter_accepted_at IS NOT NULL AND charter_version IS NOT NULL)
    )
);

CREATE TABLE IF NOT EXISTS listings (
    id SERIAL PRIMARY KEY,
    author_id INTEGER NOT NULL REFERENCES users(id),
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    photo TEXT NOT NULL DEFAULT '',
    price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
    city TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS requests (
    id SERIAL PRIMARY KEY,
    author_id INTEGER NOT NULL REFERENCES users(id),
    description TEXT NOT NULL,
    city TEXT NOT NULL,
    budget NUMERIC(12,2) CHECK (budget IS NULL OR budget >= 0),
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS contacts (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    listing_id INTEGER REFERENCES listings(id),
    request_id INTEGER REFERENCES requests(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
        (listing_id IS NOT NULL AND request_id IS NULL)
        OR
        (listing_id IS NULL AND request_id IS NOT NULL)
    )
);

CREATE TABLE IF NOT EXISTS events (
    id SERIAL PRIMARY KEY,
    event_type TEXT NOT NULL,
    user_id INTEGER REFERENCES users(id),
    listing_id INTEGER REFERENCES listings(id),
    request_id INTEGER REFERENCES requests(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
        listing_id IS NULL OR request_id IS NULL
    )
);

CREATE INDEX IF NOT EXISTS idx_listings_author
    ON listings(author_id);

CREATE INDEX IF NOT EXISTS idx_listings_city_status
    ON listings(city, status);

CREATE INDEX IF NOT EXISTS idx_requests_author
    ON requests(author_id);

CREATE INDEX IF NOT EXISTS idx_requests_city_status
    ON requests(city, status);

CREATE INDEX IF NOT EXISTS idx_contacts_user
    ON contacts(user_id);

CREATE INDEX IF NOT EXISTS idx_contacts_listing
    ON contacts(listing_id);

CREATE INDEX IF NOT EXISTS idx_contacts_request
    ON contacts(request_id);

CREATE INDEX IF NOT EXISTS idx_events_type
    ON events(event_type);

CREATE INDEX IF NOT EXISTS idx_events_created
    ON events(created_at);
