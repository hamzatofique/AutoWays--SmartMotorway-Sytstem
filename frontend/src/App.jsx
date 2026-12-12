import { Routes, Route, useNavigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import { useAuth } from './context/AuthContext';
import Home from './pages/Home';
import Login from './pages/Login';
import MotoristPortal from './pages/MotoristPortal';
import TollSupervisor from './pages/TollSupervisor';
import PatrolDispatch from './pages/PatrolDispatch';
import AdminDashboard from './pages/AdminDashboard';

export default function App() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <>
      <Navbar />
      {user && (
        <div style={{ padding: '6px 16px', textAlign: 'right', fontSize: 14 }}>
          {user.full_name} ({user.role}){' '}
          <button onClick={() => { logout(); navigate('/login'); }}>Logout</button>
        </div>
      )}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/motorist" element={<ProtectedRoute roles={['motorist', 'admin']}><MotoristPortal /></ProtectedRoute>} />
        <Route path="/toll" element={<ProtectedRoute roles={['supervisor', 'admin']}><TollSupervisor /></ProtectedRoute>} />
        <Route path="/patrol" element={<ProtectedRoute roles={['dispatcher', 'admin']}><PatrolDispatch /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute roles={['admin']}><AdminDashboard /></ProtectedRoute>} />
      </Routes>
    </>
  );
}