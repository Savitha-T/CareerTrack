import { LoaderCircle } from 'lucide-react';

export default function LoadingState({
  message = 'Loading…',
  compact = false,
}) {
  return (
    <div
      className={`ui-state ui-loading${compact ? ' is-compact' : ''}`}
      role="status"
      aria-live="polite"
    >
      <LoaderCircle className="ui-loading-icon" size={compact ? 20 : 28} aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
