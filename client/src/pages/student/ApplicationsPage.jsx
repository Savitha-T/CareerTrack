import { useState } from 'react';
import { FileText } from 'lucide-react';
import { Link } from 'react-router-dom';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import useRequest from '../../hooks/useRequest.js';
import { listApplications } from '../../services/student.service.js';
import { formatDate, opportunityForApplication } from '../../utils/display.js';

const STATUSES = ['', 'pending', 'under_review', 'shortlisted', 'interview_scheduled', 'selected', 'rejected', 'withdrawn'];

export default function ApplicationsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const load = () => listApplications({ page, limit: 20, ...(status ? { status } : {}) });
  const { data, isLoading, error, reload } = useRequest(load, [page, status]);

  return (
    <section>
      <PageHeader
        eyebrow="YOUR APPLICATIONS"
        title="Application tracker"
        description="Follow application progress and review your submitted status history."
        actions={(
          <label className="compact-filter">
            <span className="sr-only">Filter applications by status</span>
            <select className="ui-input" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
              <option value="">All statuses</option>
              {STATUSES.filter(Boolean).map((value) => <option key={value} value={value}>{value.replace(/_/g, ' ')}</option>)}
            </select>
          </label>
        )}
      />
      {isLoading ? <LoadingState message="Loading your applications…" />
        : error ? <ErrorState title="Applications unavailable" message={error.message} onRetry={reload} />
          : !data?.applications?.length ? (
            <EmptyState icon={FileText} title="No applications found" message={status ? 'No applications match this status.' : 'Applications you submit will appear here.'} />
          ) : (
            <>
              <div className="panel-card table-panel">
                <div className="table-scroll">
                  <table className="data-table">
                    <thead><tr><th>Opportunity</th><th>Type</th><th>Applied on</th><th>Status</th><th /></tr></thead>
                    <tbody>
                      {data.applications.map((application) => {
                        const opportunity = opportunityForApplication(application);
                        return (
                          <tr key={application._id}>
                            <td><Link className="table-primary-link" to={`/student/applications/${application._id}`}>{opportunity.title || 'Opportunity'}</Link><span className="table-secondary">{opportunity.company || 'Company'}</span></td>
                            <td>{application.opportunityType}</td>
                            <td>{formatDate(application.appliedAt)}</td>
                            <td><StatusBadge status={application.status} /></td>
                            <td><Link className="table-action-link" to={`/student/applications/${application._id}`}>Details</Link></td>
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
