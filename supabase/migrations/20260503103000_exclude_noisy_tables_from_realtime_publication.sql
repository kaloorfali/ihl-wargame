-- Exclude write-heavy operational tables from Supabase Realtime table
-- replication. The app uses Realtime Broadcast/Presence channels for presenter
-- mode; it does not subscribe to postgres_changes for these tables.
--
-- This migration is intentionally no-op safe:
-- - if the publication does not exist, it does nothing
-- - if a table is not in the publication, it does nothing
-- - if supabase_realtime is configured FOR ALL TABLES, it raises a notice
--   instead of rewriting the publication table list automatically

DO $$
DECLARE
    v_target RECORD;
    v_pub_all_tables BOOLEAN;
BEGIN
    SELECT p.puballtables
    INTO v_pub_all_tables
    FROM pg_publication p
    WHERE p.pubname = 'supabase_realtime';

    IF NOT FOUND THEN
        RAISE NOTICE 'Publication supabase_realtime does not exist; skipping noisy-table exclusion.';
        RETURN;
    END IF;

    IF v_pub_all_tables THEN
        RAISE NOTICE 'Publication supabase_realtime is configured FOR ALL TABLES; review manually before narrowing it.';
        RETURN;
    END IF;

    FOR v_target IN
        SELECT pt.schemaname, pt.tablename
        FROM pg_publication_tables pt
        WHERE pt.pubname = 'supabase_realtime'
          AND pt.schemaname = 'public'
          AND pt.tablename IN (
              'api_usage_log',
              'cloud_save_slots',
              'presenter_state_checkpoints',
              'rate_limit_counter',
              'scenario_snapshots'
          )
    LOOP
        EXECUTE format(
            'ALTER PUBLICATION supabase_realtime DROP TABLE %I.%I',
            v_target.schemaname,
            v_target.tablename
        );
        RAISE NOTICE 'Removed %.% from supabase_realtime publication.', v_target.schemaname, v_target.tablename;
    END LOOP;
END;
$$;
