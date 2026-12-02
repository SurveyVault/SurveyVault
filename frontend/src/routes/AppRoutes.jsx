import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useEffect, useState, lazy, Suspense } from 'react';

import Signup from '../pages/auth/Signup';
import Login from '../pages/auth/Login';
import ForgotPassword from '../pages/auth/ForgotPassword';
import OTPVerify from '../pages/auth/OTPVerify';
import RecoverAccount from '../pages/auth/RecoverAccount';
import VerifyEmailLink from '../pages/auth/VerifyEmailLink';
import Landing from '../pages/public/Landing';
import ContactUs from '../pages/public/ContactUs';
import PaymentStatus from '../pages/public/PaymentStatus';
import DeleteAccount from '../pages/public/DeleteAccount';
import PrivacyPolicy from '../pages/public/PrivacyPolicy';
import RefundPolicy from '../pages/public/RefundPolicy';
import Terms from '../pages/public/Terms';
import PayInvoice from '../pages/public/PayInvoice';
import ClientLayout from '../components/layout/ClientLayout';
import AdminLayout from '../components/layout/AdminLayout';

const ClientDashboard   = lazy(() => import('../pages/client/Dashboard'));
const ClientServices    = lazy(() => import('../pages/client/Services'));
const ServiceDetails    = lazy(() => import('../pages/client/ServiceDetails'));
const ClientFiles       = lazy(() => import('../pages/client/Files'));
const ClientInvoice     = lazy(() => import('../pages/client/Invoice'));
const InvoicePrint      = lazy(() => import('../pages/client/InvoicePrint'));
const ClientProfile     = lazy(() => import('../pages/client/Profile'));
const ClientVersions    = lazy(() => import('../pages/client/ClientVersions'));
const ClientRequests    = lazy(() => import('../pages/client/Requests'));
const ClientVault       = lazy(() => import('../pages/client/ClientVault'));
const ClientReferrals   = lazy(() => import('../pages/client/Referrals'));
const ClientSubscriptions = lazy(() => import('../pages/client/ClientSubscriptions'));
const ClientGovtLinks   = lazy(() => import('../pages/client/ClientGovtLinks'));
const Calculator        = lazy(() => import('../pages/common/Calculator'));
const CallExperts       = lazy(() => import('../pages/client/CallExperts'));

const AdminDashboard    = lazy(() => import('../pages/admin/Dashboard'));
const AdminClients      = lazy(() => import('../pages/admin/ClientsList'));
const AdminClientDetail = lazy(() => import('../pages/admin/ClientProfile'));
const AdminPayments     = lazy(() => import('../pages/admin/Payments'));
const AdminOffers       = lazy(() => import('../pages/admin/Offers'));
const AdminRequests     = lazy(() => import('../pages/admin/ServiceRequests'));
const AdminServices     = lazy(() => import('../pages/admin/AdminServices'));
const AdminSubscriptions = lazy(() => import('../pages/admin/AdminSubscriptions'));
const AdminGovtLinks    = lazy(() => import('../pages/admin/AdminGovtLinks'));
const AdminTeam         = lazy(() => import('../pages/admin/ManageRoles'));
const AdminFormSettings = lazy(() => import('../pages/admin/AdminFormSettings'));
const AdminContacts     = lazy(() => import('../pages/admin/ManageContacts'));
const AdminGiftRequests = lazy(() => import('../pages/admin/GiftRequests'));
const AdminSchedule     = lazy(() => import('../pages/admin/AdminSchedule'));
const AdminBackup       = lazy(() => import('../pages/admin/AdminBackup'));

