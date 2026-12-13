import { useRef, useState } from 'react';
import { Download, FileText, RefreshCw, Star, Trash2, Upload } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import ConfirmationDialog from '../../components/ui/ConfirmationDialog.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import Input from '../../components/ui/Input.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import useRequest from '../../hooks/useRequest.js';
import {
  deleteResume,
  downloadResume,
  listResumes,
  replaceResumeFile,
  retryResumeCleanup,
  setPrimaryResume,
  updateResumeDetails,
  uploadResume,
} from '../../services/student.service.js';
import { formatDate } from '../../utils/display.js';

const MAX_FILE_SIZE = 10 * 1024 * 1024;

function saveBlob(blob, fileName) {
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName || 'resume.pdf';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(objectUrl);
}

function validatePdf(file) {
  if (!file) return 'Choose a PDF file first.';
  if (file.type !== 'application/pdf' || !file.name.toLowerCase().endsWith('.pdf')) {
    return 'Only PDF files are accepted.';
  }
  if (file.size > MAX_FILE_SIZE) {
    return 'The PDF must be 10 MiB or smaller.';
  }
  return '';
}

export default function StudentResumesPage() {
  const { data, isLoading, error, reload } = useRequest(listResumes, []);
  const uploadInputRef = useRef(null);
  const [title, setTitle] = useState('');
  const [isPrimary, setIsPrimary] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [editingTitle, setEditingTitle] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  async function handleUpload(event) {
    event.preventDefault();
    setActionError('');
    setNotice('');
    const form = event.currentTarget;
    const file = uploadInputRef.current?.files?.[0];
    const fileError = validatePdf(file);
    if (fileError) {
      setActionError(fileError);
      return;
    }

    setIsSaving(true);
    try {
      await uploadResume(file, { title: title.trim(), setAsPrimary: isPrimary });
      form.reset();
      setTitle('');
      setIsPrimary(false);
      await reload();
      setNotice('Resume uploaded to your private account storage.');
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleReplace(resume, event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    const fileError = validatePdf(file);
    if (fileError) {
      setActionError(fileError);
      return;
    }

    setActionError('');
    setNotice('');
    setIsSaving(true);
    try {
      const result = await replaceResumeFile(resume._id, file, { title: resume.title });
      await reload();
      setNotice(result.cleanupWarning || 'Resume file replaced.');
    } catch (requestError) {
      setActionError(requestError.message);
      await reload();
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSaveTitle(resumeId) {
    setActionError('');
    setNotice('');
    setIsSaving(true);
    try {
      await updateResumeDetails(resumeId, { title: editingTitle.trim() });
      setEditingId('');
      await reload();
      setNotice('Resume title updated.');
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSetPrimary(resumeId) {
    setActionError('');
    setIsSaving(true);
    try {
      await setPrimaryResume(resumeId);
      await reload();
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleCleanup(resumeId) {
    setActionError('');
    setIsSaving(true);
    try {
      const result = await retryResumeCleanup(resumeId);
      await reload();
      setNotice(result.cleanupPending ? 'Private file cleanup is still pending. You can retry later.' : 'Pending private files cleaned up.');
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setActionError('');
    setIsSaving(true);
    try {
      await deleteResume(deleteTarget._id);
      setDeleteTarget(null);
      await reload();
    } catch (requestError) {
      setActionError(requestError.message);
      await reload();
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDownload(resume) {
    setActionError('');
    try {
      const blob = await downloadResume(resume._id);
      saveBlob(blob, resume.fileName);
    } catch (requestError) {
      setActionError(requestError.message);
    }
  }

  if (isLoading) return <LoadingState message="Loading your resumes…" />;
  if (error) return <ErrorState title="Resumes unavailable" message={error.message} onRetry={reload} />;

  const resumes = data?.resumes || [];
  return (
    <section>
      <PageHeader
        eyebrow="DOCUMENTS"
        title="Resume library"
        description="Manage private PDF copies for your applications. External links are not treated as private files."
      />
      {actionError && <p className="form-alert" role="alert">{actionError}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}

      <form className="panel-card resume-upload-form" onSubmit={handleUpload}>
        <div className="panel-heading">
          <div>
            <span className="panel-eyebrow">PRIVATE STORAGE</span>
            <h2><Upload size={17} /> Upload a resume</h2>
          </div>
          <span className="quiet-note">PDF · up to 10 MiB</span>
        </div>
        <div className="resume-upload-fields">
          <Input
            label="Resume title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={120}
            placeholder="e.g. Software Engineer Resume"
          />
          <label className="ui-field">
            <span className="ui-label">PDF file</span>
            <input
              ref={uploadInputRef}
              className="ui-input resume-file-input"
              type="file"
              accept=".pdf,application/pdf"
              required
            />
          </label>
          <label className="resume-primary-option">
            <input type="checkbox" checked={isPrimary} onChange={(event) => setIsPrimary(event.target.checked)} />
            Make primary
          </label>
          <Button type="submit" disabled={isSaving}><Upload size={15} /> Upload PDF</Button>
        </div>
      </form>

      {resumes.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No resumes yet"
          message="Upload a PDF to keep a private, downloadable copy in your CareerTrack account."
        />
      ) : (
        <div className="resume-library-list">
          {resumes.map((resume) => (
            <article className={`panel-card resume-library-card${resume.isDeleted ? ' is-removing' : ''}`} key={resume._id}>
              <div className="resume-card-icon"><FileText size={20} /></div>
              <div className="resume-card-main">
                {editingId === resume._id ? (
                  <form
                    className="resume-title-edit"
                    onSubmit={(event) => { event.preventDefault(); handleSaveTitle(resume._id); }}
                  >
                    <Input
                      aria-label="Resume title"
                      value={editingTitle}
                      onChange={(event) => setEditingTitle(event.target.value)}
                      maxLength={120}
                      required
                    />
                    <Button size="small" type="submit" disabled={isSaving}>Save title</Button>
                    <Button size="small" variant="ghost" onClick={() => setEditingId('')}>Cancel</Button>
                  </form>
                ) : (
                  <>
                    <div className="resume-title-row">
                      <h2>{resume.title || resume.fileName}</h2>
                      {resume.isPrimary && !resume.isDeleted && <span className="resume-primary-badge"><Star size={13} fill="currentColor" /> Primary</span>}
                      {resume.isDeleted && <span className="resume-pending-badge">Removal pending</span>}
                    </div>
                    <p>{resume.fileName} · {Math.ceil((resume.sizeBytes || 0) / 1024)} KB · added {formatDate(resume.createdAt)}</p>
                    {resume.cleanupPending && !resume.isDeleted && <p className="resume-cleanup-note">A replaced private file still needs cleanup.</p>}
                  </>
                )}
              </div>
              <div className="resume-card-actions">
                {resume.downloadAvailable && (
                  <Button size="small" variant="outline" disabled={isSaving} onClick={() => handleDownload(resume)}>
                    <Download size={15} /> Download
                  </Button>
                )}
                {!resume.isDeleted && !resume.isPrimary && (
                  <Button size="small" variant="ghost" disabled={isSaving} onClick={() => handleSetPrimary(resume._id)}>
                    <Star size={15} /> Make primary
                  </Button>
                )}
                {!resume.isDeleted && editingId !== resume._id && (
                  <Button
                    size="small"
                    variant="ghost"
                    disabled={isSaving}
                    onClick={() => { setEditingId(resume._id); setEditingTitle(resume.title || ''); }}
                  >
                    Edit title
                  </Button>
                )}
                {!resume.isDeleted && (
                  <label className="ui-button ui-button-ghost ui-button-small resume-replace-button">
                    <RefreshCw size={14} /> Replace PDF
                    <input type="file" accept=".pdf,application/pdf" onChange={(event) => handleReplace(resume, event)} disabled={isSaving} />
                  </label>
                )}
                {resume.cleanupPending && (
                  <Button size="small" variant="outline" disabled={isSaving} onClick={() => handleCleanup(resume._id)}>
                    Retry cleanup
                  </Button>
                )}
                <Button size="small" variant="ghost" disabled={isSaving} onClick={() => setDeleteTarget(resume)}>
                  <Trash2 size={15} /> {resume.isDeleted ? 'Retry removal' : 'Remove'}
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget?.isDeleted ? 'Retry private file removal?' : 'Remove this resume?'}
        message="This removes the resume from active use and deletes its stored PDF. This cannot be undone."
        confirmLabel={deleteTarget?.isDeleted ? 'Retry removal' : 'Remove resume'}
        isConfirming={isSaving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </section>
  );
}
