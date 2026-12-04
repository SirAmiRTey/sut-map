CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name_fa TEXT NOT NULL,
  default_icon_key TEXT NOT NULL DEFAULT 'mission_letter',
  default_color TEXT NOT NULL DEFAULT '#FFD166',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT categories_color_hex_chk CHECK (default_color ~ '^#[0-9A-Fa-f]{6}$')
);

CREATE TABLE IF NOT EXISTS admins (
  id SERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'editor',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ,
  CONSTRAINT admins_role_chk CHECK (role IN ('superadmin', 'editor'))
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id TEXT PRIMARY KEY,
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS admin_sessions_admin_idx ON admin_sessions (admin_id);

CREATE TABLE IF NOT EXISTS locations (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  official_name TEXT NOT NULL,
  normalized_official_name TEXT NOT NULL,
  compact_official_name TEXT NOT NULL,
  pdf_code TEXT,
  grid_ref TEXT,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  x_norm DOUBLE PRECISION NOT NULL,
  y_norm DOUBLE PRECISION NOT NULL,
  icon_key TEXT NOT NULL DEFAULT 'mission_letter',
  blip_color TEXT NOT NULL DEFAULT '#FFD166',
  min_zoom_tier INTEGER NOT NULL DEFAULT 1,
  priority INTEGER NOT NULL DEFAULT 50,
  description TEXT,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by_admin_id INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT locations_x_norm_chk CHECK (x_norm >= 0 AND x_norm <= 1),
  CONSTRAINT locations_y_norm_chk CHECK (y_norm >= 0 AND y_norm <= 1),
  CONSTRAINT locations_zoom_tier_chk CHECK (min_zoom_tier IN (1, 2, 3)),
  CONSTRAINT locations_priority_chk CHECK (priority >= 0 AND priority <= 100),
  CONSTRAINT locations_color_hex_chk CHECK (blip_color ~ '^#[0-9A-Fa-f]{6}$')
);

CREATE INDEX IF NOT EXISTS locations_category_idx ON locations (category_id);
CREATE INDEX IF NOT EXISTS locations_published_idx ON locations (is_published);
CREATE INDEX IF NOT EXISTS locations_norm_name_trgm_idx ON locations USING GIN (normalized_official_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS locations_compact_name_trgm_idx ON locations USING GIN (compact_official_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS locations_pdf_code_trgm_idx ON locations USING GIN (pdf_code gin_trgm_ops);

CREATE TABLE IF NOT EXISTS location_aliases (
  id SERIAL PRIMARY KEY,
  location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  alias TEXT NOT NULL,
  normalized_alias TEXT NOT NULL,
  compact_alias TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS location_aliases_loc_norm_uniq ON location_aliases (location_id, normalized_alias);
CREATE INDEX IF NOT EXISTS location_aliases_loc_idx ON location_aliases (location_id);
CREATE INDEX IF NOT EXISTS location_aliases_norm_trgm_idx ON location_aliases USING GIN (normalized_alias gin_trgm_ops);
CREATE INDEX IF NOT EXISTS location_aliases_compact_trgm_idx ON location_aliases USING GIN (compact_alias gin_trgm_ops);

CREATE TABLE IF NOT EXISTS location_photos (
  id SERIAL PRIMARY KEY,
  location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  thumb_path TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  blur_data_url TEXT NOT NULL,
  caption TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_cover BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS location_photos_loc_idx ON location_photos (location_id);
CREATE UNIQUE INDEX IF NOT EXISTS location_photos_single_cover_idx ON location_photos (location_id) WHERE is_cover = TRUE;