const WADashboard  = lazy(() => import('../pages/admin/whatsapp/WADashboard'));
const WASend       = lazy(() => import('../pages/admin/whatsapp/WASend'));
const WACampaigns  = lazy(() => import('../pages/admin/whatsapp/WACampaigns'));
const WAContacts   = lazy(() => import('../pages/admin/whatsapp/WAContacts'));
const WATemplates  = lazy(() => import('../pages/admin/whatsapp/WATemplates'));
const WABirthday   = lazy(() => import('../pages/admin/whatsapp/WABirthday'));
const WAFestival   = lazy(() => import('../pages/admin/whatsapp/WAFestival'));
const WALogs       = lazy(() => import('../pages/admin/whatsapp/WALogs'));
const WASettings   = lazy(() => import('../pages/admin/whatsapp/WASettings'));
const WAEmbeddedSignup = lazy(() => import('../pages/admin/whatsapp/WAEmbeddedSignup'));

const SubAdminLayout    = lazy(() => import('../components/layout/SubAdminLayout'));
const SubAdminDashboard = lazy(() => import('../pages/subadmin/Dashboard'));

const PageLoader = () => (
  <div className="min-h-screen bg-background flex items-center justify-center">
    <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
  </div>
);

import useAuth from '../hooks/useAuth';
import { App as CapacitorApp } from '@capacitor/app';

function ProtectedRoute({ children, requiredRole }) {
  const { user, loading, isAuthenticated, authReady } = useAuth();
  const navigate = useNavigate();

  console.log(`[TRACE] ProtectedRoute: loading=${loading}, isAuthenticated=${isAuthenticated}, role=${user?.role}, authReady=${authReady}`);

  useEffect(() => {
    // Android Hardware Back Button Handler
    const backButtonListener = CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      const path = window.location.pathname;
      const isRoot = path === '/' || path === '/login' || path === '/client/dashboard' || path === '/admin/dashboard' || path === '/subadmin/dashboard';
      
      if (isRoot) {
        CapacitorApp.exitApp();
      } else {
        navigate(-1);
      }
    });

    return () => {
      backButtonListener.then(listener => listener.remove());
    };
  }, [navigate]);

  if (loading) {
    console.log('[TRACE] ProtectedRoute: loading=true, rendering PageLoader');
    return <PageLoader />;
  }

  if (!isAuthenticated) {
    console.log('[TRACE] ProtectedRoute: NOT authenticated, redirecting to /login');
    return <Navigate to="/login" replace />;
  }

  const role = user?.role;
  console.log(`[TRACE] ProtectedRoute: Evaluating role "${role}" against required "${requiredRole}"`);

  if (!role) {
    console.log('[TRACE] ProtectedRoute: User authenticated but role missing (still loading profile). Rendering PageLoader.');
    return <PageLoader />;
  }

  if (requiredRole && role !== requiredRole) {
    console.log(`[TRACE] ProtectedRoute: Role mismatch. Required=${requiredRole}, Actual=${role}`);
    if (role === 'admin') return <Navigate to="/admin/dashboard" replace />;
    if (role === 'subadmin') return <Navigate to="/subadmin/dashboard" replace />;
    import('../services/authService').then(({ logoutUser }) => logoutUser().catch(() => {}));
    return <Navigate to="/login" replace />;
  }

  // Wait for Firebase Auth to finish initializing before rendering children.
  // Without this, components make Firestore calls before the auth token is attached,
  // causing "permission-denied" errors on page refresh with cached sessions.
  if (!authReady) {
    console.log('[TRACE] ProtectedRoute: Waiting for Firebase Auth to initialize...');
    return <PageLoader />;
  }

  console.log('[TRACE] ProtectedRoute: Success, rendering children');
  return children;
}

