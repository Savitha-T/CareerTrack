import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from '../components/Navbar.jsx';
import Sidebar from '../components/Sidebar.jsx';

function getAdminPageTitle(pathname) {
  const titles = {
    '/admin/dashboard': 'Dashboard',
    '/admin/jobs': 'Manage jobs',
    '/admin/internships': 'Manage internships',
    '/admin/applications': 'Applications',
    '/admin/students': 'Students',
    '/admin/announcements': 'Announcements',
  };
  if (pathname.includes('/applications/')) return 'Application review';
  if (pathname.includes('/students/')) return 'Student profile';
  if (pathname.includes('/jobs/')) return 'Job management';
  if (pathname.includes('/internships/')) return 'Internship management';
  if (pathname.includes('/announcements/')) return 'Announcement editor';
  return titles[pathname] || 'Placement workspace';
}

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { pathname } = useLocation();

  return (
    <div className="app-shell admin-app-shell">
      <Sidebar
        role="admin"
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <div className="app-main-column">
        <Navbar
          role="admin"
          pageTitle={getAdminPageTitle(pathname)}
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
