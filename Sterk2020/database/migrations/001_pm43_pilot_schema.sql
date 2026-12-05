BEGIN;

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

COMMIT;
