-- ADR 0016: when an asset that lives in object storage is deleted (directly or by cascade from its campaign),
-- remember its key in the same transaction; the object is deleted later by sweepTombstones().
CREATE OR REPLACE FUNCTION asset_blob_tombstone() RETURNS trigger AS $$
BEGIN
  IF OLD.storage_key IS NOT NULL THEN
    INSERT INTO blob_tombstone (key) VALUES (OLD.storage_key) ON CONFLICT (key) DO NOTHING;
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER asset_blob_tombstone AFTER DELETE ON asset FOR EACH ROW EXECUTE FUNCTION asset_blob_tombstone();
