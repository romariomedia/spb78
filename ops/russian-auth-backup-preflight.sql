-- Operator-only aggregate diagnostics; no credentials or account IDs in output.
BEGIN READ ONLY;
WITH identities AS (
 SELECT provider_user_id FROM sb78.user_identities WHERE provider='supabase'
), matched AS (
 SELECT a.id FROM auth.users a JOIN identities i ON i.provider_user_id=a.id::text
)
SELECT (SELECT count(*) FROM auth.users) AS auth_accounts,
 (SELECT count(*) FROM identities) AS sportbuddy_identities,
 (SELECT count(*) FROM matched) AS matched_accounts,
 (SELECT count(*) FROM auth.users a WHERE NOT EXISTS(SELECT 1 FROM matched m WHERE m.id=a.id)) AS unlinked_auth_accounts,
 (SELECT count(*) FROM identities i WHERE NOT EXISTS(SELECT 1 FROM auth.users a WHERE a.id::text=i.provider_user_id)) AS missing_auth_accounts;
ROLLBACK;
