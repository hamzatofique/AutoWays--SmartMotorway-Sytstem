-- AutoWays Day 6: proof that an index helps (for your viva).
-- Everything runs inside a transaction that is ROLLED BACK at the end, so no data changes.
-- Run it in the Neon SQL Editor as ONE script, then compare the two "Execution Time" lines.

BEGIN;
ALTER TABLE Toll_Transit_Trip DISABLE TRIGGER USER;

-- 60,000 fake completed trips spread over the last 90 days
INSERT INTO Toll_Transit_Trip (mtag_id, entry_lane_id, exit_lane_id, entry_time, exit_time,
                               computed_avg_speed_kmh, toll_deducted, trip_status)
SELECT 1 + (g % 10), 1 + (g % 18), 1 + ((g + 5) % 18),
       NOW() - (g % 90) * INTERVAL '1 day' - INTERVAL '3 hours',
       NOW() - (g % 90) * INTERVAL '1 day',
       100, 500, 'Completed'
FROM generate_series(1, 60000) g;
ANALYZE Toll_Transit_Trip;

-- Query: all trips of one M-Tag in the last 7 days
-- 1) WITHOUT the index
DROP INDEX IF EXISTS idx_trip_mtag;
EXPLAIN ANALYZE
SELECT * FROM Toll_Transit_Trip
WHERE mtag_id = 3 AND entry_time > NOW() - INTERVAL '7 days';

-- 2) WITH the index
CREATE INDEX idx_trip_mtag ON Toll_Transit_Trip (mtag_id, entry_time DESC);
ANALYZE Toll_Transit_Trip;
EXPLAIN ANALYZE
SELECT * FROM Toll_Transit_Trip
WHERE mtag_id = 3 AND entry_time > NOW() - INTERVAL '7 days';

ROLLBACK;   -- undo everything: fake rows, dropped/created index, trigger switch