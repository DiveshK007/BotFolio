-- #94 web push: where to reach a bot's owner, and which alerts already went out (at most one per kind per bot per
-- IST day). Never anon-readable: an endpoint plus its keys is enough to send that browser a notification.

create table push_subscriptions (
  id            bigint generated always as identity primary key,
  owner_wallet  eth_address not null,                       -- a bot's owner_wallet, from the caller's sign-in
  endpoint      text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh        text not null check (p256dh ~ '^[A-Za-z0-9_-]{1,200}$'),
  auth          text not null check (auth ~ '^[A-Za-z0-9_-]{1,100}$'),
  created_at    timestamptz not null default now(),
  last_error    text                                        -- last failed send (status code), null after a good one
);
comment on table push_subscriptions is 'Browser push subscriptions of bot owners (#94). Removed when the push service answers 404/410.';

create table push_sent (
  bot_id   bigint not null references bots(id),
  kind     text not null check (kind in ('big_move', 'daily_call', 'v2')),
  day      int not null,                                    -- IST day number
  sent_at  timestamptz not null default now(),
  primary key (bot_id, kind, day)
);
comment on table push_sent is 'One row per alert sent: the claim that keeps it to one per kind per bot per IST day (#94).';

-- #94 an owner's push subscriptions
create index push_subscriptions_owner_idx on push_subscriptions (owner_wallet);

-- Deny by default, as 0001: RLS with no policies, and no grants to the API roles.
alter table push_subscriptions enable row level security;
alter table push_sent enable row level security;

do $$
declare
  api_role text;
begin
  for api_role in select rolname from pg_roles where rolname in ('anon', 'authenticated') loop
    execute format('revoke all on push_subscriptions, push_sent from %I', api_role);
  end loop;
end
$$;
