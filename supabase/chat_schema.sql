create table if not exists public.chat_users (
  user_id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_conversations (
  id text primary key,
  user_id text not null references public.chat_users (user_id) on delete cascade,
  title text not null default 'New chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chat_conversations_user_updated_idx
  on public.chat_conversations (user_id, updated_at desc);

create table if not exists public.chat_messages (
  id text primary key,
  user_id text not null references public.chat_users (user_id) on delete cascade,
  conversation_id text not null references public.chat_conversations (id) on delete cascade,
  sender text not null check (sender in ('user', 'admin')),
  text text not null,
  time text not null,
  attachments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_user_conversation_created_idx
  on public.chat_messages (user_id, conversation_id, created_at asc);
