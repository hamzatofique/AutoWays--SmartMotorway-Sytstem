-- AutoWays Day 3: stored functions + triggers.
-- Run order: schema.sql -> seed.sql -> functions_triggers.sql -> auth.sql -> roles.sql -> views.sql -> indexes.sql
-- Safe to re-run (CREATE OR REPLACE / DROP TRIGGER IF EXISTS).
-- NOTE: run seed.sql BEFORE this file. If you re-run seed.sql later, the triggers
-- will fire on it; wrap the seed in:  SET session_replication_role = replica;  ...  RESET session_replication_role;
--
-- Trigger functions are NOT SECURITY DEFINER on purpose: they run with the caller's
-- rights, which is exactly what roles.sql grants (e.g. role_toll can insert challans
-- and update demerit points because the exit trigger needs to).

-- =====================================================================
-- 1. TOLL FARE LOOKUP
-- =====================================================================

-- distance + tariff for an entry-lane -> exit-lane trip of one vehicle class
CREATE OR REPLACE FUNCTION fn_trip_tariff(p_entry_lane INT, p_exit_lane INT, p_vclass INT)
RETURNS TABLE (distance_km NUMERIC, standard_toll NUMERIC, peak_surcharge NUMERIC)
LANGUAGE sql STABLE AS $$
  SELECT t.distance_km, t.standard_toll_amount, t.peak_surcharge
  FROM Toll_Lane el
  JOIN Toll_Plaza ep ON ep.plaza_id = el.plaza_id
  JOIN Toll_Lane  xl ON xl.lane_id  = p_exit_lane
  JOIN Toll_Plaza xp ON xp.plaza_id = xl.plaza_id
  JOIN Toll_Tariff_Matrix t
       ON t.entry_interchange_id = ep.interchange_id
      AND t.exit_interchange_id  = xp.interchange_id
      AND t.vclass_id            = p_vclass
  WHERE el.lane_id = p_entry_lane;
$$;

-- final fare: standard toll, plus the peak surcharge if entry was 07-10h or 17-20h (Pakistan time)
CREATE OR REPLACE FUNCTION fn_get_toll_fare(p_entry_lane INT, p_exit_lane INT, p_vclass INT,
                                            p_at TIMESTAMPTZ DEFAULT NOW())
RETURNS NUMERIC LANGUAGE sql STABLE AS $$
  SELECT standard_toll
         + CASE WHEN EXTRACT(HOUR FROM p_at AT TIME ZONE 'Asia/Karachi') IN (7,8,9,17,18,19)
                THEN peak_surcharge ELSE 0 END
  FROM fn_trip_tariff(p_entry_lane, p_exit_lane, p_vclass);
$$;

-- atomic wallet deduction: one UPDATE row-locks the wallet, so two gates can never overdraw it
CREATE OR REPLACE FUNCTION fn_deduct_wallet(p_mtag INT, p_amount NUMERIC)
RETURNS NUMERIC LANGUAGE plpgsql AS $$
DECLARE v_new NUMERIC; v_bal NUMERIC;
BEGIN
  IF p_amount <= 0 THEN
    SELECT wallet_balance INTO v_new FROM MTag_Account WHERE mtag_id = p_mtag;
    RETURN v_new;
  END IF;

  UPDATE MTag_Account
     SET wallet_balance = wallet_balance - p_amount
   WHERE mtag_id = p_mtag AND wallet_balance >= p_amount
  RETURNING wallet_balance INTO v_new;

  IF NOT FOUND THEN
    SELECT wallet_balance INTO v_bal FROM MTag_Account WHERE mtag_id = p_mtag;
    RAISE EXCEPTION 'Insufficient M-Tag balance: fare % but wallet has %', p_amount, COALESCE(v_bal, 0);
  END IF;
  RETURN v_new;
END $$;

-- =====================================================================
-- 2. TOLL GATE SCANS (entry / exit helpers used by the gate simulator)
-- =====================================================================

