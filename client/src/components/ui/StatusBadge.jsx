const STATUS_LABELS = {
  pending: 'Pending',
  under_review: 'Under review',
  shortlisted: 'Shortlisted',
  interview_scheduled: 'Interview scheduled',
  selected: 'Selected',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
  published: 'Published',
  draft: 'Draft',
  closed: 'Closed',
  scheduled: 'Scheduled',
  completed: 'Completed',
  cancelled: 'Cancelled',
  passed: 'Passed',
  failed: 'Failed',
  no_show: 'No show',
  read: 'Read',
  unread: 'Unread',
};

function statusClass(value) {
  return String(value || 'unknown')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'unknown';
}

export default function StatusBadge({ status, label }) {
  const normalized = statusClass(status);
  const displayLabel = label || STATUS_LABELS[status] || String(status || 'Unknown');

  return (
    <span className={`ui-status-badge status-${normalized}`}>
      <span className="status-indicator" aria-hidden="true" />
      {displayLabel}
    </span>
  );
}
