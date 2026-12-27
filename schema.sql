create table if not exists users (
  id bigint generated always as identity primary key,
  username text not null unique,
  password text not null,
  name text not null,
  first_name text not null default '',
  last_name text not null default '',
  sig_opts jsonb not null default '{}'::jsonb,
  sig_image text not null default '',
  role text not null check (role in ('HEAD','PCQI')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- กรณีสร้างตาราง users ไปแล้ว ให้รัน 4 บรรทัดนี้เพิ่มคอลัมน์
alter table users add column if not exists first_name text not null default '';
alter table users add column if not exists last_name text not null default '';
alter table users add column if not exists sig_opts jsonb not null default '{}'::jsonb;
alter table users add column if not exists sig_image text not null default '';

create table if not exists signatures (
  id bigint generated always as identity primary key,
  file_id text not null,
  name text not null,
  role text not null check (role in ('HEAD','PCQI')),
  page int not null,
  signed_at timestamptz not null default now()
);

create table if not exists rejections (
  id bigint generated always as identity primary key,
  file_id text not null,
  name text not null,
  role text not null check (role in ('HEAD','PCQI')),
  reason text not null default '',
  rejected_at timestamptz not null default now()
);

create table if not exists locks (
  file_id text primary key,
  owner text not null,
  name text not null,
  expires_at timestamptz not null
);

create table if not exists sig_positions (
  username text not null,
  folder_id text not null,
  presets jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (username, folder_id)
);

alter table users enable row level security;
alter table signatures enable row level security;
alter table rejections enable row level security;
alter table locks enable row level security;
alter table sig_positions enable row level security;
