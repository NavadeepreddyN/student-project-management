import React from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/Toast';
import LandingAuthPage from './pages/LandingAuthPage';
import StudentDashboard from './pages/StudentDashboard';
import TeacherDashboard from './pages/TeacherDashboard';

function PortalRouter() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="app-loading-screen">
        <div className="spinner" />
        <span style={{ fontSize: 13 }}>Initializing KLU ProjectHub…</span>
      </div>
    );
  }

  if (!user) {
    return <LandingAuthPage />;
  }

  return user.role === 'teacher' ? <TeacherDashboard /> : <StudentDashboard />;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <PortalRouter />
      </AuthProvider>
    </ToastProvider>
  );
}
