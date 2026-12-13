import { useEffect, useMemo, useState } from 'react';
import { Award, BookOpen, GraduationCap, Plus, Trash2 } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import ConfirmationDialog from '../../components/ui/ConfirmationDialog.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import Input from '../../components/ui/Input.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import useRequest from '../../hooks/useRequest.js';
import {
  addCertification,
  addEducation,
  addSkill,
  createStudentProfile,
  deleteCertification,
  deleteEducation,
  deleteSkill,
  getStudentProfile,
  updateCertification,
  updateEducation,
  updateSkill,
  updateStudentProfile,
} from '../../services/student.service.js';
import { formatDate } from '../../utils/display.js';

const EMPTY_PROFILE = {
  headline: '',
  bio: '',
  phone: '',
  location: '',
  linkedinUrl: '',
  githubUrl: '',
  portfolioUrl: '',
};

const RECORD_FORMS = {
  education: {
    title: 'Education',
    fields: [
      ['institution', 'Institution', 'text'],
      ['degree', 'Degree', 'text'],
      ['fieldOfStudy', 'Field of study', 'text'],
      ['startDate', 'Start date', 'date'],
      ['endDate', 'End date', 'date'],
      ['grade', 'Grade', 'text'],
    ],
  },
  skill: {
    title: 'Skill',
    fields: [
      ['name', 'Skill name', 'text'],
      ['yearsExperience', 'Years of experience', 'number'],
    ],
  },
  certification: {
    title: 'Certification',
    fields: [
      ['name', 'Certification name', 'text'],
      ['issuer', 'Issuer', 'text'],
      ['issueDate', 'Issue date', 'date'],
      ['expiryDate', 'Expiry date', 'date'],
      ['credentialId', 'Credential ID', 'text'],
      ['credentialUrl', 'Credential URL', 'url'],
    ],
  },
};

function emptyRecord(type) {
  if (type === 'education') {
    return { institution: '', degree: '', fieldOfStudy: '', startDate: '', endDate: '', grade: '', isCurrent: false };
  }
  if (type === 'skill') {
    return { name: '', category: 'technical', proficiency: 'beginner', yearsExperience: '0' };
  }
  return { name: '', issuer: '', issueDate: '', expiryDate: '', credentialId: '', credentialUrl: '' };
}

function normalizeProfile(profile) {
  return Object.fromEntries(
    Object.keys(EMPTY_PROFILE).map((field) => [field, profile?.[field] || '']),
  );
}

