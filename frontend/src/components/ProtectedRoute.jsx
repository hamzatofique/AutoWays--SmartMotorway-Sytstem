import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ roles, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) {
    return <p style={{ padding: 24, color: 'crimson' }}>
      Access denied: your role ({user.role}) cannot open this page.
    </p>;
  }
  return children;
}