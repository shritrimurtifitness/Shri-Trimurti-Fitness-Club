import { Suspense, lazy, useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { ThemeProvider } from "@/components/ThemeProvider";
import { isAnalyticsConfigured } from "@/lib/analytics";
import Index from "./pages/Index";
import ScrollToTop from "./components/ScrollToTop";

const Sonner = lazy(() =>
  import("@/components/ui/sonner").then((mod) => ({ default: mod.Toaster }))
);
const AnalyticsConsentBanner = lazy(() => import("@/components/AnalyticsConsentBanner"));

const BookingPage = lazy(() => import("./pages/BookingPage"));
const TournamentDetails = lazy(() => import("./pages/TournamentDetails"));
const MyBookings = lazy(() => import("./pages/MyBookings"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./pages/TermsOfService"));
const NotFound = lazy(() => import("./pages/NotFound"));

const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const StaffLogin = lazy(() => import("./pages/StaffLogin"));
const ForgotPassword = lazy(() => import("./pages/admin/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/admin/ResetPassword"));
const AdminLayout = lazy(() => import("./components/AdminLayout"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const AdminBookings = lazy(() => import("./pages/admin/AdminBookings"));
const AdminCalendar = lazy(() => import("./pages/admin/AdminCalendar"));
const AdminSlots = lazy(() => import("./pages/admin/AdminSlots"));
const AdminFacilities = lazy(() => import("./pages/admin/AdminFacilities"));
const AdminSchedules = lazy(() => import("./pages/admin/AdminSchedules"));
const AdminAnalytics = lazy(() => import("./pages/admin/AdminAnalytics"));
const AdminWhatsAppLogs = lazy(() => import("./pages/admin/AdminWhatsAppLogs"));
const AdminFinance = lazy(() => import("./pages/admin/AdminFinance"));
const AdminTables = lazy(() => import("./pages/admin/AdminTables"));
const AdminPricing = lazy(() => import("./pages/admin/AdminPricing"));
const AdminGallery = lazy(() => import("./pages/admin/AdminGallery"));
const AdminTestimonials = lazy(() => import("./pages/admin/AdminTestimonials"));
const AdminSettings = lazy(() => import("./pages/admin/AdminSettings"));
const AdminTournaments = lazy(() => import("./pages/admin/AdminTournaments"));
const AdminClosures = lazy(() => import("./pages/admin/AdminClosures"));
const AdminAdStudio = lazy(() => import("./pages/admin/AdminAdStudio"));
const AdminAuditLogs = lazy(() => import("./pages/admin/AdminAuditLogs"));
const AdminScanner = lazy(() => import("./pages/admin/AdminScanner"));
const AdminGate = lazy(() => import("./pages/admin/AdminGate"));
const AdminPresence = lazy(() => import("./pages/admin/AdminPresence"));
const AdminStaff = lazy(() => import("./pages/admin/AdminStaff"));
const AdminCoupons = lazy(() => import("./pages/admin/AdminCoupons"));
const AdminRetention = lazy(() => import("./pages/admin/AdminRetention"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function isTokenExpired(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    if (!payload.exp) return false;
    return payload.exp * 1000 < Date.now();
  } catch {
    return true;
  }
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const token = localStorage.getItem("adminToken");
  if (!token || isTokenExpired(token)) {
    if (token) localStorage.removeItem("adminToken");
    return <Navigate to="/admin/login?expired=true" replace />;
  }
  return <>{children}</>;
}

function RouteFallback() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6 text-xs font-medium text-muted-foreground">
      Loading console…
    </div>
  );
}

const withRouteSuspense = (node: React.ReactNode) => (
  <Suspense fallback={<RouteFallback />}>{node}</Suspense>
);

const App = () => {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setMounted(true), 600);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <BrowserRouter>
          <ScrollToTop />
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/book" element={withRouteSuspense(<BookingPage />)} />
            <Route path="/my-bookings" element={withRouteSuspense(<MyBookings />)} />
            <Route path="/privacy" element={withRouteSuspense(<PrivacyPolicy />)} />
            <Route path="/terms" element={withRouteSuspense(<TermsOfService />)} />
            <Route path="/tournaments/:id" element={withRouteSuspense(<TournamentDetails />)} />
            <Route path="/admin/login" element={withRouteSuspense(<AdminLogin />)} />
            <Route path="/admin/staff-login" element={withRouteSuspense(<StaffLogin />)} />
            <Route path="/admin/forgot-password" element={withRouteSuspense(<ForgotPassword />)} />
            <Route path="/reset-password" element={withRouteSuspense(<ResetPassword />)} />
            <Route
              path="/admin"
              element={withRouteSuspense(
                <ProtectedRoute>
                  <AdminLayout />
                </ProtectedRoute>
              )}
            >
              <Route index element={withRouteSuspense(<AdminDashboard />)} />
              <Route path="gate" element={withRouteSuspense(<AdminGate />)} />
              <Route path="bookings" element={withRouteSuspense(<AdminBookings />)} />
              <Route path="calendar" element={withRouteSuspense(<AdminCalendar />)} />
              <Route path="scan" element={withRouteSuspense(<AdminScanner />)} />
              <Route path="presence" element={withRouteSuspense(<AdminPresence />)} />
              <Route path="tournaments" element={withRouteSuspense(<AdminTournaments />)} />
              <Route path="slots" element={withRouteSuspense(<AdminSlots />)} />
              <Route path="facilities" element={withRouteSuspense(<AdminFacilities />)} />
              <Route path="schedules" element={withRouteSuspense(<AdminSchedules />)} />
              <Route path="tables" element={withRouteSuspense(<AdminTables />)} />
              <Route path="closures" element={withRouteSuspense(<AdminClosures />)} />
              <Route path="analytics" element={withRouteSuspense(<AdminAnalytics />)} />
              <Route path="whatsapp-logs" element={withRouteSuspense(<AdminWhatsAppLogs />)} />
              <Route path="finance" element={withRouteSuspense(<AdminFinance />)} />
              <Route path="coupons" element={withRouteSuspense(<AdminCoupons />)} />
              <Route path="retention" element={withRouteSuspense(<AdminRetention />)} />
              <Route path="pricing" element={withRouteSuspense(<AdminPricing />)} />
              <Route path="gallery" element={withRouteSuspense(<AdminGallery />)} />
              <Route path="testimonials" element={withRouteSuspense(<AdminTestimonials />)} />
              <Route path="ads" element={withRouteSuspense(<AdminAdStudio />)} />
              <Route path="audit-logs" element={withRouteSuspense(<AdminAuditLogs />)} />
              <Route path="staff" element={withRouteSuspense(<AdminStaff />)} />
              <Route path="settings" element={withRouteSuspense(<AdminSettings />)} />
            </Route>
            <Route path="*" element={withRouteSuspense(<NotFound />)} />
          </Routes>
        </BrowserRouter>
        {mounted && (
          <Suspense fallback={null}>
            <Sonner />
            {isAnalyticsConfigured() && <AnalyticsConsentBanner />}
          </Suspense>
        )}
      </ThemeProvider>
    </QueryClientProvider>
  );
};

export default App;
