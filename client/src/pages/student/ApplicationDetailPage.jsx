import { ArrowLeft, BriefcaseBusiness, Clock3 } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import useRequest from '../../hooks/useRequest.js';
import { getApplication } from '../../services/student.service.js';
import { formatDate, opportunityForApplication } from '../../utils/display.js';

export default function ApplicationDetailPage() {
  const { applicationId } = useParams();
  const { data, isLoading, error, reload } = useRequest(
    () => getApplication(applicationId),
    [applicationId],
  );
  const application = data?.application;
  const opportunity = opportunityForApplication(application);

  if (isLoading) return <LoadingState message="Loading application details…" />;
  if (error) return <ErrorState title="Application unavailable" message={error.message} onRetry={reload} />;
  if (!application) return null;

  return (
    <section>
      <Link className="back-link" to="/student/applications"><ArrowLeft size={16} /> Back to applications</Link>
      <PageHeader
        eyebrow="APPLICATION DETAILS"
        title={opportunity.title || 'Application'}
        description={`${opportunity.company || 'Company'} · ${application.opportunityType}`}
        actions={<StatusBadge status={application.status} />}
      />
      <div className="dashboard-grid dashboard-grid-main">
        <article className="panel-card detail-content">
          <div className="panel-heading"><div><span className="panel-eyebrow">OPPORTUNITY</span><h2><BriefcaseBusiness size={17} /> {opportunity.company || 'Company'}</h2></div></div>
          <div className="detail-facts">
            <div><Clock3 size={16} /><span><small>Submitted</small><strong>{formatDate(application.appliedAt)}</strong></span></div>
            <div><span><small>Opportunity type</small><strong>{application.opportunityType}</strong></span></div>
            <div><span><small>Current status</small><strong><StatusBadge status={application.status} /></strong></span></div>
          </div>
          {application.coverLetter && <><h3>Your cover letter</h3><p className="detail-paragraph preserve-whitespace">{application.coverLetter}</p></>}
          <h3>Opportunity details</h3>
          <p className="detail-paragraph">{opportunity.description || 'Opportunity details are no longer available.'}</p>
        </article>
        <article className="panel-card">
          <div className="panel-heading"><div><span className="panel-eyebrow">STATUS HISTORY</span><h2>Application progress</h2></div></div>
          {application.statusHistory?.length ? (
            <ol className="status-history-list">
              {application.statusHistory.map((entry, index) => (
                <li key={`${entry.status}-${entry.changedAt}-${index}`}>
                  <span className="history-dot" />
                  <div><StatusBadge status={entry.status} /><time>{formatDate(entry.changedAt, { hour: 'numeric', minute: '2-digit' })}</time>{entry.note && <p>{entry.note}</p>}</div>
                </li>
              ))}
            </ol>
          ) : <p className="profile-empty-message">Status history is not available.</p>}
        </article>
      </div>
      <p className="privacy-note">Application statuses are managed by the placement team and cannot be changed here.</p>
    </section>
  );
}
