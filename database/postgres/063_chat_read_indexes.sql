BEGIN;
-- Directional unread lookup and stable pagination for equal timestamps.
CREATE INDEX IF NOT EXISTS chat_members_active_user_idx ON sb78.chat_members(user_id,chat_id) WHERE left_at IS NULL;
CREATE INDEX IF NOT EXISTS chat_messages_order_idx ON sb78.chat_messages(chat_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS chat_messages_unread_sender_idx ON sb78.chat_messages(chat_id,sender_user_id,created_at,id) WHERE deleted_at IS NULL AND NOT(source_payload ? 'readAt');
CREATE INDEX IF NOT EXISTS chat_messages_visible_seq_idx ON sb78.chat_messages(chat_id,message_seq) INCLUDE(sender_user_id) WHERE deleted_at IS NULL AND NOT moderation_hidden;
COMMIT;
