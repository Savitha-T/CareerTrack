import { useState } from 'react';
import { BriefcaseBusiness, CalendarDays, FileText, GraduationCap, UsersRound } from 'lucide-react';
import { CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link } from 'react-router-dom';
import MetricCard from '../../components/MetricCard.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import useRequest from '../../hooks/useRequest.js';
import { getAdminDashboard } from '../../services/admin.service.js';
import { formatDate, formatDateTime, opportunityForApplication, titleCase } from '../../utils/display.js';

const COLORS = ['#647ca5', '#8198c3', '#a88be3', '#5a9679', '#c87882', '#9c8da8', '#c49b67'];

export default function AdminDashboardPage() {
  const [rangeDays, setRangeDays] = useState('30');
  const to = new Date();
  const from = new Date(to.getTime() - Number(rangeDays) * 24 * 60 * 60 * 1000);
  const { data, isLoading, error, reload } = useRequest(
    () => getAdminDashboard({ from: from.toISOString(), to: to.toISOString(), page: 1, limit: 6 }),
    [rangeDays],
  );
  if (isLoading) return <LoadingState message="Loading placement analytics…" />;
  if (error) return <ErrorState title="Dashboard unavailable" message={error.message} onRetry={reload} />;

  const statusData = (data?.applications?.byStatus || []).filter((row) => row.count > 0);
  const publishedJobs = data?.opportunities?.jobs?.byStatus?.find((row) => row.status === 'published')?.count || 0;
  const publishedInternships = data?.opportunities?.internships?.byStatus?.find((row) => row.status === 'published')?.count || 0;
  return (
    <section>
      <PageHeader
        eyebrow="PLACEMENT OPERATIONS"
        title="Admin dashboard"
        description="A data-based overview of student activity, opportunities, applications, and interviews."
        actions={<label className="compact-filter"><span className="sr-only">Application trend period</span><select className="ui-input" value={rangeDays} onChange={(event) => setRangeDays(event.target.value)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></label>}
      />
      <div className="dashboard-metrics">
        <MetricCard icon={UsersRound} label="Students" value={data?.students?.total ?? 0} detail={`${data?.students?.active ?? 0} active`} tone="purple" />
        <MetricCard icon={BriefcaseBusiness} label="Opportunities" value={(data?.opportunities?.jobs?.total || 0) + (data?.opportunities?.internships?.total || 0)} detail={`${publishedJobs + publishedInternships} published`} />
        <MetricCard icon={FileText} label="Applications" value={data?.applications?.total ?? 0} detail="Across all opportunities" tone="blue" />
        <MetricCard icon={GraduationCap} label="Selected students" value={data?.selectionOutcomes?.selectedStudents ?? 0} detail="Students with a selected application" tone="green" />
      </div>
      <div className="dashboard-grid dashboard-grid-main">
        <article className="panel-card chart-panel">
          <div className="panel-heading"><div><span className="panel-eyebrow">APPLICATION VOLUME</span><h2>Application trends</h2></div><span className="panel-inline-value">{titleCase(data?.applicationTrends?.granularity || 'day')}</span></div>
          <div className="admin-trend-chart">
            <ResponsiveContainer width="100%" height="100%"><LineChart data={data?.applicationTrends?.buckets || []} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}><CartesianGrid stroke="#edf0f5" vertical={false} /><XAxis dataKey="period" tickFormatter={(value) => formatDate(value, { month: 'short', day: 'numeric' })} tick={{ fontSize: 10, fill: '#7b879b' }} /><YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#7b879b' }} /><Tooltip labelFormatter={(value) => formatDate(value)} /><Line type="monotone" dataKey="applications" stroke="#7660a8" strokeWidth={2.5} dot={{ r: 2 }} activeDot={{ r: 5 }} /></LineChart></ResponsiveContainer>
          </div>
        </article>
        <article className="panel-card chart-panel">
          <div className="panel-heading"><div><span className="panel-eyebrow">CURRENT PIPELINE</span><h2>Applications by status</h2></div><span className="panel-inline-value">{data?.applications?.total ?? 0} total</span></div>
          {statusData.length ? <div className="chart-content"><div className="status-chart"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={statusData} dataKey="count" nameKey="status" innerRadius="62%" outerRadius="88%" paddingAngle={3}>{statusData.map((item, index) => <Cell key={item.status} fill={COLORS[index % COLORS.length]} />)}</Pie><Tooltip formatter={(value, name) => [value, titleCase(name)]} /></PieChart></ResponsiveContainer><div className="chart-center-label"><strong>{data?.applications?.total ?? 0}</strong><span>applications</span></div></div><div className="chart-legend">{statusData.map((item, index) => <div className="legend-row" key={item.status}><span className="legend-dot" style={{ backgroundColor: COLORS[index % COLORS.length] }} /><span>{titleCase(item.status)}</span><strong>{item.count}</strong></div>)}</div></div> : <EmptyState title="No applications yet" message="Application status analytics will appear when students apply." />}
        </article>
      </div>
      <div className="dashboard-grid dashboard-grid-lower admin-dashboard-lower">
        <article className="panel-card">
          <div className="panel-heading"><div><span className="panel-eyebrow">RECRUITMENT QUEUE</span><h2>Recent applications</h2></div><Link className="text-link" to="/admin/applications">Review all</Link></div>
          {data?.recentApplications?.applications?.length ? <div className="table-scroll"><table className="data-table compact-table"><thead><tr><th>Student</th><th>Opportunity</th><th>Applied</th><th>Status</th></tr></thead><tbody>{data.recentApplications.applications.map((application) => { const opportunity = opportunityForApplication(application); return <tr key={application._id}><td><span className="table-primary-text">{application.student?.name || 'Student'}</span><span className="table-secondary">{application.student?.email}</span></td><td><span className="table-primary-text">{opportunity.title || 'Opportunity'}</span><span className="table-secondary">{opportunity.company || 'Company'}</span></td><td>{formatDate(application.appliedAt)}</td><td><StatusBadge status={application.status} /></td></tr>; })}</tbody></table></div> : <EmptyState title="No recent applications" message="New student applications will appear here." />}
        </article>
        <article className="panel-card admin-quick-links">
          <div className="panel-heading"><div><span className="panel-eyebrow">OPERATIONS</span><h2>Recruitment overview</h2></div></div>
          <div className="admin-ops-summary"><div><BriefcaseBusiness size={17} /><span>Jobs</span><strong>{data?.opportunities?.jobs?.total ?? 0}</strong><small>{publishedJobs} published</small></div><div><BriefcaseBusiness size={17} /><span>Internships</span><strong>{data?.opportunities?.internships?.total ?? 0}</strong><small>{publishedInternships} published</small></div><div><CalendarDays size={17} /><span>Interviews</span><strong>{data?.interviews?.total ?? 0}</strong><small>{data?.interviews?.byStatus?.find((row) => row.status === 'scheduled')?.count || 0} scheduled</small></div></div>
          <p className="metric-disclaimer">{data?.selectionOutcomes?.definition}</p>
        </article>
      </div>
      {data?.recentActivity?.items?.length > 0 && <article className="panel-card admin-activity-panel"><div className="panel-heading"><div><span className="panel-eyebrow">SYSTEM ACTIVITY</span><h2>Recent placement activity</h2></div></div><div className="activity-feed">{data.recentActivity.items.slice(0, 5).map((activity) => <div className="activity-row" key={activity._id}><span className="activity-marker" /><div><strong>{activity.title}</strong><p>{activity.message}</p></div><time>{formatDateTime(activity.createdAt)}</time></div>)}</div></article>}
    </section>
  );
}
