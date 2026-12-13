import { useEffect, useState } from 'react';
import { ArrowLeft, Megaphone, Plus } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Button from '../../components/ui/Button.jsx';
import ConfirmationDialog from '../../components/ui/ConfirmationDialog.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import Input from '../../components/ui/Input.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import useRequest from '../../hooks/useRequest.js';
import {
  createAnnouncement,
  deleteAnnouncement,
  getAdminAnnouncement,
  listAdminAnnouncements,
  publishAnnouncement,
  unpublishAnnouncement,
  updateAnnouncement,
} from '../../services/admin.service.js';
import { formatDate, futureDateTimeLocal, titleCase } from '../../utils/display.js';

function blankAnnouncement() {
  return { title: '', content: '', category: 'general', targetAudience: 'students', expiresAt: '' };
}

function dateTimeInput(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function toIsoDateTime(value) {
  return value ? new Date(value).toISOString() : '';
}

export default function AdminAnnouncementsPage({ createMode = false }) {
  const { announcementId } = useParams();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [values, setValues] = useState(blankAnnouncement);
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const listRequest = useRequest(
    () => createMode || announcementId
      ? Promise.resolve(null)
      : listAdminAnnouncements({ page, limit: 20, ...(status ? { status } : {}) }),
    [page, status, createMode, announcementId],
  );
  const detailRequest = useRequest(
    () => announcementId && !createMode ? getAdminAnnouncement(announcementId) : Promise.resolve(null),
    [announcementId, createMode],
  );

  useEffect(() => {
    if (detailRequest.data?.announcement) {
      const item = detailRequest.data.announcement;
      setValues({
        title: item.title || '',
        content: item.content || '',
        category: item.category || 'general',
        targetAudience: item.targetAudience || 'students',
        expiresAt: dateTimeInput(item.expiresAt),
      });
    } else if (!announcementId || createMode) {
      setValues(blankAnnouncement());
    }
  }, [announcementId, createMode, detailRequest.data?.announcement?._id, detailRequest.data?.announcement?.updatedAt]);

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');
    setIsSaving(true);
    const payload = {
      title: values.title.trim(),
      content: values.content.trim(),
      category: values.category,
      targetAudience: values.targetAudience,
      ...(values.expiresAt
        ? { expiresAt: toIsoDateTime(values.expiresAt) }
        : (announcementId && !createMode ? { expiresAt: null } : {})),
    };
    try {
      if (announcementId && !createMode) await updateAnnouncement(announcementId, payload);
      else await createAnnouncement(payload);
      navigate('/admin/announcements', { replace: true });
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleAction(action, item) {
    setActionError('');
    setIsSaving(true);
    try {
      if (action === 'publish') await publishAnnouncement(item._id);
      if (action === 'unpublish') await unpublishAnnouncement(item._id);
      if (action === 'delete') await deleteAnnouncement(item._id);
      setDeleteTarget(null);
      await listRequest.reload();
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  const isEditor = Boolean(announcementId || createMode);
  if (announcementId && !createMode && detailRequest.isLoading) return <LoadingState message="Loading announcement…" />;
  if (announcementId && !createMode && detailRequest.error) return <ErrorState title="Announcement unavailable" message={detailRequest.error.message} onRetry={detailRequest.reload} />;
  if (announcementId && !createMode && !detailRequest.data?.announcement) return null;

  if (isEditor) {
    return (
      <section>
        <Link className="back-link" to="/admin/announcements"><ArrowLeft size={16} /> Back to announcements</Link>
        <PageHeader eyebrow="ANNOUNCEMENT EDITOR" title={createMode ? 'Create announcement' : 'Edit announcement'} description="Create a draft or make changes to an existing announcement. Publication state is managed separately." />
        {formError && <p className="form-alert" role="alert">{formError}</p>}
        <form className="panel-card admin-form-card" onSubmit={handleSubmit}>
          <Input label="Announcement title" value={values.title} onChange={(event) => setValues({ ...values, title: event.target.value })} maxLength="180" required />
          <label className="ui-field"><span className="ui-label">Content</span><textarea className="ui-input ui-textarea" rows="8" value={values.content} onChange={(event) => setValues({ ...values, content: event.target.value })} maxLength="10000" required /></label>
          <div className="form-grid"><label className="ui-field"><span className="ui-label">Category</span><select className="ui-input" value={values.category} onChange={(event) => setValues({ ...values, category: event.target.value })}><option value="general">General</option><option value="placement">Placement</option><option value="event">Event</option><option value="deadline">Deadline</option></select></label><label className="ui-field"><span className="ui-label">Audience</span><select className="ui-input" value={values.targetAudience} onChange={(event) => setValues({ ...values, targetAudience: event.target.value })}><option value="students">Students</option><option value="all">All</option></select></label><Input label="Expires at (optional)" type="datetime-local" min={futureDateTimeLocal()} value={values.expiresAt} onChange={(event) => setValues({ ...values, expiresAt: event.target.value })} /></div>
          <div className="form-actions"><Button type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : createMode ? 'Save as draft' : 'Save announcement'}</Button>{!createMode && <StatusBadge status={detailRequest.data.announcement.status} />}</div>
        </form>
      </section>
    );
  }

  return (
    <section>
      <PageHeader eyebrow="CAMPUS COMMUNICATIONS" title="Announcements" description="Draft, publish, and manage time-bound student updates." actions={<Link className="ui-button ui-button-primary ui-button-medium" to="/admin/announcements/new"><Plus size={16} /> New announcement</Link>} />
      <div className="admin-list-toolbar"><label className="compact-filter"><span className="sr-only">Filter announcements by status</span><select className="ui-input" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>{listRequest.data?.pagination && <span className="quiet-note">{listRequest.data.pagination.total} announcement{listRequest.data.pagination.total === 1 ? '' : 's'}</span>}</div>
      {actionError && <p className="form-alert" role="alert">{actionError}</p>}
      {listRequest.isLoading ? <LoadingState message="Loading announcements…" /> : listRequest.error ? <ErrorState title="Announcements unavailable" message={listRequest.error.message} onRetry={listRequest.reload} /> : !listRequest.data?.announcements?.length ? <EmptyState icon={Megaphone} title="No announcements found" message="Create a draft and publish it when it is ready for students." action={<Link className="text-link" to="/admin/announcements/new">Create announcement</Link>} /> : (
        <>
          <div className="admin-announcement-list">{listRequest.data.announcements.map((item) => <article className="panel-card admin-announcement-card" key={item._id}><div className="admin-announcement-main"><div className="admin-opportunity-top"><span className={`category-tag category-${item.category}`}>{titleCase(item.category)}</span><StatusBadge status={item.status} /></div><h2>{item.title}</h2><p>{item.content}</p><small>{titleCase(item.targetAudience)} · Created {formatDate(item.createdAt)}{item.expiresAt ? ` · Expires ${formatDate(item.expiresAt)}` : ''}</small></div><div className="admin-opportunity-actions"><Link className="ui-button ui-button-outline ui-button-small" to={`/admin/announcements/${item._id}`}>Edit</Link>{item.status === 'draft' ? <Button size="small" variant="secondary" disabled={isSaving} onClick={() => handleAction('publish', item)}>Publish</Button> : item.status === 'published' ? <Button size="small" variant="outline" disabled={isSaving} onClick={() => handleAction('unpublish', item)}>Unpublish</Button> : null}<Button size="small" variant="ghost" disabled={isSaving} onClick={() => setDeleteTarget(item)}>Delete</Button></div></article>)}</div>
          <Pagination page={listRequest.data.pagination.page} totalPages={listRequest.data.pagination.totalPages} onPageChange={setPage} disabled={listRequest.isLoading} />
        </>
      )}
      <ConfirmationDialog open={Boolean(deleteTarget)} title="Delete announcement?" message={`Delete “${deleteTarget?.title || 'this announcement'}”? This cannot be undone.`} confirmLabel="Delete announcement" isConfirming={isSaving} onCancel={() => setDeleteTarget(null)} onConfirm={() => handleAction('delete', deleteTarget)} />
    </section>
  );
}
