import { useAuth } from '../auth/AuthContext';
import { Layout } from '../components/Layout';
import { LandingPage } from '../pages/LandingPage';

// "/" shows the public landing page to signed-out visitors and the app (Layout with the
// nested home page) to signed-in users.
export function SessionGate() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Layout /> : <LandingPage />;
}
