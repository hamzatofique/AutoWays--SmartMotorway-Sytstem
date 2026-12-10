-- AutoWays Day 6: reporting views (the admin dashboard reads only these).
-- A view is a saved SELECT: the dashboard code stays simple and the logic lives in one place.
-- Safe to re-run. Run after schema, seed, functions_triggers.

CREATE OR REPLACE VIEW v_daily_revenue AS
SELECT (exit_time AT TIME ZONE 'Asia/Karachi')::date AS day,
       COUNT(*)::int                                  AS trips,
       SUM(toll_deducted)                             AS toll_collected
FROM Toll_Transit_Trip
WHERE exit_time IS NOT NULL
GROUP BY 1;

-- every plaza, even ones with no traffic (LEFT JOINs); toll counted at the entry plaza
CREATE OR REPLACE VIEW v_plaza_traffic AS
SELECT p.plaza_id, p.plaza_code, i.name AS interchange,
       COUNT(t.trip_id)::int                AS trips,
       COALESCE(SUM(t.toll_deducted), 0)    AS toll_collected
FROM Toll_Plaza p
JOIN Interchange i       ON i.interchange_id = p.interchange_id
LEFT JOIN Toll_Lane l    ON l.plaza_id = p.plaza_id
LEFT JOIN Toll_Transit_Trip t ON t.entry_lane_id = l.lane_id
GROUP BY p.plaza_id, p.plaza_code, i.name;

CREATE OR REPLACE VIEW v_violation_summary AS
SELECT violation_type,
       COUNT(*)::int                                              AS challans,
       SUM(fine_amount)                                           AS total_fines,
       COALESCE(SUM(fine_amount) FILTER (WHERE payment_status = 'Unpaid'), 0) AS unpaid_fines
FROM E_Challan_Ticket
GROUP BY violation_type;

CREATE OR REPLACE VIEW v_incident_response AS
SELECT i.incident_type,
       COUNT(DISTINCT i.incident_id)::int                         AS incidents,
       COUNT(DISTINCT i.incident_id) FILTER (WHERE i.status <> 'Cleared')::int AS still_open,
       ROUND(AVG(d.response_mins), 1)                             AS avg_response_mins
FROM Highway_Incident i
LEFT JOIN Incident_Rescue_Dispatch d ON d.incident_id = i.incident_id
GROUP BY i.incident_type;

CREATE OR REPLACE VIEW v_fleet_status AS
SELECT operational_status, COUNT(*)::int AS units
FROM Patrol_Fleet_Unit
GROUP BY operational_status;

CREATE OR REPLACE VIEW v_top_offenders AS
SELECT m.motorist_id, m.first_name || ' ' || m.last_name AS motorist,
       m.demerit_points, m.license_status,
       COUNT(c.challan_id)::int          AS challans,
       COALESCE(SUM(c.fine_amount), 0)   AS total_fines
FROM Motorist m
JOIN Registered_Vehicle v ON v.motorist_id = m.motorist_id
JOIN E_Challan_Ticket c   ON c.vehicle_id = v.vehicle_id
GROUP BY m.motorist_id, m.first_name, m.last_name, m.demerit_points, m.license_status;