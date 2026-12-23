-- Privacy: AI advisor chats must not be stored anywhere. Drop the per-user
-- conversation table introduced in 20260724150000 and every chat stored in it.
-- Conversations now live only in client memory and vanish on reload/clear.

drop table if exists public.advisor_conversations;
