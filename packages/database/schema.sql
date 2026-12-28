CREATE TABLE IF NOT EXISTS visits (
 id text PRIMARY KEY, url text NOT NULL, domain text NOT NULL, title text,
 visited_at timestamptz NOT NULL, ingested_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS by_time ON visits(visited_at DESC,id);
CREATE INDEX IF NOT EXISTS by_domain ON visits(domain, visited_at DESC);
CREATE INDEX IF NOT EXISTS by_url ON visits(url);
CREATE TABLE IF NOT EXISTS audit (
 at timestamptz NOT NULL DEFAULT now(), client text NOT NULL, tool text NOT NULL, status text NOT NULL, count integer NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), retention integer NOT NULL DEFAULT 90,
 cleared_at timestamptz, ai_enabled boolean NOT NULL DEFAULT true, device_enabled boolean NOT NULL DEFAULT true
);
INSERT INTO settings DEFAULT VALUES ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS removed (url_hash text PRIMARY KEY, until_time timestamptz NOT NULL);