export default function AppRoutes() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/signup" element={<Signup />} />
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/recover-account" element={<RecoverAccount />} />
          <Route path="/verify-email-link" element={<VerifyEmailLink />} />
          <Route path="/verify-otp" element={<OTPVerify />} />
          <Route path="/invoice/:id" element={<InvoicePrint />} />
          <Route path="/payment-status" element={<PaymentStatus />} />
          <Route path="/pay/:id" element={<PayInvoice />} />

          {/* Client routes */}
          <Route path="/client" element={
            <ProtectedRoute requiredRole="client">
              <ClientLayout />
            </ProtectedRoute>
          }>
            <Route path="dashboard" element={<ClientDashboard />} />
            <Route path="services" element={<ClientServices />} />
            <Route path="services/:serviceId" element={<ServiceDetails />} />
            <Route path="files" element={<ClientFiles />} />
            <Route path="invoice" element={<ClientInvoice />} />
            <Route path="profile" element={<ClientProfile />} />
            <Route path="versions" element={<ClientVersions />} />
            <Route path="requests" element={<ClientRequests />} />
            <Route path="vault" element={<ClientVault />} />
            <Route path="referrals" element={<ClientReferrals />} />
            <Route path="subscriptions" element={<ClientSubscriptions />} />
            <Route path="govt-links" element={<ClientGovtLinks />} />
            <Route path="calculator" element={<Calculator />} />
            <Route path="call-experts" element={<CallExperts />} />
            <Route index element={<Navigate to="dashboard" replace />} />
          </Route>

          {/* Admin routes */}
          <Route path="/admin" element={
            <ProtectedRoute requiredRole="admin">
              <AdminLayout />
            </ProtectedRoute>
          }>
            <Route path="dashboard" element={<AdminDashboard />} />
            <Route path="clients" element={<AdminClients />} />
            <Route path="client/:id" element={<AdminClientDetail />} />
            <Route path="payments" element={<AdminPayments />} />
            <Route path="offers" element={<AdminOffers />} />
            <Route path="requests" element={<AdminRequests />} />
            <Route path="services" element={<AdminServices />} />
            <Route path="subscriptions" element={<AdminSubscriptions />} />
            <Route path="form-settings" element={<AdminFormSettings />} />
            <Route path="gift-requests" element={<AdminGiftRequests />} />
            <Route path="govt-links" element={<AdminGovtLinks />} />
            <Route path="call-experts" element={<CallExperts />} />
            <Route path="team" element={<AdminTeam />} />
            <Route path="contacts" element={<AdminContacts />} />
            <Route path="calculator" element={<Calculator />} />
            <Route path="schedule" element={<AdminSchedule />} />
            <Route path="backup" element={<AdminBackup />} />
            <Route path="profile" element={<ClientProfile />} />
            <Route path="referrals" element={<ClientReferrals />} />
            <Route path="whatsapp/dashboard" element={<WADashboard />} />
            <Route path="whatsapp/send" element={<WASend />} />
            <Route path="whatsapp/campaigns" element={<WACampaigns />} />
            <Route path="whatsapp/contacts" element={<WAContacts />} />
            <Route path="whatsapp/templates" element={<WATemplates />} />
            <Route path="whatsapp/birthday" element={<WABirthday />} />
            <Route path="whatsapp/festival" element={<WAFestival />} />
            <Route path="whatsapp/logs" element={<WALogs />} />
            <Route path="whatsapp/settings" element={<WASettings />} />
            <Route path="whatsapp/embedded-signup" element={<WAEmbeddedSignup />} />
            <Route index element={<Navigate to="dashboard" replace />} />
          </Route>

          {/* Sub-Admin routes */}
          <Route path="/subadmin" element={
            <ProtectedRoute requiredRole="subadmin">
              <SubAdminLayout />
            </ProtectedRoute>
          }>
            <Route path="dashboard" element={<SubAdminDashboard />} />
            <Route path="client/:id" element={<AdminClientDetail isSubAdmin={true} />} />
            <Route path="referrals" element={<ClientReferrals />} />
            <Route path="requests" element={<AdminRequests isSubAdmin={true} />} />
            <Route index element={<Navigate to="dashboard" replace />} />
          </Route>

          <Route path="/" element={<Landing />} />
          <Route path="/contact-us" element={<ContactUs />} />
          <Route path="/delete-account" element={<DeleteAccount />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/refund-policy" element={<RefundPolicy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
