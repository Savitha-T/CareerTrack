import { Inbox } from 'lucide-react';

export default function EmptyState({
  icon: Icon = Inbox,
  title = 'Nothing to show yet',
  message = 'When there is something to display, it will appear here.',
  action,
}) {
  return (
    <section className="ui-state ui-empty-state">
      <span className="ui-state-icon empty-icon">
        <Icon size={22} aria-hidden="true" />
      </span>
      <h2>{title}</h2>
      <p>{message}</p>
      {action && <div className="ui-empty-action">{action}</div>}
    </section>
  );
}
