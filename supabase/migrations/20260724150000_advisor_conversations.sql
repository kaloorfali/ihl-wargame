-- Server-side persistence of per-user AI advisor conversations
-- (Chat / Create / Learn message histories plus the active learn session),
-- so chats survive reloads and follow the user across devices.

create table if not exists public.advisor_conversations (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    mode text not null check (mode in ('CHAT', 'CREATE', 'LEARN')),
    messages jsonb not null default '[]'::jsonb,
    learn_session jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint advisor_conversations_user_mode_unique unique (user_id, mode),
    -- Size guards: the client trims to the newest 200 messages, but cap the
    -- payload server-side so a hostile client cannot bloat the table.
    constraint advisor_conversations_messages_size check (pg_column_size(messages) <= 2097152),
    constraint advisor_conversations_learn_session_size check (
        learn_session is null or pg_column_size(learn_session) <= 1048576
    )
);

create index if not exists advisor_conversations_user_idx
    on public.advisor_conversations (user_id);

alter table public.advisor_conversations enable row level security;

create policy "advisor_conversations_select_own"
    on public.advisor_conversations
    for select
    to authenticated
    using ((select auth.uid()) = user_id);

create policy "advisor_conversations_insert_own"
    on public.advisor_conversations
    for insert
    to authenticated
    with check ((select auth.uid()) = user_id);

create policy "advisor_conversations_update_own"
    on public.advisor_conversations
    for update
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

create policy "advisor_conversations_delete_own"
    on public.advisor_conversations
    for delete
    to authenticated
    using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.advisor_conversations to authenticated;
