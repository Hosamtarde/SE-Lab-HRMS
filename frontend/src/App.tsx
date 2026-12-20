import { Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { Layout } from './components/Layout';

export function App() {
  return (
    <AuthProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<h1>Home</h1>} />
          <Route path="/login" element={<p>Login page placeholder</p>} />
          <Route path="*" element={<h1>404 - Page not found</h1>} />
        </Routes>
      </Layout>
    </AuthProvider>
  );
}
