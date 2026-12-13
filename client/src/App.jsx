import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import LoadingState from './components/ui/LoadingState.jsx';
import AdminLayout from './layouts/AdminLayout.jsx';
import StudentLayout from './layouts/StudentLayout.jsx';
const AccessDeniedPage = lazy(() => import('./pages/AccessDeniedPage.jsx'));
const AdminLoginPage = lazy(() => import('./pages/AdminLoginPage.jsx'));
const LandingPage = lazy(() => import('./pages/LandingPage.jsx'));
const StudentLoginPage = lazy(() => import('./pages/StudentLoginPage.jsx'));
const StudentRegistrationPage = lazy(() => import('./pages/StudentRegistrationPage.jsx'));
const StudentDashboardPage = lazy(() => import('./pages/student/StudentDashboardPage.jsx'));
const StudentProfilePage = lazy(() => import('./pages/student/StudentProfilePage.jsx'));
const StudentResumesPage = lazy(() => import('./pages/student/StudentResumesPage.jsx'));
const OpportunityListPage = lazy(() => import('./pages/student/OpportunityListPage.jsx'));
const OpportunityDetailPage = lazy(() => import('./pages/student/OpportunityDetailPage.jsx'));
const ApplicationsPage = lazy(() => import('./pages/student/ApplicationsPage.jsx'));
const ApplicationDetailPage = lazy(() => import('./pages/student/ApplicationDetailPage.jsx'));
const InterviewsPage = lazy(() => import('./pages/student/InterviewsPage.jsx'));
const InterviewDetailPage = lazy(() => import('./pages/student/InterviewDetailPage.jsx'));
const AnnouncementsPage = lazy(() => import('./pages/student/AnnouncementsPage.jsx'));
const NotificationsPage = lazy(() => import('./pages/student/NotificationsPage.jsx'));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage.jsx'));
const AdminOpportunitiesPage = lazy(() => import('./pages/admin/AdminOpportunitiesPage.jsx'));
const AdminOpportunityFormPage = lazy(() => import('./pages/admin/AdminOpportunityFormPage.jsx'));
const AdminApplicationsPage = lazy(() => import('./pages/admin/AdminApplicationsPage.jsx'));
const AdminApplicationDetailPage = lazy(() => import('./pages/admin/AdminApplicationDetailPage.jsx'));
const AdminAnnouncementsPage = lazy(() => import('./pages/admin/AdminAnnouncementsPage.jsx'));
const AdminStudentsPage = lazy(() => import('./pages/admin/AdminStudentsPage.jsx'));
const AdminStudentDetailPage = lazy(() => import('./pages/admin/AdminStudentDetailPage.jsx'));

function AppRoutes() {
  return (
    <Suspense fallback={<LoadingState message="Preparing CareerTrack…" />}>
    <Routes>
      <Route path="/" element={<LandingPage />} />

      <Route element={<ProtectedRoute guestOnly />}>
        <Route path="/student/login" element={<StudentLoginPage />} />
        <Route path="/student/register" element={<StudentRegistrationPage />} />
        <Route path="/admin/login" element={<AdminLoginPage />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['student']} />}>
        <Route path="/student" element={<StudentLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<StudentDashboardPage />} />
          <Route path="profile" element={<StudentProfilePage />} />
          <Route path="resumes" element={<StudentResumesPage />} />
          <Route path="jobs" element={<OpportunityListPage kind="jobs" />} />
          <Route path="jobs/:opportunityId" element={<OpportunityDetailPage kind="jobs" />} />
          <Route path="internships" element={<OpportunityListPage kind="internships" />} />
          <Route path="internships/:opportunityId" element={<OpportunityDetailPage kind="internships" />} />
          <Route path="applications" element={<ApplicationsPage />} />
          <Route path="applications/:applicationId" element={<ApplicationDetailPage />} />
          <Route path="interviews" element={<InterviewsPage />} />
          <Route path="interviews/:interviewId" element={<InterviewDetailPage />} />
          <Route path="announcements" element={<AnnouncementsPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
        </Route>
      </Route>

      <Route
        element={(
          <ProtectedRoute
            allowedRoles={['admin']}
            loginPath="/admin/login"
          />
        )}
      >
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboardPage />} />
          <Route path="jobs" element={<AdminOpportunitiesPage kind="jobs" />} />
          <Route path="jobs/new" element={<AdminOpportunityFormPage kind="jobs" />} />
          <Route path="jobs/:opportunityId/edit" element={<AdminOpportunityFormPage kind="jobs" />} />
          <Route path="internships" element={<AdminOpportunitiesPage kind="internships" />} />
          <Route path="internships/new" element={<AdminOpportunityFormPage kind="internships" />} />
          <Route path="internships/:opportunityId/edit" element={<AdminOpportunityFormPage kind="internships" />} />
          <Route path="applications" element={<AdminApplicationsPage />} />
          <Route path="applications/:applicationId" element={<AdminApplicationDetailPage />} />
          <Route path="students" element={<AdminStudentsPage />} />
          <Route path="students/:studentId" element={<AdminStudentDetailPage />} />
          <Route path="announcements" element={<AdminAnnouncementsPage />} />
          <Route path="announcements/new" element={<AdminAnnouncementsPage createMode />} />
          <Route path="announcements/:announcementId" element={<AdminAnnouncementsPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route path="/access-denied" element={<AccessDeniedPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  );
}

function App() {
  return <AppRoutes />;
}

export default App;
