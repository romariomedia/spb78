BEGIN;
CREATE INDEX IF NOT EXISTS feed_visible_comments_page_idx
 ON sb78.feed_comments(post_id,publication_consent_version,created_at DESC,id DESC)
 WHERE status='active';
CREATE INDEX IF NOT EXISTS feed_visible_posts_cursor_idx
 ON sb78.feed_posts(publication_consent_version,id,created_at)
 WHERE status='active' AND legacy_media_url IS NULL;
COMMIT;
