import { Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import ErrorBoundary from './components/ErrorBoundary';
import { ToastProvider } from './components/ui';
import Home from './pages/Home';
import Login from './pages/Login';
import Account from './pages/Account';
import NotFound from './pages/NotFound';
import MotoristPortal from './pages/MotoristPortal';
import TollSupervisor from './pages/TollSupervisor';
import PatrolDispatch from './pages/PatrolDispatch';
import AdminDashboard from './pages/AdminDashboard';
import AdminChallans from './pages/AdminChallans';
import AdminMotorists from './pages/AdminMotorists';
import AdminEnforcement from './pages/AdminEnforcement';
import './motion.css';

const admin = ['admin'];
const anyone = ['admin', 'supervisor', 'dispatcher', 'motorist'];

export default function App() {
  const loc = useLocation();
  return (
    <ToastProvider>
      <Navbar />
      {/* key = path, so every page change replays the slide-in animation */}
      <ErrorBoundary key={loc.pathname}>
        <div className="route-slide">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/account" element={<ProtectedRoute roles={anyone}><Account /></ProtectedRoute>} />
            <Route path="/motorist" element={<ProtectedRoute roles={['motorist', 'admin']}><MotoristPortal /></ProtectedRoute>} />
            <Route path="/toll" element={<ProtectedRoute roles={['supervisor', 'admin']}><TollSupervisor /></ProtectedRoute>} />
            <Route path="/patrol" element={<ProtectedRoute roles={['dispatcher', 'admin']}><PatrolDispatch /></ProtectedRoute>} />
            <Route path="/admin" element={<ProtectedRoute roles={admin}><AdminDashboard /></ProtectedRoute>} />
            <Route path="/admin/challans" element={<ProtectedRoute roles={admin}><AdminChallans /></ProtectedRoute>} />
            <Route path="/admin/motorists" element={<ProtectedRoute roles={admin}><AdminMotorists /></ProtectedRoute>} />
            <Route path="/admin/enforcement" element={<ProtectedRoute roles={admin}><AdminEnforcement /></ProtectedRoute>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </div>
      </ErrorBoundary>
    </ToastProvider>
  );
}
