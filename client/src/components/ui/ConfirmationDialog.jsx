import { useEffect, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import Button from './Button.jsx';

export default function ConfirmationDialog({
  open,
  title = 'Are you sure?',
  message = 'This action cannot be undone.',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  isConfirming = false,
  onConfirm,
  onCancel,
}) {
  const dialogRef = useRef(null);
  const cancelRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return undefined;
    }

    if (open && !dialog.open) {
      dialog.showModal();
      cancelRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }

    return undefined;
  }, [open]);

  function handleCancel(event) {
    event.preventDefault();
    if (!isConfirming) {
      onCancel?.();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="ui-confirmation-dialog"
      aria-labelledby="confirmation-title"
      aria-describedby="confirmation-message"
      onCancel={handleCancel}
      onClick={(event) => {
        if (event.target === dialogRef.current && !isConfirming) {
          onCancel?.();
        }
      }}
    >
      <div className="confirmation-content">
        <span className="ui-state-icon confirmation-icon">
          <AlertTriangle size={22} aria-hidden="true" />
        </span>
        <h2 id="confirmation-title">{title}</h2>
        <p id="confirmation-message">{message}</p>
        <div className="confirmation-actions">
          <Button
            ref={cancelRef}
            variant="outline"
            disabled={isConfirming}
            onClick={onCancel}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={variant}
            disabled={isConfirming}
            onClick={onConfirm}
          >
            {isConfirming ? 'Please wait…' : confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
