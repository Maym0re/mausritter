-- docs/rules/purse.md: characters made before the ledger existed get an opening line with their current pips,
-- so every ledger adds up to its purse.
INSERT INTO "pip_entry" ("campaign_id", "character_id", "kind", "delta", "purse_after", "note", "at")
SELECT c."campaign_id", c."id", 'start', c."pips", c."pips", '', c."updated_at"
FROM "character" c
WHERE c."pips" > 0
  AND NOT EXISTS (SELECT 1 FROM "pip_entry" p WHERE p."character_id" = c."id");
