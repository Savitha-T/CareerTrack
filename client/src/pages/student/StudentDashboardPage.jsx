import {
  Activity,
  Award,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileCheck2,
  FileText,
  GraduationCap,
  TrendingUp,
} from 'lucide-react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { Link } from 'react-router-dom';
import MetricCard from '../../components/MetricCard.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import useRequest from '../../hooks/useRequest.js';
import { useAuth } from '../../hooks/useAuth.js';
import { formatDate, formatDateTime, opportunityForApplication } from '../../utils/display.js';
import { getStudentDashboard } from '../../services/student.service.js';

const CHART_COLORS = ['#657da9', '#7796c1', '#a88be3', '#8aa9dc', '#5a9679', '#cf7e86', '#9c8da8'];

function applicationChartData(byStatus = []) {
  return byStatus.map(({ status, count }) => ({
    name: status.replace(/_/g, ' '),
    count,
    status,
  }));
}

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const { data, isLoading, error, reload } = useRequest(
    () => getStudentDashboard({ page: 1, limit: 5 }),
    [],
  );

  if (isLoading) {
    return <LoadingState message="Loading your career overview…" />;
  }
  if (error) {
    return <ErrorState title="Dashboard unavailable" message={error.message} onRetry={reload} />;
  }

  const applicationCounts = new Map(
    (data?.applications?.byStatus || []).map((item) => [item.status, item.count]),
  );
  const statusData = applicationChartData(data?.applications?.byStatus);
  const nonZeroStatusData = statusData.filter((item) => item.count > 0);

  return (
    <section className="dashboard-page">
      <PageHeader
        eyebrow="STUDENT OVERVIEW"
        title={`Welcome back${user?.name ? `, ${user.name.split(' ')[0]}` : ''}`}
        description="A clear view of your profile readiness, applications, and upcoming conversations."
        actions={(
          <>
            <Link className="ui-button ui-button-secondary ui-button-medium" to="/student/profile">Complete profile</Link>
            <Link className="ui-button ui-button-outline ui-button-medium" to="/student/resumes">Manage resumes</Link>
          </>
        )}
      />

      <div className="dashboard-metrics">
        <MetricCard
          icon={TrendingUp}
          label="Profile completion"
          value={`${data?.profileCompletion?.percentage ?? 0}%`}
          detail="Based on your profile details"
          tone="purple"
        />
        <MetricCard
          icon={BriefcaseBusiness}
          label="Applications"
          value={data?.applications?.total ?? 0}
          detail="Across jobs and internships"
        />
        <MetricCard
          icon={Clock3}
          label="Under review"
          value={applicationCounts.get('under_review') || 0}
          detail="Currently being reviewed"
          tone="blue"
        />
        <MetricCard
          icon={CalendarDays}
          label="Upcoming interviews"
          value={data?.interviews?.upcomingCount ?? 0}
          detail="Scheduled conversations"
          tone="green"
        />
      </div>

      <div className="dashboard-grid dashboard-grid-main">
        <article className="panel-card chart-panel">
          <div className="panel-heading">
            <div>
              <span className="panel-eyebrow">APPLICATION OVERVIEW</span>
              <h2>Application status</h2>
            </div>
            <span className="panel-inline-value">
              {data?.applications?.total ?? 0} total
            </span>
          </div>
          {nonZeroStatusData.length === 0 ? (
            <EmptyState
              title="Your application journey starts here"
              message="When you apply to an opportunity, your status summary will appear here."
              action={<Link className="text-link" to="/student/jobs">Browse jobs</Link>}
            />
          ) : (
            <div className="chart-content">
              <div className="status-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={nonZeroStatusData}
                      dataKey="count"
                      nameKey="name"
                      innerRadius="62%"
                      outerRadius="88%"
                      paddingAngle={3}
                    >
                      {nonZeroStatusData.map((item, index) => (
                        <Cell key={item.status} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="chart-center-label">
                  <strong>{data?.applications?.total ?? 0}</strong>
                  <span>applications</span>
                </div>
              </div>
              <div className="chart-legend">
                {nonZeroStatusData.map((item, index) => (
                  <div className="legend-row" key={item.status}>
                    <span
                      className="legend-dot"
                      style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
                    />
                    <span>{item.name}</span>
                    <strong>{item.count}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </article>

        <article className="panel-card readiness-panel">
          <div className="panel-heading">
            <div>
              <span className="panel-eyebrow">PLACEMENT PROGRESS</span>
              <h2>Keep moving forward</h2>
            </div>
            <span className="readiness-icon"><GraduationCap size={19} /></span>
          </div>
          <div className="progress-ring-wrap">
            <div
              className="progress-ring"
              style={{ '--progress': `${data?.profileCompletion?.percentage ?? 0}%` }}
              aria-label={`Profile completion ${data?.profileCompletion?.percentage ?? 0}%`}
            >
              <div>
                <strong>{data?.profileCompletion?.percentage ?? 0}%</strong>
                <span>profile ready</span>
              </div>
            </div>
          </div>
          <div className="readiness-stat-list">
            <div><FileCheck2 size={16} /><span>Shortlisted applications</span><strong>{data?.placementProgress?.shortlistedApplications ?? 0}</strong></div>
            <div><CalendarDays size={16} /><span>Interviews scheduled</span><strong>{data?.placementProgress?.upcomingInterviews ?? 0}</strong></div>
            <div><CheckCircle2 size={16} /><span>Selected applications</span><strong>{data?.placementProgress?.selectedApplications ?? 0}</strong></div>
            <div><FileText size={16} /><span>Primary resume</span><strong>{data?.resumes?.hasPrimary ? 'Ready' : 'Missing'}</strong></div>
          </div>
          <p className="metric-disclaimer">
            Progress reflects recorded activity and does not predict employment outcomes.
          </p>
        </article>
      </div>

      <div className="dashboard-grid dashboard-grid-lower">
        <article className="panel-card">
          <div className="panel-heading">
            <div>
              <span className="panel-eyebrow">APPLICATION ACTIVITY</span>
              <h2>Recent applications</h2>
            </div>
            <Link className="text-link" to="/student/applications">View all</Link>
          </div>
          {data?.applications?.recent?.length ? (
            <div className="table-scroll">
              <table className="data-table compact-table">
                <thead><tr><th>Opportunity</th><th>Applied</th><th>Status</th></tr></thead>
                <tbody>
                  {data.applications.recent.map((application) => {
                    const opportunity = opportunityForApplication(application);
                    return (
                      <tr key={application._id}>
                        <td>
                          <Link className="table-primary-link" to={`/student/applications/${application._id}`}>
                            {opportunity.title || 'Opportunity'}
                          </Link>
                          <span className="table-secondary">{opportunity.company || 'Company'}</span>
                        </td>
                        <td>{formatDate(application.appliedAt)}</td>
                        <td><StatusBadge status={application.status} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="No applications yet"
              message="Explore published opportunities and submit your first application."
              action={<Link className="text-link" to="/student/jobs">Explore opportunities</Link>}
            />
          )}
        </article>

        <article className="panel-card">
          <div className="panel-heading">
            <div>
              <span className="panel-eyebrow">NEXT CONVERSATIONS</span>
              <h2>Upcoming interviews</h2>
            </div>
            <Link className="text-link" to="/student/interviews">View all</Link>
          </div>
          {data?.interviews?.upcoming?.length ? (
            <div className="upcoming-list">
              {data.interviews.upcoming.map((interview) => (
                <Link
                  className="upcoming-item"
                  key={interview._id}
                  to={`/student/interviews/${interview._id}`}
                >
                  <span className="calendar-date">
                    <strong>{new Date(interview.scheduledAt).getDate()}</strong>
                    <small>{new Date(interview.scheduledAt).toLocaleString(undefined, { month: 'short' })}</small>
                  </span>
                  <span className="upcoming-copy">
                    <strong>{interview.type ? interview.type.replace(/_/g, ' ') : `Round ${interview.round}`}</strong>
                    <small>{formatDateTime(interview.scheduledAt)} · Round {interview.round}</small>
                  </span>
                  <span className="upcoming-chevron">›</span>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={CalendarDays}
              title="No upcoming interviews"
              message="New interview schedules will appear here."
            />
          )}
        </article>
      </div>

      <div className="dashboard-grid dashboard-grid-lower">
        <article className="panel-card">
          <div className="panel-heading">
            <div>
              <span className="panel-eyebrow">SKILLS &amp; CREDENTIALS</span>
              <h2>Your profile highlights</h2>
            </div>
            <Link className="text-link" to="/student/profile">Manage</Link>
          </div>
          <div className="highlight-cards">
            <div className="highlight-card">
              <span className="highlight-icon purple-highlight"><GraduationCap size={17} /></span>
              <span><strong>{data?.skills?.total ?? 0}</strong><small>Skills listed</small></span>
            </div>
            <div className="highlight-card">
              <span className="highlight-icon blue-highlight"><Award size={17} /></span>
              <span><strong>{data?.certifications?.total ?? 0}</strong><small>Certifications</small></span>
            </div>
          </div>
        </article>

        <article className="panel-card">
          <div className="panel-heading">
            <div>
              <span className="panel-eyebrow">RECENT UPDATES</span>
              <h2>Activity</h2>
            </div>
            <Activity size={17} className="panel-heading-icon" />
          </div>
          {data?.recentActivity?.items?.length ? (
            <div className="activity-list">
              {data.recentActivity.items.map((item) => (
                <div className="activity-item" key={item._id}>
                  <span className="activity-mark"><Activity size={14} /></span>
                  <span><strong>{item.title}</strong><small>{item.message}</small></span>
                  <time>{formatDate(item.createdAt)}</time>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="Nothing new yet"
              message="Application updates and interview notifications will show here."
              action={<Link className="text-link" to="/student/notifications">Open notifications</Link>}
            />
          )}
        </article>
      </div>
    </section>
  );
}