CREATE OR REPLACE FUNCTION fn_entry_toll(p_rfid TEXT, p_lane_id INT)
RETURNS Toll_Transit_Trip LANGUAGE plpgsql AS $$
DECLARE v_mtag INT; r Toll_Transit_Trip;
BEGIN
  SELECT mtag_id INTO v_mtag FROM MTag_Account WHERE rfid_tag_uid = p_rfid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown M-Tag %', p_rfid; END IF;

  INSERT INTO Toll_Transit_Trip (mtag_id, entry_lane_id) VALUES (v_mtag, p_lane_id)
  RETURNING * INTO r;            -- trg_trip_entry validates the tag + checks the blacklist
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION fn_exit_toll(p_trip_id INT, p_exit_lane_id INT,
                                        p_exit_time TIMESTAMPTZ DEFAULT NOW())
RETURNS Toll_Transit_Trip LANGUAGE plpgsql AS $$
DECLARE r Toll_Transit_Trip;
BEGIN
  UPDATE Toll_Transit_Trip
     SET exit_lane_id = p_exit_lane_id, exit_time = p_exit_time
   WHERE trip_id = p_trip_id AND trip_status = 'In Transit'
  RETURNING * INTO r;            -- trg_trip_exit computes speed, fare, status and deducts the wallet
  IF NOT FOUND THEN RAISE EXCEPTION 'Trip % is not in transit', p_trip_id; END IF;
  RETURN r;
END $$;

-- ---- trigger: on ENTRY (validate tag, one open trip per tag, blacklist detection) ----
CREATE OR REPLACE FUNCTION trg_trip_entry() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_tag RECORD; v_hits INT;
BEGIN
  -- only live entry scans are checked; historical rows (seed, imports) pass straight through
  IF NEW.trip_status <> 'In Transit' OR NEW.exit_time IS NOT NULL THEN
    RETURN NEW;
  END IF;

  SELECT status, vehicle_id, wallet_balance INTO v_tag
  FROM MTag_Account WHERE mtag_id = NEW.mtag_id;

  IF EXISTS (SELECT 1 FROM Toll_Transit_Trip
             WHERE mtag_id = NEW.mtag_id AND trip_status = 'In Transit') THEN
    RAISE EXCEPTION 'M-Tag already has a trip in transit (possible cloned tag)';
  END IF;

  -- watch-list: flag the alert and remember which lane caught the vehicle
  UPDATE Blacklisted_Vehicle_Alert
     SET alert_status = 'Intercepted', intercepted_lane_id = NEW.entry_lane_id
   WHERE vehicle_id = v_tag.vehicle_id AND alert_status = 'Active';
  GET DIAGNOSTICS v_hits = ROW_COUNT;
  IF v_hits > 0 THEN
    RAISE NOTICE 'BLACKLISTED VEHICLE detected at lane %', NEW.entry_lane_id;
  END IF;

  IF v_tag.status <> 'Active' OR v_tag.wallet_balance <= 0 THEN
    IF v_hits > 0 THEN              -- always record a watch-listed vehicle, but keep the barrier shut
      NEW.trip_status := 'Cancelled';
      RETURN NEW;
    END IF;
    IF v_tag.status <> 'Active' THEN
      RAISE EXCEPTION 'M-Tag is % - barrier stays closed', v_tag.status;
    END IF;
    RAISE EXCEPTION 'M-Tag wallet is empty - please top up';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_trip_entry ON Toll_Transit_Trip;
CREATE TRIGGER trg_trip_entry BEFORE INSERT ON Toll_Transit_Trip
  FOR EACH ROW EXECUTE FUNCTION trg_trip_entry();