function toDateInput(value) {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

function profileErrors(error) {
  return Array.isArray(error?.errors)
    ? error.errors.map((item) => `${item.field}: ${item.message}`).join(' ')
    : '';
}

export default function StudentProfilePage() {
  const { data, setData, isLoading, error, setError, reload } = useRequest(
    getStudentProfile,
    [],
  );
  const [profileValues, setProfileValues] = useState(EMPTY_PROFILE);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [recordType, setRecordType] = useState('');
  const [editingRecord, setEditingRecord] = useState(null);
  const [recordValues, setRecordValues] = useState({});
  const [isSavingRecord, setIsSavingRecord] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const hasProfile = Boolean(data?.profile);
  const completion = data?.completion;
  const profileNotFound = error?.status === 404;
  const otherError = error && !profileNotFound ? error : null;

  useEffect(() => {
    if (data?.profile) {
      setProfileValues(normalizeProfile(data.profile));
    }
  }, [data?.profile?._id, data?.profile?.updatedAt]);

  const recordList = useMemo(() => {
    if (recordType === 'education') return data?.profile?.education || [];
    if (recordType === 'skill') return data?.skills || [];
    if (recordType === 'certification') return data?.certifications || [];
    return [];
  }, [data, recordType]);

  function beginAdd(type) {
    setRecordType(type);
    setEditingRecord(null);
    setRecordValues(emptyRecord(type));
    setFormError('');
  }

  function beginEdit(type, record) {
    setRecordType(type);
    setEditingRecord(record);
    const form = emptyRecord(type);
    for (const key of Object.keys(form)) {
      const value = record[key];
      form[key] = type === 'education' && ['startDate', 'endDate'].includes(key)
        ? toDateInput(value)
        : type === 'certification' && ['issueDate', 'expiryDate'].includes(key)
          ? toDateInput(value)
          : value === undefined || value === null
            ? form[key]
            : String(value);
    }
    setRecordValues(form);
    setFormError('');
  }

  async function handleProfileSave(event) {
    event.preventDefault();
    setIsSavingProfile(true);
    setFormError('');
    try {
      const result = hasProfile
        ? await updateStudentProfile(profileValues)
        : await createStudentProfile(profileValues);
      setData(result);
      setError(null);
      setFormError('');
    } catch (saveError) {
      setFormError([saveError.message, profileErrors(saveError)].filter(Boolean).join(' '));
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handleRecordSave(event) {
    event.preventDefault();
    setIsSavingRecord(true);
    setFormError('');
    try {
      const id = editingRecord?._id;
      let result;
      if (recordType === 'education') {
        const values = { ...recordValues };
        if (!values.startDate) delete values.startDate;
        if (!values.endDate) delete values.endDate;
        if (values.isCurrent === 'true') values.isCurrent = true;
        if (values.isCurrent === 'false') values.isCurrent = false;
        if (values.isCurrent === '') delete values.isCurrent;
        result = id
          ? await updateEducation(id, values)
          : await addEducation(values);
      } else if (recordType === 'skill') {
        const values = {
          ...recordValues,
          yearsExperience: Number(recordValues.yearsExperience || 0),
        };
        result = id ? await updateSkill(id, values) : await addSkill(values);
      } else {
        const values = { ...recordValues };
        if (!values.expiryDate) delete values.expiryDate;
        if (!values.credentialId) delete values.credentialId;
        if (!values.credentialUrl) delete values.credentialUrl;
        result = id
          ? await updateCertification(id, values)
          : await addCertification(values);
      }
      setData(result);
      setRecordType('');
      setEditingRecord(null);
    } catch (saveError) {
      setFormError([saveError.message, profileErrors(saveError)].filter(Boolean).join(' '));
    } finally {
      setIsSavingRecord(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setFormError('');
    try {
      const deleteRecord = deleteTarget.type === 'education'
        ? deleteEducation
        : deleteTarget.type === 'skill'
          ? deleteSkill
          : deleteCertification;
      setData(await deleteRecord(deleteTarget.record._id));
      setDeleteTarget(null);
    } catch (deleteError) {
      setFormError(deleteError.message);
    } finally {
      setIsDeleting(false);
    }
  }

  if (isLoading) {
    return <LoadingState message="Loading your profile…" />;
  }
  if (otherError) {
    return <ErrorState title="Profile unavailable" message={otherError.message} onRetry={reload} />;
  }

  return (
    <section className="profile-page">
      <PageHeader
        eyebrow="YOUR CAREER PROFILE"
        title="My profile"
        description="Keep your education, skills, and credentials current. Profile completion is calculated from the information you provide."
      />

      <div className="profile-progress-card panel-card">
        <div>
          <span className="panel-eyebrow">PROFILE COMPLETION</span>
          <strong className="profile-progress-value">{completion?.percentage ?? 0}%</strong>
          <span className="profile-progress-caption">Transparent checklist score — not an employment prediction.</span>
        </div>
        <div className="profile-progress-track" role="progressbar" aria-valuenow={completion?.percentage ?? 0} aria-valuemin="0" aria-valuemax="100">
          <span style={{ width: `${completion?.percentage ?? 0}%` }} />
        </div>
        <div className="completion-breakdown">
          {(completion?.breakdown || []).map((item) => (
            <span className={item.complete ? 'checklist-complete' : ''} key={item.key}>
              <span aria-hidden="true">{item.complete ? '✓' : '○'}</span>
              {item.label} · {item.weight}%
            </span>
          ))}
        </div>
      </div>

      {formError && <div className="inline-form-error" role="alert">{formError}</div>}

      <section className="panel-card profile-section">
        <div className="panel-heading">
          <div>
            <span className="panel-eyebrow">PERSONAL DETAILS</span>
            <h2>About you</h2>
          </div>
        </div>
        {profileNotFound && (
          <div className="profile-create-notice" role="status">
            Your profile hasn’t been created yet. Add your details to get started.
          </div>
        )}
        <form className="profile-form-grid" onSubmit={handleProfileSave}>
          <Input label="Profile headline" value={profileValues.headline} maxLength={160} placeholder="e.g. Computer science student" onChange={(event) => setProfileValues((current) => ({ ...current, headline: event.target.value }))} />
          <Input label="Phone" value={profileValues.phone} maxLength={32} onChange={(event) => setProfileValues((current) => ({ ...current, phone: event.target.value }))} />
          <Input label="Location" value={profileValues.location} maxLength={160} onChange={(event) => setProfileValues((current) => ({ ...current, location: event.target.value }))} />
          <Input label="LinkedIn URL" type="url" value={profileValues.linkedinUrl} onChange={(event) => setProfileValues((current) => ({ ...current, linkedinUrl: event.target.value }))} />
          <Input label="GitHub URL" type="url" value={profileValues.githubUrl} onChange={(event) => setProfileValues((current) => ({ ...current, githubUrl: event.target.value }))} />
          <Input label="Portfolio URL" type="url" value={profileValues.portfolioUrl} onChange={(event) => setProfileValues((current) => ({ ...current, portfolioUrl: event.target.value }))} />
          <label className="profile-full-field ui-field">
            <span className="ui-label">Profile summary</span>
            <textarea className="ui-input ui-textarea" value={profileValues.bio} maxLength={2000} rows={4} onChange={(event) => setProfileValues((current) => ({ ...current, bio: event.target.value }))} />
          </label>
          <div className="profile-full-field profile-actions">
            <Button type="submit" disabled={isSavingProfile}>
              {isSavingProfile ? 'Saving…' : hasProfile ? 'Save profile' : 'Create profile'}
            </Button>
          </div>
        </form>
      </section>

      <RecordSection
        icon={BookOpen}
        title="Education"
        eyebrow="ACADEMIC BACKGROUND"
        records={data?.profile?.education || []}
        emptyMessage="Add education to help placement teams understand your academic background."
        onAdd={() => beginAdd('education')}
        disabled={!hasProfile}
        onEdit={(record) => beginEdit('education', record)}
        onDelete={(record) => setDeleteTarget({ type: 'education', record })}
        renderRecord={(record) => (
          <>
            <strong>{record.degree}</strong>
            <span>{record.institution}{record.fieldOfStudy ? ` · ${record.fieldOfStudy}` : ''}</span>
            <small>{formatDate(record.startDate, { year: 'numeric' })} – {record.isCurrent ? 'Present' : formatDate(record.endDate, { year: 'numeric' })}</small>
          </>
        )}
      />

      <RecordSection
        icon={GraduationCap}
        title="Skills"
        eyebrow="YOUR STRENGTHS"
        records={data?.skills || []}
        emptyMessage="Add technical and soft skills to build a more complete profile."
        onAdd={() => beginAdd('skill')}
        disabled={!hasProfile}
        onEdit={(record) => beginEdit('skill', record)}
        onDelete={(record) => setDeleteTarget({ type: 'skill', record })}
        renderRecord={(record) => (
          <>
            <strong>{record.name}</strong>
            <span>{record.category} · {record.proficiency}</span>
            <small>{record.yearsExperience} years experience</small>
          </>
        )}
      />

      <RecordSection
        icon={Award}
        title="Certifications"
        eyebrow="CREDENTIALS"
        records={data?.certifications || []}
        emptyMessage="Add certifications and credentials that support your profile."
        onAdd={() => beginAdd('certification')}
        disabled={!hasProfile}
        onEdit={(record) => beginEdit('certification', record)}
        onDelete={(record) => setDeleteTarget({ type: 'certification', record })}
        renderRecord={(record) => (
          <>
            <strong>{record.name}</strong>
            <span>{record.issuer}</span>
            <small>Issued {formatDate(record.issueDate)}</small>
          </>
        )}
      />

      {recordType && (
        <RecordEditor
          type={recordType}
          values={recordValues}
          isEditing={Boolean(editingRecord)}
          isSaving={isSavingRecord}
          error={formError}
          onChange={setRecordValues}
          onSubmit={handleRecordSave}
          onCancel={() => {
            setRecordType('');
            setEditingRecord(null);
            setFormError('');
          }}
        />
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.type || 'record'}?`}
        message="This record will be permanently removed from your profile."
        confirmLabel={isDeleting ? 'Deleting…' : 'Delete record'}
        isConfirming={isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}

function RecordSection({
  icon: Icon,
  title,
  eyebrow,
  records,
  emptyMessage,
  onAdd,
  onEdit,
  onDelete,
  renderRecord,
  disabled = false,
}) {
  return (
    <section className="panel-card profile-section">
      <div className="panel-heading">
        <div>
          <span className="panel-eyebrow">{eyebrow}</span>
          <h2>{title}</h2>
        </div>
        <Button variant="outline" size="small" disabled={disabled} onClick={onAdd}>
          <Plus size={15} aria-hidden="true" /> Add
        </Button>
      </div>
      {records.length ? (
        <div className="profile-record-list">
          {records.map((record) => (
            <article className="profile-record" key={record._id}>
              <span className="record-type-icon"><Icon size={17} aria-hidden="true" /></span>
              <div className="profile-record-copy">{renderRecord(record)}</div>
              <div className="record-actions">
                <Button variant="ghost" size="small" disabled={disabled} onClick={() => onEdit(record)}>Edit</Button>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={disabled}
                  aria-label={`Delete ${title.toLowerCase()} record`}
                  onClick={() => onDelete(record)}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </Button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="profile-empty-message">{emptyMessage}</p>
      )}
    </section>
  );
}

function RecordEditor({
  type,
  values,
  isEditing,
  isSaving,
  error,
  onChange,
  onSubmit,
  onCancel,
}) {
  const config = RECORD_FORMS[type];
  return (
    <section className="panel-card record-editor" aria-labelledby="record-editor-title">
      <div className="panel-heading">
        <div>
          <span className="panel-eyebrow">{isEditing ? 'UPDATE RECORD' : 'NEW PROFILE RECORD'}</span>
          <h2 id="record-editor-title">{isEditing ? 'Edit' : 'Add'} {config.title.toLowerCase()}</h2>
        </div>
      </div>
      {error && <div className="inline-form-error" role="alert">{error}</div>}
      <form className="profile-form-grid" onSubmit={onSubmit}>
        {config.fields.map(([field, label, inputType]) => (
          <Input
            key={field}
            label={label}
            type={inputType}
            value={values[field] ?? ''}
            required={type === 'education'
              ? ['institution', 'degree'].includes(field)
              : type === 'skill'
                ? field === 'name'
                : ['name', 'issuer', 'issueDate'].includes(field)}
            min={inputType === 'number' ? 0 : undefined}
            onChange={(event) => onChange((current) => ({
              ...current,
              [field]: event.target.value,
            }))}
          />
        ))}
        {type === 'education' && (
          <label className="current-education-toggle">
            <input
              type="checkbox"
              checked={values.isCurrent === true || values.isCurrent === 'true'}
              onChange={(event) => onChange((current) => ({
                ...current,
                isCurrent: event.target.checked,
              }))}
            />
            <span>This is my current education</span>
          </label>
        )}
        {type === 'skill' && (
          <>
            <label className="ui-field">
              <span className="ui-label">Category</span>
              <select className="ui-input" value={values.category} onChange={(event) => onChange((current) => ({ ...current, category: event.target.value }))}>
                <option value="technical">Technical</option>
                <option value="soft">Soft</option>
              </select>
            </label>
            <label className="ui-field">
              <span className="ui-label">Proficiency</span>
              <select className="ui-input" value={values.proficiency} onChange={(event) => onChange((current) => ({ ...current, proficiency: event.target.value }))}>
                {['beginner', 'intermediate', 'advanced', 'expert'].map((level) => <option key={level} value={level}>{level}</option>)}
              </select>
            </label>
          </>
        )}
        {type === 'education' && (
          <label className="ui-field">
            <span className="ui-label">Currently studying here?</span>
            <select className="ui-input" value={String(values.isCurrent || false)} onChange={(event) => onChange((current) => ({ ...current, isCurrent: event.target.value }))}>
              <option value="false">No</option>
              <option value="true">Yes</option>
            </select>
          </label>
        )}
        <div className="profile-full-field profile-actions">
          <Button type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : isEditing ? 'Save changes' : 'Add record'}</Button>
          <Button variant="outline" onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </section>
  );
}
