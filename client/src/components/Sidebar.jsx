import { useEffect, useRef } from 'react';
import {
  ArrowUpRight,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  UserRound,
  X,
} from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';

const STUDENT_ITEMS = [
  { label: 'Dashboard', to: '/student/dashboard', icon: LayoutDashboard },
  { label: 'My profile', to: '/student/profile', icon: UserRound },
  { label: 'Resumes', to: '/student/resumes', icon: FileText },
  { label: 'Jobs', to: '/student/jobs', icon: BriefcaseBusiness },
  { label: 'Internships', to: '/student/internships', icon: BriefcaseBusiness },
  { label: 'My applications', to: '/student/applications', icon: FileText },
  { label: 'Interviews', to: '/student/interviews', icon: CalendarDays },
  { label: 'Announcements', to: '/student/announcements', icon: Bell },
  { label: 'Notifications', to: '/student/notifications', icon: Bell },
];

const ADMIN_ITEMS = [
  { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Manage jobs', to: '/admin/jobs', icon: BriefcaseBusiness },
  { label: 'Manage internships', to: '/admin/internships', icon: BriefcaseBusiness },
  { label: 'Applications', to: '/admin/applications', icon: FileText },
  { label: 'Students', to: '/admin/students', icon: GraduationCap },
  { label: 'Interviews', to: '/admin/applications?status=interview_scheduled', icon: CalendarDays },
  { label: 'Announcements', to: '/admin/announcements', icon: Megaphone },
];

export default function Sidebar({
  role,
  isOpen = false,
  onClose = () => {},
}) {
  const isAdmin = role === 'admin';
  const items = isAdmin ? ADMIN_ITEMS : STUDENT_ITEMS;
  const closeButtonRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    closeButtonRef.current?.focus();
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <>
      {isOpen && (
        <button
          className="sidebar-backdrop"
          type="button"
          aria-label="Close navigation menu"
          onClick={onClose}
        />
      )}
      <aside
        id="careertrack-sidebar"
        className={`app-sidebar${isOpen ? ' is-open' : ''}`}
        aria-label={`${isAdmin ? 'Admin' : 'Student'} navigation`}
      >
        <div className="sidebar-brand-row">
          <Link className="brand sidebar-brand" to="/" aria-label="CareerTrack home">
            <span className="brand-mark">
              <GraduationCap size={22} strokeWidth={2.2} />
            </span>
            <span className="brand-name">CareerTrack</span>
          </Link>
          <button
            ref={closeButtonRef}
            className="sidebar-close"
            type="button"
            aria-label="Close navigation menu"
            onClick={onClose}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </div>

        <div className="sidebar-role">
          <span className={`role-avatar${isAdmin ? ' admin-avatar' : ''}`}>
            {isAdmin
              ? <BriefcaseBusiness size={17} aria-hidden="true" />
              : <GraduationCap size={18} aria-hidden="true" />}
          </span>
          <span>
            <strong>{isAdmin ? 'Placement team' : 'Student portal'}</strong>
            <small>{isAdmin ? 'Administrator' : 'Student workspace'}</small>
          </span>
        </div>

        <nav className="sidebar-navigation">
          <span className="sidebar-section-label">MENU</span>
          {items.map(({ label, to, icon: Icon, upcoming }) => (
            upcoming ? (
              <span
                className="sidebar-nav-item is-disabled"
                key={label}
                aria-disabled="true"
                title="Available in a later step"
              >
                <Icon size={18} aria-hidden="true" />
                <span>{label}</span>
                <span className="coming-soon-dot" aria-label="Coming soon" />
              </span>
            ) : (
              <NavLink
                className={({ isActive }) => (
                  `sidebar-nav-item${isActive ? ' is-active' : ''}`
                )}
                key={label}
                to={to}
                onClick={onClose}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{label}</span>
                <ArrowUpRight
                  className="sidebar-active-mark"
                  size={14}
                  aria-hidden="true"
                />
              </NavLink>
            )
          ))}
        </nav>

        <div className="sidebar-footer">
          <span className="sidebar-footer-mark">
            <GraduationCap size={15} aria-hidden="true" />
          </span>
          <span>CareerTrack</span>
          <small>Career development, connected.</small>
        </div>
      </aside>
    </>
  );
}
