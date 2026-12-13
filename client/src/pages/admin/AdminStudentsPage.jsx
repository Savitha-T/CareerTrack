import { useState } from 'react';
import { GraduationCap, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import Input from '../../components/ui/Input.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import useRequest from '../../hooks/useRequest.js';
import { listAdminStudents } from '../../services/admin.service.js';

const EMPTY_FILTERS = { name: '', email: '', skill: '', graduationYear: '', status: '' };

export default function AdminStudentsPage() {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState({});
  const [page, setPage] = useState(1);
  const { data, isLoading, error, reload } = useRequest(
    () => listAdminStudents({ ...appliedFilters, page, limit: 20 }),
    [appliedFilters, page],
  );

  function applyFilters(event) {
    event.preventDefault();
    const next = Object.fromEntries(
      Object.entries(filters).map(([key, value]) => [key, value.trim()]),
    );
    Object.keys(next).forEach((key) => { if (!next[key]) delete next[key]; });
    setAppliedFilters(next);
    setPage(1);
  }

  return (
    <section>
      <PageHeader
        eyebrow="STUDENT DIRECTORY"
        title="Students"
        description="Search student profiles and review placement progress using current application data."
      />
      <form className="panel-card student-filter-form" onSubmit={applyFilters}>
        <Input label="Name prefix" value={filters.name} onChange={(event) => setFilters({ ...filters, name: event.target.value })} placeholder="Student name" />
        <Input label="Email prefix" type="text" value={filters.email} onChange={(event) => setFilters({ ...filters, email: event.target.value })} placeholder="Student email" />
        <Input label="Skill prefix" value={filters.skill} onChange={(event) => setFilters({ ...filters, skill: event.target.value })} placeholder="e.g. React" />
        <Input label="Graduation year" type="number" min="1950" max={new Date().getUTCFullYear() + 15} value={filters.graduationYear} onChange={(event) => setFilters({ ...filters, graduationYear: event.target.value })} placeholder="Year" />
        <label className="ui-field">
          <span className="ui-label">Account status</span>
          <select className="ui-input" value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
            <option value="">All accounts</option><option value="active">Active</option><option value="inactive">Inactive</option>
          </select>
        </label>
        <Button type="submit"><Search size={16} /> Apply filters</Button>
      </form>
      <div className="admin-list-toolbar">
        <span className="quiet-note">{data?.pagination?.total ?? 0} student{data?.pagination?.total === 1 ? '' : 's'}</span>
      </div>
      {isLoading ? <LoadingState message="Loading students…" /> : error ? (
        <ErrorState title="Student directory unavailable" message={error.message} onRetry={reload} />
      ) : !data?.students?.length ? (
        <EmptyState icon={GraduationCap} title="No students found" message="Try a broader search or clear some filters." />
      ) : (
        <>
          <div className="panel-card table-panel">
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Student</th><th>Profile</th><th>Education</th><th>Account</th><th>Joined</th><th /></tr></thead>
                <tbody>
                  {data.students.map((student) => {
                    const recentEducation = student.profile?.education?.slice(-1)[0];
                    return (
                      <tr key={student._id}>
                        <td><span className="table-primary-text">{student.name}</span><span className="table-secondary">{student.email}</span></td>
                        <td><span className="table-primary-text">{student.profile?.headline || 'Profile not completed'}</span><span className="table-secondary">{student.profile?.location || 'Location not provided'}</span></td>
                        <td><span className="table-primary-text">{recentEducation?.degree || '—'}</span><span className="table-secondary">{recentEducation?.institution || ''}{recentEducation?.endDate ? ` · ${new Date(recentEducation.endDate).getUTCFullYear()}` : ''}</span></td>
                        <td><span className={`account-status${student.isActive ? ' is-active' : ' is-inactive'}`}>{student.isActive ? 'Active' : 'Inactive'}</span></td>
                        <td>{new Date(student.createdAt).toLocaleDateString()}</td>
                        <td><Link className="table-action-link" to={`/admin/students/${student._id}`}>View profile</Link></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <Pagination page={data.pagination.page} totalPages={data.pagination.totalPages} onPageChange={setPage} disabled={isLoading} />
        </>
      )}
    </section>
  );
}
