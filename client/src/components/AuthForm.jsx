import { useState } from 'react';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';

const FORM_CONFIG = {
  studentLogin: {
    title: 'Welcome back',
    description: 'Sign in to continue your career journey.',
    submitLabel: 'Sign in as a student',
    fields: ['email', 'password'],
  },
  studentRegistration: {
    title: 'Create your student account',
    description: 'Start building your career profile with CareerTrack.',
    submitLabel: 'Create student account',
    fields: ['name', 'email', 'password'],
  },
  adminLogin: {
    title: 'Placement team sign in',
    description: 'Access CareerTrack using your administrator account.',
    submitLabel: 'Sign in as an admin',
    fields: ['email', 'password'],
  },
};

const FIELD_CONFIG = {
  name: {
    label: 'Full name',
    type: 'text',
    autoComplete: 'name',
    placeholder: 'Your full name',
    minLength: 2,
    maxLength: 100,
  },
  email: {
    label: 'Email address',
    type: 'email',
    autoComplete: 'email',
    placeholder: 'you@example.com',
  },
  password: {
    label: 'Password',
    type: 'password',
    autoComplete: 'current-password',
    placeholder: 'At least 8 characters',
    minLength: 8,
    maxLength: 72,
  },
};

function fieldErrorsByName(errors) {
  return errors.reduce((result, error) => {
    if (error.field && !result[error.field]) {
      result[error.field] = error.message;
    }
    return result;
  }, {});
}

export default function AuthForm({
  mode,
  onSubmit,
  footer,
}) {
  const config = FORM_CONFIG[mode];
  const [values, setValues] = useState({
    name: '',
    email: '',
    password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  async function handleSubmit(event) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) {
      return;
    }

    const passwordBytes = new TextEncoder().encode(values.password).length;
    if (passwordBytes < 8 || passwordBytes > 72) {
      setErrorMessage('Password must be between 8 and 72 UTF-8 bytes.');
      setFieldErrors({
        password: 'Password must be between 8 and 72 UTF-8 bytes.',
      });
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');
    setFieldErrors({});

    const credentials = {
      email: values.email.trim().toLowerCase(),
      password: values.password,
    };
    if (mode === 'studentRegistration') {
      credentials.name = values.name.trim();
    }

    try {
      await onSubmit(credentials);
    } catch (error) {
      setErrorMessage(error.message || 'Unable to complete sign in.');
      setFieldErrors(fieldErrorsByName(error.errors || []));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      {errorMessage && (
        <div className="form-alert" role="alert">
          <strong>{errorMessage}</strong>
          {Object.keys(fieldErrors).length > 0 && (
            <ul>
              {Object.entries(fieldErrors).map(([field, message]) => (
                <li key={field}>{message}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {config.fields.map((fieldName) => {
        const field = FIELD_CONFIG[fieldName];
        const isPassword = fieldName === 'password';
        const inputType = isPassword && showPassword ? 'text' : field.type;
        const fieldError = fieldErrors[fieldName];

        return (
          <div className="form-field" key={fieldName}>
            <label htmlFor={`auth-${fieldName}`}>{field.label}</label>
            <div className={`input-wrap${isPassword ? ' password-wrap' : ''}`}>
              <input
                id={`auth-${fieldName}`}
                name={fieldName}
                type={inputType}
                value={values[fieldName]}
                onChange={(event) => {
                  setValues((current) => ({
                    ...current,
                    [fieldName]: event.target.value,
                  }));
                  setFieldErrors((current) => ({
                    ...current,
                    [fieldName]: undefined,
                  }));
                }}
                autoComplete={field.autoComplete}
                placeholder={field.placeholder}
                required
                minLength={isPassword ? undefined : field.minLength}
                maxLength={isPassword ? undefined : field.maxLength}
                aria-invalid={Boolean(fieldError)}
                aria-describedby={fieldError ? `auth-${fieldName}-error` : undefined}
              />
              {isPassword && (
                <button
                  className="password-toggle"
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword
                    ? <EyeOff size={17} aria-hidden="true" />
                    : <Eye size={17} aria-hidden="true" />}
                </button>
              )}
            </div>
            {fieldError && (
              <span className="field-error" id={`auth-${fieldName}-error`}>
                {fieldError}
              </span>
            )}
          </div>
        );
      })}

      <button className="auth-submit" type="submit" disabled={isSubmitting}>
        {isSubmitting
          ? <LoaderCircle className="submit-spinner" size={18} aria-hidden="true" />
          : null}
        {isSubmitting ? 'Please wait…' : config.submitLabel}
      </button>

      {footer}
    </form>
  );
}
