import { useState } from 'react';
import { BriefcaseBusiness, Plus } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import Button from '../../components/ui/Button.jsx';
import ConfirmationDialog from '../../components/ui/ConfirmationDialog.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import useRequest from '../../hooks/useRequest.js';
import { deleteOpportunity, listAdminOpportunities, publishOpportunity, unpublishOpportunity } from '../../services/admin.service.js';
import { formatDate, titleCase } from '../../utils/display.js';

export default function AdminOpportunitiesPage({ kind }) {
  const isJob = kind === 'jobs';
  const location = useLocation();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [actionError, setActionError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const { data, isLoading, error, reload } = useRequest(
    () => listAdminOpportunities(kind, { page, limit: 20, ...(status ? { status } : {}) }),
    [kind, page, status],
  );

  async function performAction(action, opportunity) {
    setIsSaving(true);
    setActionError('');
    try {
      if (action === 'publish') await publishOpportunity(kind, opportunity._id);
      if (action === 'unpublish') await unpublishOpportunity(kind, opportunity._id);
      if (action === 'delete') await deleteOpportunity(kind, opportunity._id);
      setConfirmTarget(null);
      await reload();
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section>
      <PageHeader eyebrow="RECRUITMENT MANAGEMENT" title={isJob ? 'Manage jobs' : 'Manage internships'} description="Create opportunities, review publication status, and keep listings current." actions={<Link className="ui-button ui-button-primary ui-button-medium" to={`/admin/${kind}/new`}><Plus size={16} /> Create {isJob ? 'job' : 'internship'}</Link>} />
      {location.state?.successMessage && <p className="form-success" role="status">{location.state.successMessage}</p>}
      <div className="admin-filter-row"><label className="compact-filter"><span className="sr-only">Filter by publication status</span><select className="ui-input" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option><option value="draft">Draft</option><option value="published">Published</option><option value="closed">Closed</option></select></label></div>
      {actionError && <p className="form-alert" role="alert">{actionError}</p>}
      {isLoading ? <LoadingState message="Loading opportunities…" /> : error ? <ErrorState title="Opportunities unavailable" message={error.message} onRetry={reload} /> : !data?.opportunities?.length ? <EmptyState icon={BriefcaseBusiness} title="No opportunities found" message={status ? 'No listings match this status.' : 'Create the first opportunity to get started.'} action={<Link className="text-link" to={`/admin/${kind}/new`}>Create an opportunity</Link>} /> : (
        <>
          <div className="admin-opportunity-grid">{data.opportunities.map((opportunity) => <article className="panel-card admin-opportunity-card" key={opportunity._id}><div className="admin-opportunity-top"><span className="opportunity-kind">{isJob ? 'JOB' : 'INTERNSHIP'}</span><StatusBadge status={opportunity.status} /></div><h2>{opportunity.title}</h2><p className="opportunity-company">{opportunity.company}</p><div className="admin-opportunity-facts"><span>{opportunity.location || 'Location flexible'}</span><span>Deadline · {formatDate(opportunity.applicationDeadline)}</span></div><p className="opportunity-description">{opportunity.description}</p><div className="admin-opportunity-actions"><Link className="ui-button ui-button-outline ui-button-small" to={`/admin/${kind}/${opportunity._id}/edit`}>Edit listing</Link>{opportunity.status === 'draft' ? <Button size="small" variant="secondary" disabled={isSaving} onClick={() => performAction('publish', opportunity)}>Publish</Button> : opportunity.status === 'published' ? <Button size="small" variant="outline" disabled={isSaving} onClick={() => performAction('unpublish', opportunity)}>Unpublish</Button> : <span className="quiet-note">{titleCase(opportunity.status)}</span>}<Button size="small" variant="ghost" disabled={isSaving} onClick={() => setConfirmTarget(opportunity)}>Delete</Button></div></article>)}</div>
          <Pagination page={data.pagination.page} totalPages={data.pagination.totalPages} onPageChange={setPage} disabled={isLoading} />
        </>
      )}
      <ConfirmationDialog open={Boolean(confirmTarget)} title="Delete opportunity?" message="This listing can only be deleted if no applications reference it." confirmLabel="Delete listing" isConfirming={isSaving} onCancel={() => setConfirmTarget(null)} onConfirm={() => performAction('delete', confirmTarget)} />
    </section>
  );
}
