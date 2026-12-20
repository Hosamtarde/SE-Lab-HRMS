import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { ErrorMessage } from '../components/ErrorMessage';
import { useAuth, type Role } from './AuthContext';
import { hasRequiredRole } from './roleHierarchy';

interface ProtectedRouteProps {
  children: ReactNode;
  // Lowest role(s) that may open the page; higher roles are allowed too.
  // Leave out to allow any logged-in user.
  allowedRoles?: Role[];
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { isAuthenticated, user } = useAuth();

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }
  if (allowedRoles && !allowedRoles.some((role) => hasRequiredRole(user.role, role))) {
    return <ErrorMessage message="You do not have permission to view this page." />;
  }
  return <>{children}</>;
}
