import { Route, Routes } from 'react-router-dom';
import { SessionGate } from './app/SessionGate';
import { AuthProvider } from './auth/AuthContext';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { Layout } from './components/Layout';
import { AddEmployeePage } from './pages/AddEmployeePage';
import { AllPayslipsPage } from './pages/AllPayslipsPage';
import { AttendancePage } from './pages/AttendancePage';
import { EditEmployeePage } from './pages/EditEmployeePage';
import { EmployeeAssignmentPage } from './pages/EmployeeAssignmentPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { MyPayslipsPage } from './pages/MyPayslipsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { PayrollRunDetailPage } from './pages/PayrollRunDetailPage';
import { PayrollRunsPage } from './pages/PayrollRunsPage';
import { PayrollRunWizardPage } from './pages/PayrollRunWizardPage';
import { PayslipPage } from './pages/PayslipPage';
import { PendingRequestsPage } from './pages/PendingRequestsPage';
import { RequestsPage } from './pages/RequestsPage';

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
            path="/employees"
            element={
              <ProtectedRoute allowedRoles={['HR Admin']}>
                <EmployeesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/employees/new"
            element={
              <ProtectedRoute allowedRoles={['HR Admin']}>
                <AddEmployeePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/employees/:id/edit"
            element={
              <ProtectedRoute allowedRoles={['HR Admin']}>
                <EditEmployeePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/employees/:id/assignment"
            element={
              <ProtectedRoute allowedRoles={['HR Admin']}>
                <EmployeeAssignmentPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/attendance"
            element={
              <ProtectedRoute>
                <AttendancePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/requests"
            element={
              <ProtectedRoute>
                <RequestsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/requests/pending"
            element={
              <ProtectedRoute allowedRoles={['Manager']}>
                <PendingRequestsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/notifications"
            element={
              <ProtectedRoute>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/payroll"
            element={
              <ProtectedRoute allowedRoles={['HR Admin']}>
                <PayrollRunsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/payroll/run"
            element={
              <ProtectedRoute allowedRoles={['HR Admin']}>
                <PayrollRunWizardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/payroll/runs/:month"
            element={
              <ProtectedRoute allowedRoles={['HR Admin']}>
                <PayrollRunDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/payroll/payslips"
            element={
              <ProtectedRoute allowedRoles={['HR Admin']}>
                <AllPayslipsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/payroll/payslips/:id"
            element={
              <ProtectedRoute>
                <PayslipPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/payroll/me"
            element={
              <ProtectedRoute>
                <MyPayslipsPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </AuthProvider>
  );
}
