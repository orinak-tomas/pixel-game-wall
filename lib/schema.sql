-- Pixel Game Wall schema. Run with: npm run db:migrate
-- Balances are kept in "units": 1 credit = 3 units, 1 pixel = 3 units, 1 AI turn = 1 unit.

create table if not exists users (
  id serial primary key,
  email text unique not null,
  display_name text not null,
  password_hash text not null,
  balance_units integer not null default 0 check (balance_units >= 0),
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  token text primary key,
  user_id integer not null references users(id) on delete cascade,
  expires_at timestamptz not null
);

create table if not exists ledger (
  id serial primary key,
  user_id integer not null references users(id),
  delta_units integer not null,
  reason text not null,
  ref text,
  created_at timestamptz not null default now()
);

create table if not exists payments (
  stripe_session_id text primary key,
  user_id integer not null references users(id),
  amount_cents integer not null,
  credits integer not null,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists plots (
  id serial primary key,
  owner_id integer not null references users(id),
  x integer not null,
  y integer not null,
  w integer not null,
  h integer not null,
  title text not null default 'Untitled game',
  color text not null default '#7c5cff',
  live_version_id integer,
  hidden boolean not null default false,
  plays integer not null default 0,
  created_at timestamptz not null default now(),
  check (x >= 0 and y >= 0 and w >= 1 and h >= 1)
);
create index if not exists plots_xy on plots (x, y);

create table if not exists versions (
  id serial primary key,
  plot_id integer not null references plots(id) on delete cascade,
  version_no integer not null,
  html text not null,
  summary text not null default '',
  created_at timestamptz not null default now(),
  unique (plot_id, version_no)
);

-- The editor chat. The current draft is the newest row that has html.
create table if not exists draft_messages (
  id serial primary key,
  plot_id integer not null references plots(id) on delete cascade,
  role text not null, -- 'user' | 'assistant' | 'system'
  content text not null,
  html text,
  created_at timestamptz not null default now()
);

-- Real cost log for every AI call, to revisit the 3-turns-per-credit rule.
create table if not exists ai_turns (
  id serial primary key,
  user_id integer,
  plot_id integer,
  kind text not null, -- 'generate' | 'moderate'
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  ok boolean not null,
  error text,
  created_at timestamptz not null default now()
);

create table if not exists reports (
  id serial primary key,
  plot_id integer not null references plots(id) on delete cascade,
  reason text not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

-- Game details (added Dec 2026). Logo is a small image stored as a data URL.
alter table plots add column if not exists description text not null default '';
alter table plots add column if not exists categories text[] not null default '{}';
alter table plots add column if not exists logo text;
alter table plots add column if not exists logo_updated_at timestamptz;

-- 1-5 star ratings. One rating per user per game; rating again replaces it.
create table if not exists ratings (
  plot_id integer not null references plots(id) on delete cascade,
  user_id integer not null references users(id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (plot_id, user_id)
);
create index if not exists ratings_plot on ratings (plot_id);

-- Free AI turns that come with a plot (added Dec 2026): 3 per pixel, at most 100.
-- Used before the owner's credits. Plots that existed before this get them too (one-time backfill).
alter table plots add column if not exists free_turns_left integer;
update plots set free_turns_left = least(100, w * h * 3) where free_turns_left is null;
alter table plots alter column free_turns_left set default 0;
alter table plots alter column free_turns_left set not null;
