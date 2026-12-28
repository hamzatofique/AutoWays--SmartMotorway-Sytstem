import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ roles, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) {
    return (
      <div className="page">
        <div className="error">
          Access denied: your role (<b>{user.role}</b>) cannot open this page.
        </div>
      </div>
    );
  }
  return children;
}
