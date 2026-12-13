import { useId } from 'react';

export default function Input({
  id,
  label,
  helperText,
  error,
  className = '',
  'aria-describedby': externalDescribedBy,
  ...inputProps
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [
    helperText ? hintId : null,
    error ? errorId : null,
    externalDescribedBy,
  ].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`ui-field${className ? ` ${className}` : ''}`}>
      {label && <label className="ui-label" htmlFor={inputId}>{label}</label>}
      <input
        id={inputId}
        className={`ui-input${error ? ' has-error' : ''}`}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        {...inputProps}
      />
      {helperText && !error && (
        <span className="ui-field-hint" id={hintId}>{helperText}</span>
      )}
      {error && <span className="ui-field-error" id={errorId}>{error}</span>}
    </div>
  );
}
