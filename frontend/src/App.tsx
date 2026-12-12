import { lazy, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProviders } from '@/components/AppProviders';
import { GuestRoute } from '@/components/auth/GuestRoute';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { AppLayout } from '@/components/layout/AppLayout';
import { PublicLayout } from '@/components/layout/PublicLayout';
import { createQueryClient } from '@/lib/queryClient';

const LoginPage = lazy(() => import('@/pages/LoginPage'));
const RegisterPage = lazy(() => import('@/pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('@/pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/pages/ResetPasswordPage'));
const GoogleCallbackPage = lazy(() => import('@/pages/GoogleCallbackPage'));
const ProfilePage = lazy(() => import('@/pages/ProfilePage'));
const ProjectsPage = lazy(() => import('@/pages/ProjectsPage'));
const ProjectSettingsPage = lazy(() => import('@/pages/ProjectSettingsPage'));
const PublicProjectPage = lazy(() => import('@/pages/PublicProjectPage'));
const FormsPage = lazy(() => import('@/pages/FormsPage'));
const FormBuilderPage = lazy(() => import('@/pages/FormBuilderPage'));
const FormSharePage = lazy(() => import('@/pages/FormSharePage'));
const FormResponsesPage = lazy(() => import('@/pages/FormResponsesPage'));
const PublicFormPage = lazy(() => import('@/pages/PublicFormPage'));
const FeedbackInboxPage = lazy(() => import('@/pages/FeedbackInboxPage'));
const FeedbackDetailPage = lazy(() => import('@/pages/FeedbackDetailPage'));
const ReviewsPage = lazy(() => import('@/pages/ReviewsPage'));
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));

export function AppRoutes() {
  return (
    <Routes>
      {/* ProtectedRoute sends anyone who is not logged in from /dashboard to /login. */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />

      <Route element={<PublicLayout />}>
        <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
        <Route path="/register" element={<GuestRoute><RegisterPage /></GuestRoute>} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/auth/callback" element={<GoogleCallbackPage />} />
        <Route path="/p/:slug" element={<PublicProjectPage />} />
        <Route path="/f/:slug" element={<PublicFormPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/projects/:projectId/settings" element={<ProjectSettingsPage />} />
        <Route path="/projects/:projectId/forms" element={<FormsPage />} />
        {/* The keys stop React from carrying builder state between creating and editing. */}
        <Route path="/projects/:projectId/forms/new" element={<FormBuilderPage key="new" />} />
        <Route path="/forms/:formId/edit" element={<FormBuilderPage key="edit" />} />
        <Route path="/forms/:formId/share" element={<FormSharePage />} />
        <Route path="/forms/:formId/responses" element={<FormResponsesPage />} />
        <Route path="/projects/:projectId/feedback" element={<FeedbackInboxPage />} />
        <Route path="/feedback/:feedbackId" element={<FeedbackDetailPage />} />
        <Route path="/projects/:projectId/reviews" element={<ReviewsPage />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  const [queryClient] = useState(createQueryClient);
  return (
    <AppProviders queryClient={queryClient}>
      <ErrorBoundary>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </ErrorBoundary>
    </AppProviders>
  );
}
