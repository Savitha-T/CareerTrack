import { useState } from 'react';
import { CalendarDays, Video } from 'lucide-react';
import { Link } from 'react-router-dom';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import useRequest from '../../hooks/useRequest.js';
import { listInterviews } from '../../services/student.service.js';
import { formatDateTime, titleCase } from '../../utils/display.js';

export default function InterviewsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const load = () => listInterviews({ page, limit: 20, ...(status ? { status } : {}) });
  const { data, isLoading, error, reload } = useRequest(load, [page, status]);

  return (
    <section>
      <PageHeader
        eyebrow="INTERVIEW SCHEDULE"
        title="Interviews"
        description="View upcoming conversations, completed rounds, and results shared by the placement team."
        actions={<label className="compact-filter"><span className="sr-only">Filter interviews</span><select className="ui-input" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">All interviews</option><option value="scheduled">Scheduled</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></label>}
      />
      {isLoading ? <LoadingState message="Loading interview schedules…" />
        : error ? <ErrorState title="Interviews unavailable" message={error.message} onRetry={reload} />
          : !data?.interviews?.length ? <EmptyState icon={CalendarDays} title="No interviews to show" message="Interview schedules and outcomes will appear here when available." />
            : (
              <>
                <div className="interview-list">
                  {data.interviews.map((interview) => (
                    <Link className="interview-card panel-card" key={interview._id} to={`/student/interviews/${interview._id}`}>
                      <span className="interview-date-block"><strong>{new Date(interview.scheduledAt).getDate()}</strong><small>{new Date(interview.scheduledAt).toLocaleString(undefined, { month: 'short' })}</small></span>
                      <span className="interview-main"><span className="panel-eyebrow">ROUND {interview.round} · {titleCase(interview.type)}</span><strong>{formatDateTime(interview.scheduledAt)}</strong><small>{interview.durationMinutes} minutes · {titleCase(interview.format)}</small></span>
                      <span className="interview-badges"><StatusBadge status={interview.status} /><StatusBadge status={interview.result} /></span>
                      <Video size={18} className="interview-card-icon" aria-hidden="true" />
                    </Link>
                  ))}
                </div>
                <Pagination page={data.pagination.page} totalPages={data.pagination.totalPages} onPageChange={setPage} disabled={isLoading} />
              </>
            )}
    </section>
  );
}
