import { ArrowLeft, CalendarDays, MapPin, Video } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import useRequest from '../../hooks/useRequest.js';
import { getInterview } from '../../services/student.service.js';
import { formatDateTime, titleCase } from '../../utils/display.js';

export default function InterviewDetailPage() {
  const { interviewId } = useParams();
  const { data, isLoading, error, reload } = useRequest(
    () => getInterview(interviewId),
    [interviewId],
  );
  const interview = data?.interview;

  if (isLoading) return <LoadingState message="Loading interview details…" />;
  if (error) return <ErrorState title="Interview unavailable" message={error.message} onRetry={reload} />;
  if (!interview) return null;

  return (
    <section>
      <Link className="back-link" to="/student/interviews"><ArrowLeft size={16} /> Back to interviews</Link>
      <PageHeader
        eyebrow={`INTERVIEW ROUND ${interview.round}`}
        title={`${titleCase(interview.type)} interview`}
        description={formatDateTime(interview.scheduledAt)}
        actions={<StatusBadge status={interview.status} />}
      />
      <article className="panel-card interview-detail-card">
        <div className="detail-facts">
          <div><CalendarDays size={16} /><span><small>Date and time</small><strong>{formatDateTime(interview.scheduledAt)}</strong></span></div>
          <div><Video size={16} /><span><small>Format</small><strong>{titleCase(interview.format)}</strong></span></div>
          <div><span><small>Duration</small><strong>{interview.durationMinutes} minutes</strong></span></div>
        </div>
        {(interview.meetingUrl || interview.location || interview.meetingDetails) && (
          <div className="meeting-info">
            <MapPin size={17} aria-hidden="true" />
            <div>
              <h2>Meeting information</h2>
              {interview.meetingUrl && <a className="meeting-link" href={interview.meetingUrl} target="_blank" rel="noreferrer">Open meeting link</a>}
              {interview.location && <p>{interview.location}</p>}
              {interview.meetingDetails && <p className="preserve-whitespace">{interview.meetingDetails}</p>}
            </div>
          </div>
        )}
        <div className="result-panel">
          <span className="panel-eyebrow">INTERVIEW RESULT</span>
          <div className="result-heading"><StatusBadge status={interview.result} />{interview.score !== undefined && <strong>{interview.score}/100</strong>}</div>
          {interview.feedback && <p>{interview.feedback}</p>}
          {interview.result === 'pending' && <p>The placement team has not recorded a result yet.</p>}
        </div>
      </article>
    </section>
  );
}
