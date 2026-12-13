import { useEffect, useState } from 'react';
import { FileText, Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import Input from '../../components/ui/Input.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import useRequest from '../../hooks/useRequest.js';
import { bulkUpdateApplicationStatus, listAdminApplications } from '../../services/admin.service.js';
import { getBulkStatusOptions } from '../../utils/applicationStatus.js';
import { formatDate, opportunityForApplication, titleCase } from '../../utils/display.js';

import { APPLICATION_STATUSES } from '../../utils/applicationStatus.js';

export default function AdminApplicationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStatus = searchParams.get('status') || '';
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ studentName: '', studentEmail: '', company: '', opportunityId: '', opportunityType: '', appliedFrom: '', appliedTo: '' });
  const [appliedFilters, setAppliedFilters] = useState({});
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkStatus, setBulkStatus] = useState('');
  const [bulkNote, setBulkNote] = useState('');
  const [actionError, setActionError] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [status, setStatus] = useState(initialStatus);
  const load = () => {
    const params = { ...appliedFilters, page, limit: 20, ...(status ? { status } : {}) };
    Object.keys(params).forEach((key) => { if (!params[key]) delete params[key]; });
    return listAdminApplications(params);
  };
  const { data, isLoading, error, reload } = useRequest(load, [page, status, appliedFilters]);

  useEffect(() => {
    const queryStatus = searchParams.get('status') || '';
    setStatus(queryStatus);
    setPage(1);
    setSelectedIds([]);
  }, [searchParams]);

  function applyFilters(event) {
    event.preventDefault();
    const next = Object.fromEntries(Object.entries(filters).map(([key, value]) => [key, value.trim()]));
    if (next.appliedFrom) {
      next.appliedFrom = new Date(`${next.appliedFrom}T00:00:00.000Z`).toISOString();
    }
    if (next.appliedTo) {
      next.appliedTo = new Date(`${next.appliedTo}T23:59:59.999Z`).toISOString();
    }
    setAppliedFilters(next);
    setSelectedIds([]);
    setPage(1);
  }

  function changeStatus(value) {
    setStatus(value);
    setSearchParams(value ? { status: value } : {});
    setPage(1);
    setSelectedIds([]);
  }

  function toggleSelected(id) {
    setSelectedIds((ids) => ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);
  }

  const selectedApplications = (data?.applications || []).filter((item) => selectedIds.includes(item._id));
  const allowedBulkStatuses = getBulkStatusOptions(selectedApplications);

  async function submitBulkUpdate(event) {
    event.preventDefault();
    setActionError('');
    setIsUpdating(true);
    try {
      await bulkUpdateApplicationStatus({ applicationIds: selectedIds, status: bulkStatus, ...(bulkNote.trim() ? { note: bulkNote.trim() } : {}) });
      setSelectedIds([]);
      setBulkNote('');
      setBulkStatus('');
      await reload();
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <section>
      <PageHeader eyebrow="APPLICATION REVIEW" title="Applications" description="Search and filter the recruitment pipeline, then review each applicant securely." />
      <form className="admin-application-filters panel-card" onSubmit={applyFilters}>
        <Input label="Student name (prefix)" value={filters.studentName} onChange={(event) => setFilters({ ...filters, studentName: event.target.value })} placeholder="Search name" />
        <Input label="Student email (prefix)" type="text" value={filters.studentEmail} onChange={(event) => setFilters({ ...filters, studentEmail: event.target.value })} placeholder="Search email" />
        <Input label="Company (exact)" value={filters.company} onChange={(event) => setFilters({ ...filters, company: event.target.value })} placeholder="Company" />
        <Input label="Opportunity ID" value={filters.opportunityId} onChange={(event) => setFilters({ ...filters, opportunityId: event.target.value })} placeholder="MongoDB ID" />
        <label className="ui-field"><span className="ui-label">Opportunity type</span><select className="ui-input" value={filters.opportunityType} onChange={(event) => setFilters({ ...filters, opportunityType: event.target.value })}><option value="">All types</option><option value="job">Job</option><option value="internship">Internship</option></select></label>
        <Input label="Applied from" type="date" value={filters.appliedFrom} onChange={(event) => setFilters({ ...filters, appliedFrom: event.target.value })} />
        <Input label="Applied to" type="date" value={filters.appliedTo} onChange={(event) => setFilters({ ...filters, appliedTo: event.target.value })} />
        <Button type="submit"><Search size={16} /> Apply filters</Button>
      </form>
      <div className="admin-list-toolbar"><label className="compact-filter"><span className="sr-only">Filter application status</span><select className="ui-input" value={status} onChange={(event) => changeStatus(event.target.value)}><option value="">All statuses</option>{APPLICATION_STATUSES.map((value) => <option value={value} key={value}>{titleCase(value)}</option>)}</select></label>{data?.pagination && <span className="quiet-note">{data.pagination.total} application{data.pagination.total === 1 ? '' : 's'}</span>}</div>
      {actionError && <p className="form-alert" role="alert">{actionError}</p>}
      {selectedIds.length > 0 && <form className="bulk-status-panel panel-card" onSubmit={submitBulkUpdate}><strong>{selectedIds.length} selected</strong><label className="compact-filter"><span className="sr-only">New status for selected applications</span><select className="ui-input" value={bulkStatus} onChange={(event) => setBulkStatus(event.target.value)} required><option value="">Choose status</option>{allowedBulkStatuses.map((value) => <option value={value} key={value}>{titleCase(value)}</option>)}</select></label><Input aria-label="Optional status note" placeholder="Optional history note" value={bulkNote} onChange={(event) => setBulkNote(event.target.value)} maxLength={1000} /><Button type="submit" disabled={isUpdating || !bulkStatus}>{isUpdating ? 'Updating…' : 'Update selected'}</Button><Button variant="ghost" size="small" onClick={() => setSelectedIds([])}>Clear</Button></form>}
      {isLoading ? <LoadingState message="Loading applications…" /> : error ? <ErrorState title="Applications unavailable" message={error.message} onRetry={reload} /> : !data?.applications?.length ? <EmptyState icon={FileText} title="No applications found" message="Try adjusting your filters or check again later." /> : (
        <>
          <div className="panel-card table-panel"><div className="table-scroll"><table className="data-table admin-applications-table"><thead><tr><th><span className="sr-only">Select</span></th><th>Student</th><th>Opportunity</th><th>Applied</th><th>Status</th><th /></tr></thead><tbody>{data.applications.map((application) => { const opportunity = opportunityForApplication(application); return <tr key={application._id}><td><input type="checkbox" aria-label={`Select application from ${application.student?.name || 'student'}`} checked={selectedIds.includes(application._id)} onChange={() => toggleSelected(application._id)} /></td><td><span className="table-primary-text">{application.student?.name || 'Student'}</span><span className="table-secondary">{application.student?.email}</span></td><td><span className="table-primary-text">{opportunity.title || 'Opportunity'}</span><span className="table-secondary">{opportunity.company || 'Company'} · {titleCase(application.opportunityType)}</span></td><td>{formatDate(application.appliedAt)}</td><td><StatusBadge status={application.status} /></td><td><Link className="table-action-link" to={`/admin/applications/${application._id}`}>Review</Link></td></tr>; })}</tbody></table></div></div>
          <Pagination page={data.pagination.page} totalPages={data.pagination.totalPages} onPageChange={(nextPage) => { setSelectedIds([]); setPage(nextPage); }} disabled={isLoading} />
        </>
      )}
    </section>
  );
}
