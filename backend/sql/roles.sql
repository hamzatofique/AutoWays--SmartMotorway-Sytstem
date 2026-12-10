-- AutoWays Day 5: database-level permissions (GRANT / REVOKE).
-- Defense in depth: even if the API has a bug, each DB role can only do its job.
-- Safe to re-run. Run after schema, seed, functions_triggers.

DO $$
DECLARE r TEXT;
BEGIN
  FOREACH r IN ARRAY ARRAY['role_admin','role_toll','role_patrol','role_motorist'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN', r);
    END IF;
  END LOOP;
END $$;

-- start from zero: nobody gets anything by default
REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM role_admin, role_toll, role_patrol, role_motorist;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM role_admin, role_toll, role_patrol, role_motorist;
GRANT USAGE ON SCHEMA public TO role_admin, role_toll, role_patrol, role_motorist;

-- ADMIN: everything
GRANT ALL ON ALL TABLES    IN SCHEMA public TO role_admin;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO role_admin;

-- TOLL SUPERVISOR: run the gates. (The trigger functions run with the caller's
-- rights, so this role needs the tables the triggers touch.)
GRANT SELECT ON Motorway_Corridor, Motorway_Sector, Interchange, Toll_Plaza, Toll_Lane,
                Vehicle_Class, Toll_Tariff_Matrix, Registered_Vehicle, Motorist,
                MTag_Account, E_Challan_Ticket, Blacklisted_Vehicle_Alert,
                Weighbridge_Station, Axle_Weight_Log TO role_toll;
GRANT SELECT, INSERT, UPDATE ON Toll_Transit_Trip TO role_toll;
GRANT UPDATE (barrier_status) ON Toll_Lane TO role_toll;
GRANT UPDATE (wallet_balance) ON MTag_Account TO role_toll;
GRANT UPDATE (demerit_points, license_status) ON Motorist TO role_toll;
GRANT UPDATE (alert_status, intercepted_lane_id) ON Blacklisted_Vehicle_Alert TO role_toll;
GRANT INSERT ON E_Challan_Ticket, Axle_Weight_Log TO role_toll;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO role_toll;

-- PATROL DISPATCHER: incidents, fleet, shifts
GRANT SELECT ON Motorway_Sector, Patrol_Officer, Officer_Rank, Patrol_Fleet_Unit,
                Fleet_Maintenance_Record, Patrol_Shift_Assignment,
                Highway_Incident, Incident_Rescue_Dispatch TO role_patrol;
GRANT INSERT ON Patrol_Shift_Assignment, Incident_Rescue_Dispatch TO role_patrol;
GRANT UPDATE (arrived_at, response_mins, hospital_handoff, resolution_notes)
  ON Incident_Rescue_Dispatch TO role_patrol;
GRANT UPDATE (operational_status) ON Patrol_Fleet_Unit TO role_patrol;
GRANT UPDATE (status, cleared_at) ON Highway_Incident TO role_patrol;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO role_patrol;

-- MOTORIST: own account, top-ups, challan payment (the API restricts to own rows)
GRANT SELECT ON Motorist, Registered_Vehicle, MTag_Account, MTag_Topup_Payment,
                Toll_Transit_Trip, E_Challan_Ticket TO role_motorist;
GRANT UPDATE (wallet_balance) ON MTag_Account TO role_motorist;
GRANT INSERT ON MTag_Topup_Payment TO role_motorist;
GRANT UPDATE (payment_status) ON E_Challan_Ticket TO role_motorist;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO role_motorist;