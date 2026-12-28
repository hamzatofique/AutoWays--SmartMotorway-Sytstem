import { NavLink } from 'react-router-dom';

export default function AdminTabs() {
  return (
    <div className="subnav">
      <NavLink to="/admin" end>Dashboard</NavLink>
      <NavLink to="/admin/challans">Challan register</NavLink>
      <NavLink to="/admin/enforcement">Enforcement</NavLink>
      <NavLink to="/admin/motorists">Add motorist</NavLink>
    </div>
  );
}
