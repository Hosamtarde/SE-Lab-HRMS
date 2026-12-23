import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { ForbiddenPage } from '../pages/ForbiddenPage';
import type { Role } from './AuthContext';
import { useAuth } from './useAuth';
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
    return <ForbiddenPage />;
  }
  return <>{children}</>;
}
