BEGIN;
-- Sequence is allocated on insert; training sends serialize on their training row.
ALTER TABLE sb78.chat_messages ADD COLUMN IF NOT EXISTS message_seq bigint GENERATED ALWAYS AS IDENTITY;
CREATE UNIQUE INDEX IF NOT EXISTS chat_messages_group_seq_idx ON sb78.chat_messages(chat_id,message_seq);
ALTER TABLE sb78.chat_members ADD COLUMN IF NOT EXISTS training_last_read_seq bigint NOT NULL DEFAULT 0 CHECK(training_last_read_seq>=0);
GRANT USAGE ON SEQUENCE sb78.chat_messages_message_seq_seq TO sb78_runtime;
COMMIT;