-- ---- trigger: on EXIT (average speed, fare, status, wallet) ----
CREATE OR REPLACE FUNCTION trg_trip_exit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_vclass INT; v_limit INT; v_dist NUMERIC; v_hours NUMERIC; v_fare NUMERIC;
BEGIN
  IF OLD.trip_status <> 'In Transit' THEN
    RAISE EXCEPTION 'Trip % is already %', OLD.trip_id, OLD.trip_status;
  END IF;
  IF NEW.exit_lane_id IS NULL THEN
    RAISE EXCEPTION 'exit_lane_id is required when a trip exits';
  END IF;
  IF NEW.exit_time <= NEW.entry_time THEN
    RAISE EXCEPTION 'exit_time must be after entry_time';
  END IF;

  SELECT v.vclass_id, c.class_speed_limit_kmh INTO v_vclass, v_limit
  FROM MTag_Account m
  JOIN Registered_Vehicle v ON v.vehicle_id = m.vehicle_id
  JOIN Vehicle_Class c      ON c.vclass_id  = v.vclass_id
  WHERE m.mtag_id = NEW.mtag_id;

  SELECT distance_km INTO v_dist FROM fn_trip_tariff(NEW.entry_lane_id, NEW.exit_lane_id, v_vclass);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No tariff between lane % and lane % for this vehicle class',
                    NEW.entry_lane_id, NEW.exit_lane_id;
  END IF;

  v_hours := EXTRACT(EPOCH FROM (NEW.exit_time - NEW.entry_time)) / 3600.0;
  NEW.computed_avg_speed_kmh := LEAST(ROUND(v_dist / v_hours, 1), 9999.9);
  NEW.trip_status := CASE WHEN NEW.computed_avg_speed_kmh > v_limit THEN 'Violation' ELSE 'Completed' END;

  v_fare := fn_get_toll_fare(NEW.entry_lane_id, NEW.exit_lane_id, v_vclass, NEW.entry_time);
  PERFORM fn_deduct_wallet(NEW.mtag_id, v_fare);   -- raises (and rolls the exit back) if the wallet is short
  NEW.toll_deducted := v_fare;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_trip_exit ON Toll_Transit_Trip;
CREATE TRIGGER trg_trip_exit BEFORE UPDATE ON Toll_Transit_Trip
  FOR EACH ROW WHEN (OLD.exit_time IS NULL AND NEW.exit_time IS NOT NULL)
  EXECUTE FUNCTION trg_trip_exit();

-- ---- trigger: average-speed violation -> auto e-challan + demerit points ----
CREATE OR REPLACE FUNCTION trg_trip_challan() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_vehicle INT; v_motorist INT; v_limit INT; v_fine NUMERIC; v_demerit INT;
BEGIN
  SELECT v.vehicle_id, v.motorist_id, c.class_speed_limit_kmh
    INTO v_vehicle, v_motorist, v_limit
  FROM MTag_Account m
  JOIN Registered_Vehicle v ON v.vehicle_id = m.vehicle_id
  JOIN Vehicle_Class c      ON c.vclass_id  = v.vclass_id
  WHERE m.mtag_id = NEW.mtag_id;

  -- up to 20 km/h over the limit: Rs 5,000 + 3 points; more than that: Rs 10,000 + 5 points
  IF NEW.computed_avg_speed_kmh - v_limit <= 20 THEN
    v_fine := 5000;  v_demerit := 3;
  ELSE
    v_fine := 10000; v_demerit := 5;
  END IF;

  INSERT INTO E_Challan_Ticket (vehicle_id, trip_id, violation_type, recorded_speed_kmh,
                                fine_amount, demerit_added)
  VALUES (v_vehicle, NEW.trip_id, 'Average Speed Violation', NEW.computed_avg_speed_kmh,
          v_fine, v_demerit);

  -- 20 or more demerit points suspends the licence
  UPDATE Motorist
     SET demerit_points = demerit_points + v_demerit,
         license_status = CASE WHEN license_status = 'Valid' AND demerit_points + v_demerit >= 20
                               THEN 'Suspended' ELSE license_status END
   WHERE motorist_id = v_motorist;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS trg_trip_challan ON Toll_Transit_Trip;
CREATE TRIGGER trg_trip_challan AFTER UPDATE ON Toll_Transit_Trip
  FOR EACH ROW WHEN (OLD.exit_time IS NULL AND NEW.exit_time IS NOT NULL
                     AND NEW.trip_status = 'Violation')
  EXECUTE FUNCTION trg_trip_challan();

-- =====================================================================
-- 3. WEIGHBRIDGE: overload detection
-- =====================================================================

CREATE OR REPLACE FUNCTION trg_weight_check() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_max INT; v_pct NUMERIC;
BEGIN
  SELECT c.max_gross_weight_kg INTO v_max
  FROM Registered_Vehicle v JOIN Vehicle_Class c ON c.vclass_id = v.vclass_id
  WHERE v.vehicle_id = NEW.vehicle_id;

  NEW.overload_kg := GREATEST(NEW.measured_weight_kg - v_max, 0);
  v_pct := CASE WHEN v_max > 0 THEN NEW.overload_kg::NUMERIC / v_max ELSE 0 END;

  -- an operator may set action_taken by hand; otherwise it is decided from the overload
  NEW.action_taken := COALESCE(NEW.action_taken,
    CASE WHEN NEW.overload_kg = 0 THEN 'Cleared'
         WHEN v_pct <= 0.10       THEN 'Warning issued'
         WHEN v_pct <= 0.15       THEN 'Fined'
         ELSE                          'Fined and offloaded' END);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_weight_check ON Axle_Weight_Log;
