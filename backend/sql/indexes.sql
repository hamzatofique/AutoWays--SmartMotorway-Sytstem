-- AutoWays Day 6: indexes. PRIMARY KEY / UNIQUE columns are already indexed by PostgreSQL;
-- these cover the foreign keys and filters our queries actually use.
-- Safe to re-run.

-- trips: look up by tag, by lane, by time; fast "who is on the road right now?"
CREATE INDEX IF NOT EXISTS idx_trip_mtag      ON Toll_Transit_Trip (mtag_id, entry_time DESC);
CREATE INDEX IF NOT EXISTS idx_trip_entry_lane ON Toll_Transit_Trip (entry_lane_id);
CREATE INDEX IF NOT EXISTS idx_trip_exit_lane  ON Toll_Transit_Trip (exit_lane_id);
CREATE INDEX IF NOT EXISTS idx_trip_exit_time  ON Toll_Transit_Trip (exit_time);
CREATE INDEX IF NOT EXISTS idx_trip_open       ON Toll_Transit_Trip (mtag_id) WHERE trip_status = 'In Transit';

-- challans
CREATE INDEX IF NOT EXISTS idx_challan_vehicle ON E_Challan_Ticket (vehicle_id);
CREATE INDEX IF NOT EXISTS idx_challan_unpaid  ON E_Challan_Ticket (issued_at DESC) WHERE payment_status = 'Unpaid';
CREATE INDEX IF NOT EXISTS idx_challan_trip    ON E_Challan_Ticket (trip_id);

-- ownership lookups used by login security and the motorist portal
CREATE INDEX IF NOT EXISTS idx_vehicle_motorist ON Registered_Vehicle (motorist_id);
CREATE INDEX IF NOT EXISTS idx_mtag_vehicle     ON MTag_Account (vehicle_id);
CREATE INDEX IF NOT EXISTS idx_topup_mtag       ON MTag_Topup_Payment (mtag_id, paid_at DESC);

-- patrol side
CREATE INDEX IF NOT EXISTS idx_dispatch_incident ON Incident_Rescue_Dispatch (incident_id);
CREATE INDEX IF NOT EXISTS idx_dispatch_unit     ON Incident_Rescue_Dispatch (unit_id);
CREATE INDEX IF NOT EXISTS idx_shift_officer     ON Patrol_Shift_Assignment (officer_id, start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_shift_unit        ON Patrol_Shift_Assignment (unit_id);
CREATE INDEX IF NOT EXISTS idx_incident_open     ON Highway_Incident (reported_at DESC) WHERE status <> 'Cleared';
CREATE INDEX IF NOT EXISTS idx_maint_unit        ON Fleet_Maintenance_Record (unit_id, performed_on DESC);
CREATE INDEX IF NOT EXISTS idx_weight_vehicle    ON Axle_Weight_Log (vehicle_id);