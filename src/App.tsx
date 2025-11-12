import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { AuthPage } from '@/pages/AuthPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ListPage } from '@/pages/ListPage';

function AppRoutes() {
  const { currentUser } = useAuth();

  return (
    <Routes>
      <Route
        path="/auth"
        element={!currentUser ? <AuthPage /> : <Navigate to="/" replace />}
      />
      <Route
        path="/"
        element={currentUser ? <DashboardPage /> : <Navigate to="/auth" replace />}
      />
      <Route
        path="/:userId/:listId"
        element={currentUser ? <ListPage /> : <Navigate to="/auth" replace />}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