CREATE TRIGGER trg_weight_check BEFORE INSERT ON Axle_Weight_Log
  FOR EACH ROW EXECUTE FUNCTION trg_weight_check();

-- fined overloads become an e-challan (Rs 4,000 per started tonne, minimum Rs 10,000)
CREATE OR REPLACE FUNCTION trg_weight_challan() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO E_Challan_Ticket (vehicle_id, violation_type, fine_amount, demerit_added)
  VALUES (NEW.vehicle_id, 'Overloading',
          GREATEST(10000, CEIL(NEW.overload_kg / 1000.0) * 4000), 0);
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS trg_weight_challan ON Axle_Weight_Log;
CREATE TRIGGER trg_weight_challan AFTER INSERT ON Axle_Weight_Log
  FOR EACH ROW WHEN (NEW.overload_kg > 0 AND NEW.action_taken LIKE 'Fined%')
  EXECUTE FUNCTION trg_weight_challan();

-- =====================================================================
-- 4. PATROL: shift assignment rules
-- =====================================================================

CREATE OR REPLACE FUNCTION trg_shift_check() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_unit RECORD; v_next_due INT; v_duty VARCHAR;
BEGIN
  SELECT call_sign, operational_status, odometer_km INTO v_unit
  FROM Patrol_Fleet_Unit WHERE unit_id = NEW.unit_id;

  IF v_unit.operational_status = 'In Maintenance' THEN
    RAISE EXCEPTION 'Unit % is in maintenance and cannot be assigned', v_unit.call_sign;
  END IF;

  -- overdue = odometer has reached the km the latest service said the next one was due at
  SELECT next_due_km INTO v_next_due
  FROM Fleet_Maintenance_Record
  WHERE unit_id = NEW.unit_id
  ORDER BY performed_on DESC, maint_id DESC LIMIT 1;

  IF v_next_due IS NOT NULL AND v_unit.odometer_km >= v_next_due THEN
    RAISE EXCEPTION 'Unit % is overdue for maintenance (odometer % km, due at % km)',
                    v_unit.call_sign, v_unit.odometer_km, v_next_due;
  END IF;

  SELECT duty_status INTO v_duty FROM Patrol_Officer WHERE officer_id = NEW.officer_id;
  IF v_duty IS DISTINCT FROM 'Active' THEN
    RAISE EXCEPTION 'Officer is not on active duty (%)', COALESCE(v_duty, 'unknown');
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_shift_check ON Patrol_Shift_Assignment;
CREATE TRIGGER trg_shift_check BEFORE INSERT ON Patrol_Shift_Assignment
  FOR EACH ROW EXECUTE FUNCTION trg_shift_check();

-- =====================================================================
-- 5. INCIDENTS & DISPATCH
-- =====================================================================

-- ranks free units by straight-line distance to the incident. The incident position is
-- approximated by the nearest interchange (by km marker) on the same corridor.
-- SECURITY DEFINER so the dispatcher role can use it without reading Interchange directly.
CREATE OR REPLACE FUNCTION fn_nearest_units(p_incident_id INT)
RETURNS TABLE (unit_id INT, call_sign VARCHAR, unit_type VARCHAR, distance_km NUMERIC)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH inc AS (
    SELECT hi.km_marker, s.corridor_id
    FROM Highway_Incident hi JOIN Motorway_Sector s ON s.sector_id = hi.sector_id
    WHERE hi.incident_id = p_incident_id
  ), pos AS (
    SELECT i.gps_lat, i.gps_lng
    FROM inc
    JOIN Motorway_Sector s ON s.corridor_id = inc.corridor_id
    JOIN Interchange i     ON i.sector_id   = s.sector_id
    ORDER BY ABS(i.km_marker - inc.km_marker) LIMIT 1
  )
  SELECT u.unit_id, u.call_sign, u.unit_type,
         ROUND((6371 * 2 * asin(sqrt(
              sin(radians(u.gps_lat - pos.gps_lat) / 2) ^ 2
            + cos(radians(pos.gps_lat)) * cos(radians(u.gps_lat))
              * sin(radians(u.gps_lng - pos.gps_lng) / 2) ^ 2)))::NUMERIC, 1)
  FROM Patrol_Fleet_Unit u CROSS JOIN pos
  WHERE u.gps_lat IS NOT NULL AND u.gps_lng IS NOT NULL
    AND u.operational_status NOT IN ('In Maintenance', 'Dispatched', 'Out of Service')
  ORDER BY 4;
