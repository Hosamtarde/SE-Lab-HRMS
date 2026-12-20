import { Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { Layout } from './components/Layout';
import { AddEmployeePage } from './pages/AddEmployeePage';
import { LoginPage } from './pages/LoginPage';

export function App() {
  return (
    <AuthProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<h1>Home</h1>} />
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/employees/new"
            element={
              <ProtectedRoute allowedRoles={['HR Admin']}>
                <AddEmployeePage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<h1>404 - Page not found</h1>} />
        </Routes>
      </Layout>
    </AuthProvider>
  );
}
