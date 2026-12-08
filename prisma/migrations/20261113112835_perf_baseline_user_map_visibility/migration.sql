-- Perf baseline (seeded 2026-11): map-users route on seeded 5k users went
-- from Bitmap Heap Scan on profileVisibility-only (heap filter removed 1512
-- rows, ~1.4ms) to Bitmap Heap Scan with a 3-column bitmap condition (heap
-- filter removes 16 rows, ~0.68ms). Before/after plans in
-- docs/perf/baseline-2026-11-seeded.md. Additive only (CREATE INDEX);
-- no DROP/ALTER. Large-table note: run as CREATE INDEX CONCURRENTLY during
-- a supervised deploy if User is large at prod cutover.
CREATE INDEX "User_profileVisibility_locationVisibility_showOnMap_idx" ON "User"("profileVisibility", "locationVisibility", "showOnMap");
