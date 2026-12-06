import { createBrowserRouter, RouterProvider, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/queryClient';
import { Suspense, lazy } from 'react';
import { Toaster } from '@/components/ui/sonner';
import { Analytics } from '@vercel/analytics/react';
import { AuthProvider, useAuth } from '@/lib/auth';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/components/layouts/AppLayout';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';

// Eager load Login page (needed immediately)
import { Login } from '@/pages/Login';

// Eager load auth pages
import { Register } from '@/pages/Register';
import { EmailConfirmation } from '@/pages/EmailConfirmation';
import { ForgotPassword } from '@/pages/ForgotPassword';
import { ResetPassword } from '@/pages/ResetPassword';

// Lazy load all other pages for code splitting
const Dashboard = lazy(() => import('@/pages/Dashboard').then(m => ({ default: m.Dashboard })));
const Muzakki = lazy(() => import('@/pages/Muzakki').then(m => ({ default: m.Muzakki })));
const PemasukanUang = lazy(() => import('@/pages/PemasukanUang').then(m => ({ default: m.PemasukanUang })));
const PenerimaanUangDetail = lazy(() => import('@/pages/PenerimaanUangDetail'));
const PenerimaanBerasDetail = lazy(() => import('@/pages/PenerimaanBerasDetail'));
const PemasukanBeras = lazy(() => import('@/pages/PemasukanBeras').then(m => ({ default: m.PemasukanBeras })));
const Mustahik = lazy(() => import('@/pages/Mustahik'));
const DistribusiDetail = lazy(() => import('@/pages/DistribusiDetail'));
const DistribusiNew = lazy(() => import('@/pages/DistribusiNew'));
const Distribusi = lazy(() => import('@/pages/Distribusi'));
const Laporan = lazy(() => import('@/pages/Laporan'));
const GlobalSettings = lazy(() => import('@/pages/GlobalSettings'));
const DashboardSettings = lazy(() => import('@/pages/DashboardSettings').then(m => ({ default: m.DashboardSettings })));
const SedekahReceipt = lazy(() => import('@/pages/SedekahReceipt'));
const SedekahReceiptNew = lazy(() => import('@/pages/SedekahReceiptNew'));
const SedekahReceiptDetail = lazy(() => import('@/pages/SedekahReceiptDetail'));
const SuratPengantar = lazy(() => import('@/pages/SuratPengantar'));
const AccountsManagement = lazy(() => import('@/pages/AccountsManagement'));
const Qurban = lazy(() => import('@/pages/Qurban'));
const QurbanDashboard = lazy(() => import('@/pages/QurbanDashboard').then(m => ({ default: m.QurbanDashboard })));
const QurbanEvents = lazy(() => import('@/pages/QurbanEvents').then(m => ({ default: m.QurbanEvents })));
const QurbanPeserta = lazy(() => import('@/pages/QurbanPeserta').then(m => ({ default: m.QurbanPeserta })));
const QurbanDistribusi = lazy(() => import('@/pages/QurbanDistribusi').then(m => ({ default: m.QurbanDistribusi })));
const QurbanScan = lazy(() => import('@/pages/QurbanScan').then(m => ({ default: m.QurbanScan })));
const DataMasterContacts = lazy(() => import('@/pages/DataMasterContacts').then(m => ({ default: m.DataMasterContacts })));
const DataMasterMustahik = lazy(() => import('@/pages/DataMasterMustahik').then(m => ({ default: m.DataMasterMustahik })));
const DataMasterPengguna = lazy(() => import('@/pages/DataMasterPengguna').then(m => ({ default: m.DataMasterPengguna })));
const DataMasterUPZSettings = lazy(() => import('@/pages/DataMasterUPZSettings').then(m => ({ default: m.DataMasterUPZSettings })));
const LoanCustomerPortal = lazy(() => import('@/pages/LoanCustomerPortal').then(m => ({ default: m.LoanCustomerPortal })));
const LoanManagement = lazy(() => import('@/pages/LoanManagement').then(m => ({ default: m.LoanManagement })));
const LoanViewerSummary = lazy(() => import('@/pages/LoanViewerSummary').then(m => ({ default: m.LoanViewerSummary })));
const MainMenu = lazy(() => import('@/pages/MainMenu').then(m => ({ default: m.MainMenu })));

function CustomerPortalRoute() {
  const { customer, loading } = useAuth();
  if (loading) return <LoadingSpinner />;
  if (!customer) return <Navigate to="/login" replace />;
  return <LoanCustomerPortal />;
}

function LegacyLoanRedirect() {
  const { hash } = useLocation();
  const destinations: Record<string, string> = {
    '#loan-dashboard': '/pinjaman/dashboard',
    '#loan-customers': '/pinjaman/nasabah',
    '#loan-drafts': '/pinjaman/baru',
    '#loan-claims': '/pinjaman/pembayaran?tab=verifikasi',
    '#loan-settings': '/pinjaman/pengaturan',
    '#rincian-pinjaman': '/pinjaman/daftar',
    '#loan-detail': '/pinjaman/daftar',
  };
  return <Navigate to={destinations[hash] ?? '/pinjaman/dashboard'} replace />;
}

function LegacyWargaRedirect() {
  const { search, hash } = useLocation();
  return <Navigate to={`/data-master/kontak${search}${hash}`} replace />;
}

function LoanWorkRoute() {
  const { pathname } = useLocation();
  return <ProtectedRoute allowedRoles={['admin', 'petugas']}><AppLayout><LoanManagement key={pathname} /></AppLayout></ProtectedRoute>;
}

function AppRoutes() {
  return (
          <Suspense fallback={<LoadingSpinner />}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/email-confirmation" element={<EmailConfirmation />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/portal-pinjaman" element={<CustomerPortalRoute />} />
              <Route path="/pinjaman" element={<ProtectedRoute allowedRoles={['admin', 'petugas']}><LegacyLoanRedirect /></ProtectedRoute>} />
              {['dashboard', 'nasabah', 'nasabah/baru', 'nasabah/:customerId', 'daftar', 'daftar/:loanId', 'baru', 'pembayaran', 'laporan', 'pengaturan'].map(path => (
                <Route key={path} path={`/pinjaman/${path}`} element={<LoanWorkRoute />} />
              ))}
              <Route path="/pinjaman/ringkasan" element={<ProtectedRoute allowedRoles={['admin', 'petugas', 'viewer']}><AppLayout><LoanViewerSummary /></AppLayout></ProtectedRoute>} />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <AppLayout>
                      <Dashboard />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/muzakki/:id?"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                    <AppLayout>
                      <Muzakki />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/penerimaan-uang"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                    <AppLayout>
                      <PemasukanUang />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
                <Route path="/penerimaan-uang/:id" element={<ProtectedRoute allowedRoles={['admin', 'petugas']}><AppLayout><PenerimaanUangDetail /></AppLayout></ProtectedRoute>} />
                <Route path="/penerimaan-beras/:id" element={<ProtectedRoute allowedRoles={['admin', 'petugas']}><AppLayout><PenerimaanBerasDetail /></AppLayout></ProtectedRoute>} />
              <Route
                path="/penerimaan-beras"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                    <AppLayout>
                      <PemasukanBeras />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/pemasukan"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                    <Navigate to="/penerimaan-uang" replace />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/pemasukan-beras"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                    <Navigate to="/penerimaan-beras" replace />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/mustahik/:id?"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                    <AppLayout>
                      <Mustahik />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/distribusi"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                    <AppLayout>
                      <Distribusi />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route path="/distribusi/baru" element={<ProtectedRoute allowedRoles={['admin', 'petugas']}><AppLayout><DistribusiNew /></AppLayout></ProtectedRoute>} />
              <Route path="/distribusi/:id" element={<ProtectedRoute allowedRoles={['admin', 'petugas']}><AppLayout><DistribusiDetail /></AppLayout></ProtectedRoute>} />
              <Route path="/laporan" element={<Navigate to="/laporan/pemasukan" replace />} />
              <Route
                path="/laporan/:jenis"
                element={
                  <ProtectedRoute>
                    <AppLayout>
                      <Laporan />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                    <GlobalSettings />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard-settings"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AppLayout>
                      <DashboardSettings />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/sedekah-receipt"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                    <AppLayout>
                      <SedekahReceipt />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route path="/sedekah-receipt/:id" element={<ProtectedRoute allowedRoles={['admin', 'petugas']}><AppLayout><SedekahReceiptDetail /></AppLayout></ProtectedRoute>} />
              <Route path="/sedekah-receipt/baru" element={<ProtectedRoute allowedRoles={['admin', 'petugas']}><AppLayout><SedekahReceiptNew /></AppLayout></ProtectedRoute>} />
              <Route
                path="/surat-pengantar"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AppLayout>
                      <SuratPengantar />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/accounts"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                    <AppLayout>
                      <AccountsManagement />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/qurban"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                    <AppLayout>
                      <Qurban />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/qurban/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                    <AppLayout>
                      <QurbanDashboard />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/qurban/events"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                    <AppLayout>
                      <QurbanEvents />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/qurban/peserta"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                    <AppLayout>
                      <QurbanPeserta />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/qurban/distribusi"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                    <AppLayout>
                      <QurbanDistribusi />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/qurban/scan"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                    <AppLayout>
                      <QurbanScan />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/data-master/kontak"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'petugas']}>
                    <AppLayout>
                      <DataMasterContacts />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route path="/data-master/warga" element={<ProtectedRoute allowedRoles={['admin', 'petugas']}><LegacyWargaRedirect /></ProtectedRoute>} />
              <Route
                path="/data-master/mustahik"
                element={
                  <ProtectedRoute>
                    <AppLayout>
                      <DataMasterMustahik />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/data-master/pengguna"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AppLayout>
                      <DataMasterPengguna />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/data-master/upz-settings"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AppLayout>
                      <DataMasterUPZSettings />
                    </AppLayout>
                  </ProtectedRoute>
                }
              />
              <Route path="/data-master" element={<Navigate to="/data-master/kontak" replace />} />
              <Route path="/" element={<ProtectedRoute><MainMenu /></ProtectedRoute>} />
            </Routes>
          </Suspense>
  );
}

const router = createBrowserRouter([{ path: '*', element: <AppRoutes /> }]);

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
        <Toaster />
        <Analytics />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
