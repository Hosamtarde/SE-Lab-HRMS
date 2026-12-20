import { Route, Routes } from 'react-router-dom';
import { SessionGate } from './app/SessionGate';
import { AuthProvider } from './auth/AuthContext';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { Layout } from './components/Layout';
import { AddEmployeePage } from './pages/AddEmployeePage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<SessionGate />}>
          <Route index element={<HomePage />} />
        </Route>
        <Route element={<Layout />}>
          <Route
            path="/employees/new"
            element={
              <ProtectedRoute allowedRoles={['HR Admin']}>
                <AddEmployeePage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
