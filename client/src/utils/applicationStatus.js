export const APPLICATION_STATUSES = [
  'pending',
  'under_review',
  'shortlisted',
  'interview_scheduled',
  'selected',
  'rejected',
  'withdrawn',
];

export const APPLICATION_STATUS_TRANSITIONS = {
  pending: ['under_review', 'rejected', 'withdrawn'],
  under_review: ['shortlisted', 'interview_scheduled', 'rejected', 'withdrawn'],
  shortlisted: ['interview_scheduled', 'selected', 'rejected', 'withdrawn'],
  interview_scheduled: ['selected', 'rejected', 'withdrawn'],
  selected: [],
  rejected: [],
  withdrawn: [],
};

export function getAllowedStatusTransitions(status) {
  return APPLICATION_STATUS_TRANSITIONS[status] || [];
}

export function getBulkStatusOptions(applications) {
  if (!applications.length) return [];
  return APPLICATION_STATUSES.filter((target) => applications.every(
    (application) => application.status === target ||
      getAllowedStatusTransitions(application.status).includes(target),
  ));
}
