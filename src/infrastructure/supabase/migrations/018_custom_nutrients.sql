create table custom_nutrients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  normalized_name text not null check (length(trim(normalized_name)) > 0),
  default_unit text,
  created_at timestamptz not null default now(),
  unique (user_id, normalized_name)
);

alter table custom_nutrients enable row level security;

create policy "custom_nutrients_owner_all" on custom_nutrients for all to authenticated
using (auth.uid() = user_id) with check (auth.uid() = user_id);
