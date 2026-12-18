BEGIN;
-- Migration 001 grants broad privileges when replayed over a populated schema.
-- Reconcile the three objects to their original incremental grants (005/030/036).
-- No application row, sequence value, or existing notification is changed.
REVOKE DELETE ON sb78.notifications FROM sb78_runtime;
REVOKE SELECT ON SEQUENCE sb78.city_meeting_messages_message_seq_seq FROM sb78_runtime;
REVOKE SELECT ON SEQUENCE sb78.chat_messages_message_seq_seq FROM sb78_runtime;
COMMIT;
