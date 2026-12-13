export default function MetricCard({
  icon: Icon,
  label,
  value,
  detail,
  tone = 'navy',
}) {
  return (
    <article className={`metric-card metric-${tone}`}>
      <span className="metric-icon">
        {Icon && <Icon size={18} aria-hidden="true" />}
      </span>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      {detail && <span className="metric-detail">{detail}</span>}
    </article>
  );
}