$$;

-- BEFORE: lock the unit row so two operators cannot dispatch it at the same moment.
-- The second one waits, then sees status 'Dispatched' and is refused.
-- Also fills response_mins when an arrival time is recorded.
CREATE OR REPLACE FUNCTION trg_dispatch_before() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_unit RECORD; v_inc VARCHAR;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT call_sign, operational_status INTO v_unit
    FROM Patrol_Fleet_Unit WHERE unit_id = NEW.unit_id FOR UPDATE;

    IF v_unit.operational_status IN ('In Maintenance', 'Dispatched', 'Out of Service') THEN
      RAISE EXCEPTION 'Unit % is not available (%)', v_unit.call_sign, v_unit.operational_status;
    END IF;

    SELECT status INTO v_inc FROM Highway_Incident WHERE incident_id = NEW.incident_id;
    IF v_inc = 'Cleared' THEN
      RAISE EXCEPTION 'Incident % is already cleared', NEW.incident_id;
    END IF;
  END IF;

  IF NEW.arrived_at IS NOT NULL AND NEW.response_mins IS NULL THEN
    NEW.response_mins := GREATEST(ROUND(EXTRACT(EPOCH FROM (NEW.arrived_at - NEW.dispatched_at)) / 60)::INT, 0);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_dispatch_before ON Incident_Rescue_Dispatch;
CREATE TRIGGER trg_dispatch_before BEFORE INSERT OR UPDATE ON Incident_Rescue_Dispatch
  FOR EACH ROW EXECUTE FUNCTION trg_dispatch_before();

-- AFTER: unit becomes 'Dispatched', incident moves Open -> Dispatched
CREATE OR REPLACE FUNCTION trg_dispatch_after() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE Patrol_Fleet_Unit SET operational_status = 'Dispatched' WHERE unit_id = NEW.unit_id;
  UPDATE Highway_Incident  SET status = 'Dispatched'
   WHERE incident_id = NEW.incident_id AND status = 'Open';
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS trg_dispatch_after ON Incident_Rescue_Dispatch;
CREATE TRIGGER trg_dispatch_after AFTER INSERT ON Incident_Rescue_Dispatch
  FOR EACH ROW EXECUTE FUNCTION trg_dispatch_after();

-- clearing an incident: stamp cleared_at, then free the units that were sent to it
CREATE OR REPLACE FUNCTION trg_incident_cleared_before() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.cleared_at := COALESCE(NEW.cleared_at, NOW());
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_incident_cleared_before ON Highway_Incident;
CREATE TRIGGER trg_incident_cleared_before BEFORE UPDATE ON Highway_Incident
  FOR EACH ROW WHEN (NEW.status = 'Cleared' AND OLD.status <> 'Cleared')
  EXECUTE FUNCTION trg_incident_cleared_before();

CREATE OR REPLACE FUNCTION trg_incident_cleared_after() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE Patrol_Fleet_Unit u
     SET operational_status = 'Available'
   WHERE u.operational_status = 'Dispatched'
     AND u.unit_id IN (SELECT unit_id FROM Incident_Rescue_Dispatch WHERE incident_id = NEW.incident_id)
     AND NOT EXISTS (                       -- still busy on another open incident?
           SELECT 1 FROM Incident_Rescue_Dispatch d
           JOIN Highway_Incident i ON i.incident_id = d.incident_id
           WHERE d.unit_id = u.unit_id AND i.status <> 'Cleared');
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS trg_incident_cleared_after ON Highway_Incident;
CREATE TRIGGER trg_incident_cleared_after AFTER UPDATE ON Highway_Incident
  FOR EACH ROW WHEN (NEW.status = 'Cleared' AND OLD.status <> 'Cleared')
  EXECUTE FUNCTION trg_incident_cleared_after();