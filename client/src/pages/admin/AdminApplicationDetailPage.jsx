import { useEffect, useState } from 'react';
import { ArrowLeft, CalendarPlus, Download, FileText, MessageSquareText, UserRound } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import Input from '../../components/ui/Input.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import useRequest from '../../hooks/useRequest.js';
import {
  addApplicationReviewNote,
  getAdminApplication,
  listApplicationInterviews,
  listApplicationReviewNotes,
  recordInterviewResult,
  scheduleInterview,
  updateApplicationStatus,
  updateInterviewSchedule,
  cancelInterview,
  downloadAdminStudentResume,
} from '../../services/admin.service.js';
import { formatDate, formatDateTime, opportunityForApplication, titleCase } from '../../utils/display.js';
import { getAllowedStatusTransitions } from '../../utils/applicationStatus.js';

function localDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function dateToIso(value) {
  return value ? new Date(value).toISOString() : '';
}

function downloadBlob(blob, fileName) {
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName || 'resume.pdf';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(objectUrl);
}

export default function AdminApplicationDetailPage() {
  const { applicationId } = useParams();
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [schedule, setSchedule] = useState({ round: '1', type: 'technical', scheduledAt: '', durationMinutes: '60', format: 'online', meetingUrl: '', location: '', meetingDetails: '' });
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const { data: applicationData, isLoading, error, reload: reloadApplication } = useRequest(
    () => getAdminApplication(applicationId),
    [applicationId],
  );
  const { data: notesData, reload: reloadNotes } = useRequest(
    () => listApplicationReviewNotes(applicationId, { page: 1, limit: 20 }),
    [applicationId],
  );
  const { data: interviewsData, reload: reloadInterviews } = useRequest(
    () => listApplicationInterviews(applicationId, { page: 1, limit: 50 }),
    [applicationId],
  );
  useEffect(() => {
    const nextRound = (interviewsData?.interviews || []).reduce(
      (round, interview) => Math.max(round, interview.round),
      0,
    ) + 1;
    setSchedule((current) => ({ ...current, round: String(nextRound) }));
  }, [interviewsData?.interviews]);
  const application = applicationData?.application;
  const opportunity = opportunityForApplication(application);
  const student = application?.student || {};
  const studentProfile = application?.studentProfile || {};
  const profile = studentProfile.profile;
  const allowedStatuses = getAllowedStatusTransitions(application?.status);

  async function refreshAll() {
    await Promise.all([reloadApplication(), reloadNotes(), reloadInterviews()]);
  }

  async function handleStatusUpdate(event) {
    event.preventDefault();
    if (!status) return;
    setFormError('');
    setIsSaving(true);
    try {
      await updateApplicationStatus(applicationId, { status, ...(statusNote.trim() ? { note: statusNote.trim() } : {}) });
      setStatus('');
      setStatusNote('');
      await refreshAll();
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleNoteSubmit(event) {
    event.preventDefault();
    setFormError('');
    setIsSaving(true);
    try {
      await addApplicationReviewNote(applicationId, { note: note.trim() });
      setNote('');
      await reloadNotes();
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleScheduleSubmit(event) {
    event.preventDefault();
    setFormError('');
    setIsSaving(true);
    const payload = {
      round: Number(schedule.round),
      type: schedule.type,
      scheduledAt: dateToIso(schedule.scheduledAt),
      durationMinutes: Number(schedule.durationMinutes),
      format: schedule.format,
      ...(schedule.meetingUrl.trim() ? { meetingUrl: schedule.meetingUrl.trim() } : {}),
      ...(schedule.location.trim() ? { location: schedule.location.trim() } : {}),
      ...(schedule.meetingDetails.trim() ? { meetingDetails: schedule.meetingDetails.trim() } : {}),
    };
    try {
      await scheduleInterview(applicationId, payload);
      setSchedule({ round: String(Number(schedule.round) + 1), type: schedule.type, scheduledAt: '', durationMinutes: '60', format: schedule.format, meetingUrl: '', location: '', meetingDetails: '' });
      await refreshAll();
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleResult(interviewId, event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setFormError('');
    setIsSaving(true);
    try {
      await recordInterviewResult(interviewId, {
        result: formData.get('result'),
        ...(formData.get('score') === '' ? {} : { score: Number(formData.get('score')) }),
        ...(formData.get('feedback') ? { feedback: formData.get('feedback') } : {}),
      });
      await refreshAll();
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleReschedule(interview, event) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setFormError('');
    setIsSaving(true);
    try {
      await updateInterviewSchedule(interview._id, { scheduledAt: dateToIso(formData.get('scheduledAt')) });
      await reloadInterviews();
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleCancel(interviewId) {
    setFormError('');
    setIsSaving(true);
    try {
      await cancelInterview(interviewId);
      await refreshAll();
    } catch (requestError) {
      setFormError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleResumeDownload(resume) {
    setFormError('');
    try {
      const blob = await downloadAdminStudentResume(student._id, resume._id);
      downloadBlob(blob, resume.fileName);
    } catch (requestError) {
      setFormError(requestError.message);
    }
  }

  if (isLoading) return <LoadingState message="Loading application review…" />;
  if (error) return <ErrorState title="Application unavailable" message={error.message} onRetry={reloadApplication} />;
  if (!application) return null;

  return (
    <section>
      <Link className="back-link" to="/admin/applications"><ArrowLeft size={16} /> Back to applications</Link>
      <PageHeader eyebrow={`${titleCase(application.opportunityType)} APPLICATION`} title={opportunity.title || 'Application review'} description={`${opportunity.company || 'Company'} · Applied ${formatDate(application.appliedAt)}`} actions={<StatusBadge status={application.status} />} />
      {formError && <p className="form-alert" role="alert">{formError}</p>}
      <div className="admin-review-grid">
        <div className="admin-review-main">
          <article className="panel-card admin-review-card">
            <div className="panel-heading"><div><span className="panel-eyebrow">APPLICANT</span><h2><UserRound size={17} /> {student.name || 'Student details'}</h2></div></div>
            <div className="student-contact-facts"><span>{student.email || 'Email unavailable'}</span>{profile?.phone && <span>{profile.phone}</span>}{profile?.location && <span>{profile.location}</span>}</div>
            {profile && <><h3>Profile</h3>{profile.headline && <strong className="profile-headline">{profile.headline}</strong>}{profile.bio && <p className="detail-paragraph">{profile.bio}</p>}<div className="student-link-row">{profile.linkedinUrl && <a href={profile.linkedinUrl} target="_blank" rel="noreferrer">LinkedIn profile</a>}{profile.githubUrl && <a href={profile.githubUrl} target="_blank" rel="noreferrer">GitHub profile</a>}{profile.portfolioUrl && <a href={profile.portfolioUrl} target="_blank" rel="noreferrer">Portfolio</a>}</div></>}
            <h3>Education</h3>
            {profile?.education?.length ? <div className="student-detail-list">{profile.education.map((item, index) => <div key={item._id || `${item.institution}-${index}`}><strong>{item.degree}{item.fieldOfStudy ? ` · ${item.fieldOfStudy}` : ''}</strong><span>{item.institution}</span><small>{formatDate(item.startDate)} — {item.isCurrent ? 'Present' : formatDate(item.endDate)}{item.grade ? ` · ${item.grade}` : ''}</small></div>)}</div> : <p className="profile-empty-message">No education details provided.</p>}
            <h3>Skills</h3>
            {studentProfile.skills?.length ? <div className="skill-chip-list">{studentProfile.skills.map((skill) => <span className="skill-chip" key={skill._id}>{skill.name}<small>{titleCase(skill.category)} · {titleCase(skill.proficiency)}</small></span>)}</div> : <p className="profile-empty-message">No skills provided.</p>}
            <h3>Certifications</h3>
            {studentProfile.certifications?.length ? <div className="student-detail-list">{studentProfile.certifications.map((cert) => <div key={cert._id}><strong>{cert.name}</strong><span>{cert.issuer}</span><small>{formatDate(cert.issueDate)}{cert.expiryDate ? ` — ${formatDate(cert.expiryDate)}` : ''}</small></div>)}</div> : <p className="profile-empty-message">No certifications provided.</p>}
            {studentProfile.primaryResume && <div className="resume-metadata"><FileText size={17} /><span><strong>{studentProfile.primaryResume.title || studentProfile.primaryResume.fileName}</strong><small>{studentProfile.primaryResume.contentType} · {Math.ceil((studentProfile.primaryResume.sizeBytes || 0) / 1024)} KB · primary resume</small></span>{studentProfile.primaryResume.downloadAvailable && <Button size="small" variant="outline" onClick={() => handleResumeDownload(studentProfile.primaryResume)}><Download size={14} /> Protected download</Button>}</div>}
            <p className="privacy-note">Resume metadata is shown here. Stored files are available only through this protected admin endpoint; external resume URLs are not presented as private.</p>
            {application.coverLetter && <><h3>Cover letter</h3><p className="detail-paragraph preserve-whitespace">{application.coverLetter}</p></>}
          </article>
          <article className="panel-card">
            <div className="panel-heading"><div><span className="panel-eyebrow">INTERVIEW MANAGEMENT</span><h2>Interview rounds</h2></div></div>
            {interviewsData?.interviews?.length ? <div className="admin-interview-list">{interviewsData.interviews.map((interview) => <article className="admin-interview-card" key={interview._id}><div className="admin-interview-heading"><div><strong>Round {interview.round} · {titleCase(interview.type)}</strong><small>{formatDateTime(interview.scheduledAt)} · {interview.durationMinutes} min · {titleCase(interview.format)}</small></div><StatusBadge status={interview.status} /></div>{interview.meetingUrl && <a href={interview.meetingUrl} target="_blank" rel="noreferrer">Open meeting link</a>}{interview.location && <p>{interview.location}</p>}{interview.meetingDetails && <p>{interview.meetingDetails}</p>}{interview.status === 'scheduled' && <><form className="inline-form" onSubmit={(event) => handleReschedule(interview, event)}><Input label="Reschedule to" name="scheduledAt" type="datetime-local" min={localDateTime(new Date())} defaultValue={localDateTime(interview.scheduledAt)} required /><Button size="small" variant="outline" type="submit" disabled={isSaving}>Reschedule</Button></form><Button size="small" variant="ghost" disabled={isSaving} onClick={() => handleCancel(interview._id)}>Cancel interview</Button><form className="inline-form interview-result-form" onSubmit={(event) => handleResult(interview._id, event)}><label className="ui-field"><span className="ui-label">Record result</span><select className="ui-input" name="result" defaultValue="passed"><option value="passed">Passed</option><option value="failed">Failed</option><option value="no_show">No show</option></select></label><Input label="Score (0-100)" type="number" name="score" min="0" max="100" /><Input label="Feedback" name="feedback" maxLength="3000" /><Button size="small" type="submit" disabled={isSaving}>Save result</Button></form></>}{interview.status === 'completed' && <div className="interview-result-display"><StatusBadge status={interview.result} />{interview.score !== undefined && <span>Score: {interview.score}/100</span>}{interview.feedback && <p>{interview.feedback}</p>}</div>}</article>)}</div> : <EmptyState title="No interview rounds scheduled" message="Schedule an interview after confirming the applicant’s availability." />}
            <form className="admin-form-card interview-schedule-form" onSubmit={handleScheduleSubmit}><h3><CalendarPlus size={16} /> Schedule a round</h3><div className="form-grid"><Input label="Round number" type="number" min="1" max="50" value={schedule.round} onChange={(event) => setSchedule({ ...schedule, round: event.target.value })} required /><label className="ui-field"><span className="ui-label">Round type</span><select className="ui-input" value={schedule.type} onChange={(event) => setSchedule({ ...schedule, type: event.target.value })}><option value="screening">Screening</option><option value="technical">Technical</option><option value="hr">HR</option><option value="assessment">Assessment</option><option value="other">Other</option></select></label><Input label="Date and time" type="datetime-local" min={localDateTime(new Date())} value={schedule.scheduledAt} onChange={(event) => setSchedule({ ...schedule, scheduledAt: event.target.value })} required /><Input label="Duration (minutes)" type="number" min="1" max="1440" value={schedule.durationMinutes} onChange={(event) => setSchedule({ ...schedule, durationMinutes: event.target.value })} /></div><div className="form-grid"><label className="ui-field"><span className="ui-label">Format</span><select className="ui-input" value={schedule.format} onChange={(event) => setSchedule({ ...schedule, format: event.target.value })}><option value="online">Online</option><option value="in_person">In person</option><option value="phone">Phone</option></select></label>{schedule.format === 'online' && <Input label="Meeting URL" type="url" value={schedule.meetingUrl} onChange={(event) => setSchedule({ ...schedule, meetingUrl: event.target.value })} required />}{schedule.format === 'in_person' && <Input label="Location" value={schedule.location} onChange={(event) => setSchedule({ ...schedule, location: event.target.value })} required />}{schedule.format === 'phone' && <Input label="Phone meeting details or URL" value={schedule.meetingDetails} onChange={(event) => setSchedule({ ...schedule, meetingDetails: event.target.value })} required />}</div><Button type="submit" disabled={isSaving}><CalendarPlus size={15} /> Schedule interview</Button></form>
          </article>
        </div>
        <aside className="admin-review-aside">
          <article className="panel-card admin-review-card"><div className="panel-heading"><div><span className="panel-eyebrow">APPLICATION STATUS</span><h2>Update decision</h2></div></div><p className="quiet-note">Only allowed next steps are available. Final statuses cannot be reopened.</p><form className="stacked-form" onSubmit={handleStatusUpdate}><label className="ui-field"><span className="ui-label">Next status</span><select className="ui-input" value={status} onChange={(event) => setStatus(event.target.value)} required><option value="">Select status</option>{allowedStatuses.map((value) => <option value={value} key={value}>{titleCase(value)}</option>)}</select></label><label className="ui-field"><span className="ui-label">Optional status history note</span><textarea className="ui-input ui-textarea" rows="3" maxLength="1000" value={statusNote} onChange={(event) => setStatusNote(event.target.value)} /></label><Button type="submit" disabled={isSaving || !status}>Update status</Button></form></article>
          <article className="panel-card admin-review-card"><div className="panel-heading"><div><span className="panel-eyebrow">INTERNAL ONLY</span><h2><MessageSquareText size={16} /> Review notes</h2></div></div><p className="quiet-note">Notes are internal to administrators and are never included in student application responses.</p><form className="stacked-form" onSubmit={handleNoteSubmit}><label className="ui-field"><span className="ui-label">Append review note</span><textarea className="ui-input ui-textarea" rows="3" value={note} onChange={(event) => setNote(event.target.value)} maxLength="2000" required /></label><Button type="submit" size="small" disabled={isSaving || !note.trim()}>Add internal note</Button></form><div className="review-note-list">{notesData?.notes?.length ? notesData.notes.map((item) => <div className="review-note" key={item._id}><p>{item.note}</p><small>{item.author?.name || 'Admin'} · {formatDateTime(item.createdAt)}</small></div>) : <p className="profile-empty-message">No review notes yet.</p>}</div></article>
        </aside>
      </div>
    </section>
  );
}
