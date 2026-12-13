export function formatDate(value, options = {}) {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...options,
  }).format(date);
}

export function formatDateTime(value) {
  return formatDate(value, { hour: 'numeric', minute: '2-digit' });
}

export function futureDateTimeLocal(minutesFromNow = 10) {
  const date = new Date(Date.now() + minutesFromNow * 60 * 1000);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

export function titleCase(value = '') {
  return String(value)
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ');
}

export function opportunityForApplication(application) {
  if (application?.opportunity) {
    return application.opportunity;
  }
  return application?.job || application?.internship || {};
}

export function applicationOpportunityId(application) {
  const opportunity = opportunityForApplication(application);
  return opportunity?._id || application?.job?._id || application?.internship?._id;
}

export function currencyValue(compensation) {
  if (!compensation || (
    compensation.minimum === undefined &&
    compensation.maximum === undefined
  )) {
    return 'Compensation not specified';
  }
  const currency = compensation.currency || 'USD';
  const minimum = compensation.minimum;
  const maximum = compensation.maximum;
  if (minimum !== undefined && maximum !== undefined) {
    return `${currency} ${minimum.toLocaleString()} – ${maximum.toLocaleString()}`;
  }
  return `${currency} ${(minimum ?? maximum).toLocaleString()}`;
}
