-- Phase 1b: the account tables that go with invite-only sign-in (§5, §9.5).

create table public.profiles (
    user_id          uuid primary key references auth.users (id) on delete cascade,
    display_name     varchar(100),
    marketing_opt_in boolean not null default false,
    created_at       timestamptz not null default now()
);

-- One row per user; plan_id matches a key in plans.yaml.
create table public.subscriptions (
    user_id                uuid primary key references auth.users (id) on delete cascade,
    plan_id                varchar(30) not null default 'free',
    status                 varchar(20) not null default 'active'
                           check (status in ('active', 'trialing', 'past_due', 'canceled')),
    source                 varchar(20) not null default 'stripe'
                           check (source in ('stripe', 'app_store', 'play_store')),
    stripe_customer_id     varchar(50) unique,
    stripe_subscription_id varchar(50) unique,
    current_period_end     timestamptz,
    cancel_at_period_end   boolean not null default false,
    updated_at             timestamptz not null default now()
);

-- Per-user exceptions: beta access, complimentary accounts, promotions, grandfathering.
create table public.entitlement_overrides (
    id          serial primary key,
    user_id     uuid not null references auth.users (id) on delete cascade,
    feature_id  varchar(50) not null,   -- key in features.yaml
    value       jsonb not null check (jsonb_typeof(value) in ('boolean', 'number')),
    reason      varchar(200) not null,
    expires_at  timestamptz,
    created_at  timestamptz not null default now()
);
create index entitlement_overrides_user_idx on public.entitlement_overrides (user_id);

-- Signed-in users read their own rows and change only their profile details. Everything else is
-- written by the server, which uses the service role.
alter table public.profiles              enable row level security;
alter table public.subscriptions         enable row level security;
alter table public.entitlement_overrides enable row level security;

revoke all on public.profiles, public.subscriptions, public.entitlement_overrides from anon, authenticated;
revoke all on sequence public.entitlement_overrides_id_seq from anon, authenticated;
grant select on public.profiles, public.subscriptions, public.entitlement_overrides to authenticated;
grant update (display_name, marketing_opt_in) on public.profiles to authenticated;

create policy "read own profile" on public.profiles
    for select to authenticated using ((select auth.uid()) = user_id);
create policy "change own profile" on public.profiles
    for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "read own subscription" on public.subscriptions
    for select to authenticated using ((select auth.uid()) = user_id);
create policy "read own overrides" on public.entitlement_overrides
    for select to authenticated using ((select auth.uid()) = user_id);

-- Every new account starts with a profile and the free plan.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
    insert into public.profiles (user_id) values (new.id);
    insert into public.subscriptions (user_id) values (new.id);
    return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

-- Accounts made before this migration.
insert into public.profiles (user_id) select id from auth.users;
insert into public.subscriptions (user_id) select id from auth.users;
