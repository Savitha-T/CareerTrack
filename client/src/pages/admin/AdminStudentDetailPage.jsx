import { useState } from 'react';
import { ArrowLeft, Download, FileText, GraduationCap, ShieldCheck } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import Button from '../../components/ui/Button.jsx';
import ConfirmationDialog from '../../components/ui/ConfirmationDialog.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import useRequest from '../../hooks/useRequest.js';
import {
  downloadAdminStudentResume,
  getAdminStudent,
  updateAdminStudentStatus,
} from '../../services/admin.service.js';
import { formatDate, formatDateTime, opportunityForApplication, titleCase } from '../../utils/display.js';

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

export default function AdminStudentDetailPage() {
  const { studentId } = useParams();
  const [page, setPage] = useState(1);
  const [confirmStatus, setConfirmStatus] = useState(null);
  const [actionError, setActionError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const { data, isLoading, error, reload } = useRequest(
    () => getAdminStudent(studentId, { page, limit: 10 }),
    [studentId, page],
  );

  async function handleStatusChange() {
    if (!confirmStatus) return;
    setActionError('');
    setIsSaving(true);
    try {
      await updateAdminStudentStatus(studentId, confirmStatus.isActive);
      setConfirmStatus(null);
      await reload();
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDownload(resume) {
    setActionError('');
    try {
      const blob = await downloadAdminStudentResume(studentId, resume._id);
      saveBlob(blob, resume.fileName);
    } catch (requestError) {
      setActionError(requestError.message);
    }
  }

  if (isLoading) return <LoadingState message="Loading student details…" />;
  if (error) return <ErrorState title="Student unavailable" message={error.message} onRetry={reload} />;
  if (!data) return null;

  const { student, profile, skills = [], certifications = [], resume, readiness, applications, interviews } = data;
  const applicationRows = applications?.items || [];
  const interviewRows = interviews?.items || [];

  return (
    <section>
      <Link className="back-link" to="/admin/students"><ArrowLeft size={16} /> Back to students</Link>
      <PageHeader
        eyebrow="STUDENT PROFILE"
        title={student.name}
        description={`${student.email} · Joined ${formatDate(student.createdAt)}`}
        actions={(
          <Button
            variant={student.isActive ? 'danger' : 'outline'}
            disabled={isSaving}
            onClick={() => setConfirmStatus({ isActive: !student.isActive })}
          >
            <ShieldCheck size={16} /> {student.isActive ? 'Deactivate account' : 'Reactivate account'}
          </Button>
        )}
      />
      {actionError && <p className="form-alert" role="alert">{actionError}</p>}
      <div className="student-admin-summary-grid">
        <article className="panel-card student-admin-summary">
          <span className="panel-eyebrow">ACCOUNT</span>
          <span className={`account-status${student.isActive ? ' is-active' : ' is-inactive'}`}>{student.isActive ? 'Active' : 'Inactive'}</span>
          <p>Deactivation blocks future authenticated API access, including existing sessions.</p>
        </article>
        <article className="panel-card student-admin-summary">
          <span className="panel-eyebrow">PROFILE COMPLETION</span>
          <strong className="student-summary-value">{readiness?.profileCompletion?.percentage ?? 0}%</strong>
          <p>Calculated from profile, education, skills, certifications and professional links.</p>
        </article>
        <article className="panel-card student-admin-summary">
          <span className="panel-eyebrow">PLACEMENT ACTIVITY</span>
          <strong className="student-summary-value">{readiness?.placementProgress?.applicationsSubmitted ?? 0} applications</strong>
          <p>{readiness?.placementProgress?.selectedApplications ?? 0} selected · {readiness?.upcomingInterviews ?? 0} upcoming interviews</p>
        </article>
        <article className="panel-card student-admin-summary">
          <span className="panel-eyebrow">RESUME</span>
          <strong className="student-summary-value">{readiness?.hasPrimaryResume ? 'Primary resume ready' : 'No primary resume'}</strong>
          <p>Readiness indicators reflect recorded information and do not predict employment.</p>
        </article>
      </div>

      <div className="student-admin-detail-grid">
        <article className="panel-card student-admin-profile-card">
          <div className="panel-heading"><div><span className="panel-eyebrow">PROFILE</span><h2>{profile?.headline || 'Profile details'}</h2></div></div>
          {profile ? (
            <>
              {profile.bio && <p className="detail-paragraph">{profile.bio}</p>}
              <div className="student-contact-facts">
                {profile.phone && <span>{profile.phone}</span>}
                {profile.location && <span>{profile.location}</span>}
                {profile.linkedinUrl && <a href={profile.linkedinUrl} target="_blank" rel="noreferrer">LinkedIn</a>}
                {profile.githubUrl && <a href={profile.githubUrl} target="_blank" rel="noreferrer">GitHub</a>}
                {profile.portfolioUrl && <a href={profile.portfolioUrl} target="_blank" rel="noreferrer">Portfolio</a>}
              </div>
              <h3>Education</h3>
              {profile.education?.length ? (
                <div className="student-detail-list">
                  {profile.education.map((item, index) => (
                    <div key={item._id || `${item.institution}-${index}`}>
                      <strong>{item.degree}{item.fieldOfStudy ? ` · ${item.fieldOfStudy}` : ''}</strong>
                      <span>{item.institution}</span>
                      <small>{item.isCurrent ? 'Current' : formatDate(item.endDate)}{item.grade ? ` · ${item.grade}` : ''}</small>
                    </div>
                  ))}
                </div>
              ) : <p className="profile-empty-message">No education details provided.</p>}
            </>
          ) : <EmptyState icon={GraduationCap} title="Profile not completed" message="The student has not created a profile yet." />}
          <h3>Skills</h3>
          {skills.length ? <div className="skill-chip-list">{skills.map((skill) => <span className="skill-chip" key={skill._id}>{skill.name}<small>{titleCase(skill.category)} · {titleCase(skill.proficiency)}</small></span>)}</div> : <p className="profile-empty-message">No skills provided.</p>}
          <h3>Certifications</h3>
          {certifications.length ? (
            <div className="student-detail-list">
              {certifications.map((certification) => (
                <div key={certification._id}>
                  <strong>{certification.name}</strong><span>{certification.issuer}</span>
                  <small>{formatDate(certification.issueDate)}{certification.expiryDate ? ` — ${formatDate(certification.expiryDate)}` : ''}</small>
                </div>
              ))}
            </div>
          ) : <p className="profile-empty-message">No certifications provided.</p>}
          <h3>Primary resume</h3>
          {resume ? (
            <div className="resume-metadata">
              <FileText size={17} />
              <span><strong>{resume.title || resume.fileName}</strong><small>{resume.contentType} · {Math.ceil((resume.sizeBytes || 0) / 1024)} KB</small></span>
              {resume.downloadAvailable && <Button size="small" variant="outline" onClick={() => handleDownload(resume)}><Download size={14} /> Protected download</Button>}
            </div>
          ) : <p className="profile-empty-message">No active primary resume.</p>}
          <p className="privacy-note">Resume files are available only through this authenticated admin endpoint. Legacy external URLs are not presented as private.</p>
        </article>

        <article className="panel-card student-admin-history-card">
          <div className="panel-heading"><div><span className="panel-eyebrow">RECRUITMENT HISTORY</span><h2>Applications</h2></div><span className="panel-inline-value">{applications?.pagination?.total ?? 0}</span></div>
          {applicationRows.length ? (
            <div className="table-scroll">
              <table className="data-table compact-table">
                <thead><tr><th>Opportunity</th><th>Applied</th><th>Status</th></tr></thead>
                <tbody>{applicationRows.map((application) => {
                  const opportunity = opportunityForApplication(application);
                  return <tr key={application._id}><td><Link className="table-primary-link" to={`/admin/applications/${application._id}`}>{opportunity.title || 'Opportunity'}</Link><span className="table-secondary">{opportunity.company || 'Company'}</span></td><td>{formatDate(application.appliedAt)}</td><td><StatusBadge status={application.status} /></td></tr>;
                })}</tbody>
              </table>
            </div>
          ) : <p className="profile-empty-message">No applications recorded.</p>}
          <div className="panel-heading student-history-subheading"><div><span className="panel-eyebrow">INTERVIEW HISTORY</span><h2>Interviews</h2></div><span className="panel-inline-value">{interviews?.pagination?.total ?? 0}</span></div>
          {interviewRows.length ? (
            <div className="student-interview-history">
              {interviewRows.map((interview) => (
                <article key={interview._id} className="student-interview-history-item">
                  <div><strong>{interview.application?.opportunity?.title || 'Opportunity'} · Round {interview.round}</strong><span>{titleCase(interview.type)} · {formatDateTime(interview.scheduledAt)}</span></div>
                  <StatusBadge status={interview.result || interview.status} />
                  {interview.score !== undefined && <small>Score: {interview.score}/100</small>}
                  {interview.feedback && <p>{interview.feedback}</p>}
                </article>
              ))}
            </div>
          ) : <p className="profile-empty-message">No interviews recorded.</p>}
          <Pagination
            page={applications?.pagination?.page}
            totalPages={Math.max(applications?.pagination?.totalPages || 0, interviews?.pagination?.totalPages || 0)}
            onPageChange={setPage}
            disabled={isLoading}
          />
        </article>
      </div>
      <ConfirmationDialog
        open={Boolean(confirmStatus)}
        title={confirmStatus?.isActive ? 'Reactivate student account?' : 'Deactivate student account?'}
        message={confirmStatus?.isActive ? 'The student will be able to authenticate again.' : 'The student will be blocked from authenticated API access immediately on their next request.'}
        confirmLabel={confirmStatus?.isActive ? 'Reactivate' : 'Deactivate'}
        variant={confirmStatus?.isActive ? 'primary' : 'danger'}
        isConfirming={isSaving}
        onCancel={() => setConfirmStatus(null)}
        onConfirm={handleStatusChange}
      />
    </section>
  );
}
