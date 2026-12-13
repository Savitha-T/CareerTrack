import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from '../components/Navbar.jsx';
import Sidebar from '../components/Sidebar.jsx';

function getStudentPageTitle(pathname) {
  const titles = {
    '/student/dashboard': 'Dashboard',
    '/student/profile': 'My profile',
    '/student/jobs': 'Jobs',
    '/student/internships': 'Internships',
    '/student/applications': 'My applications',
    '/student/interviews': 'Interviews',
    '/student/announcements': 'Announcements',
    '/student/notifications': 'Notifications',
  };
  if (pathname.includes('/jobs/')) return 'Job details';
  if (pathname.includes('/internships/')) return 'Internship details';
  if (pathname.includes('/applications/')) return 'Application details';
  if (pathname.includes('/interviews/')) return 'Interview details';
  return titles[pathname] || 'Student workspace';
}

export default function StudentLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { pathname } = useLocation();

  return (
    <div className="app-shell student-app-shell">
      <Sidebar
        role="student"
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <div className="app-main-column">
        <Navbar
          role="student"
          pageTitle={getStudentPageTitle(pathname)}
          isMenuOpen={sidebarOpen}
          onMenuToggle={() => setSidebarOpen((open) => !open)}
        />
        <main className="app-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
