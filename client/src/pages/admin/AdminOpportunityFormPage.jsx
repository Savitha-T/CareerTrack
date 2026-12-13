import { useEffect, useState } from 'react';
import { ArrowLeft, Save } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Button from '../../components/ui/Button.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import Input from '../../components/ui/Input.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import useRequest from '../../hooks/useRequest.js';
import { createOpportunity, getAdminOpportunity, updateOpportunity } from '../../services/admin.service.js';
import { formatDate, futureDateTimeLocal } from '../../utils/display.js';

function blankValues(kind) {
  return {
    title: '', company: '', companyWebsite: '', location: '', workMode: 'onsite',
    description: '', requirements: '', responsibilities: '', skillsRequired: '',
    availablePositions: '1', applicationDeadline: '', compensationMinimum: '',
    compensationMaximum: '', compensationCurrency: 'USD',
    ...(kind === 'jobs' ? { employmentType: 'full-time', experienceLevel: 'entry' } : { durationWeeks: '', internshipType: 'full-time' }),
  };
}

function dateTimeLocal(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export default function AdminOpportunityFormPage({ kind }) {
  const isJob = kind === 'jobs';
  const { opportunityId } = useParams();
  const navigate = useNavigate();
  const { data, isLoading, error, reload } = useRequest(
    () => opportunityId ? getAdminOpportunity(kind, opportunityId) : Promise.resolve(null),
    [kind, opportunityId],
  );
  const [values, setValues] = useState(() => blankValues(kind));
  const [formError, setFormError] = useState('');
  const [formErrors, setFormErrors] = useState([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const opportunity = data?.opportunity;
    if (!opportunity) return;
    setValues({
      ...blankValues(kind),
      ...opportunity,
      applicationDeadline: dateTimeLocal(opportunity.applicationDeadline),
      requirements: (opportunity.requirements || []).join('\n'),
      responsibilities: (opportunity.responsibilities || []).join('\n'),
      skillsRequired: (opportunity.skillsRequired || []).join(', '),
      availablePositions: String(opportunity.availablePositions ?? 1),
      durationWeeks: String(opportunity.durationWeeks ?? ''),
      compensationMinimum: String(opportunity.compensation?.minimum ?? ''),
      compensationMaximum: String(opportunity.compensation?.maximum ?? ''),
      compensationCurrency: opportunity.compensation?.currency || 'USD',
    });
  }, [data?.opportunity?._id, data?.opportunity?.updatedAt, kind]);

  function updateField(event) {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
    setFormError('');
    setFormErrors([]);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');
    setFormErrors([]);
    setIsSaving(true);
    try {
      const payload = {
        title: values.title.trim(),
        company: values.company.trim(),
        companyWebsite: values.companyWebsite.trim(),
        location: values.location.trim(),
        workMode: values.workMode,
        description: values.description.trim(),
        requirements: values.requirements.split('\n').map((item) => item.trim()).filter(Boolean),
        responsibilities: values.responsibilities.split('\n').map((item) => item.trim()).filter(Boolean),
        skillsRequired: values.skillsRequired.split(',').map((item) => item.trim()).filter(Boolean),
        availablePositions: Number(values.availablePositions),
        compensation: {
          ...(values.compensationMinimum === '' ? {} : { minimum: Number(values.compensationMinimum) }),
          ...(values.compensationMaximum === '' ? {} : { maximum: Number(values.compensationMaximum) }),
          currency: values.compensationCurrency,
        },
        ...(values.applicationDeadline
          ? { applicationDeadline: new Date(values.applicationDeadline).toISOString() }
          : {}),
        ...(isJob
          ? { employmentType: values.employmentType, experienceLevel: values.experienceLevel }
          : {
              ...(values.durationWeeks === '' ? {} : { durationWeeks: Number(values.durationWeeks) }),
              internshipType: values.internshipType,
            }),
      };
      if (!payload.companyWebsite) delete payload.companyWebsite;

      if (opportunityId) await updateOpportunity(kind, opportunityId, payload);
      else await createOpportunity(kind, payload);
      navigate(`/admin/${kind}`, {
        replace: true,
        state: {
          successMessage: opportunityId
            ? `${isJob ? 'Job' : 'Internship'} changes saved.`
            : `${isJob ? 'Job' : 'Internship'} saved as a draft.`,
        },
      });
    } catch (requestError) {
      setFormError(requestError.message);
      setFormErrors(requestError.errors || []);
    } finally {
      setIsSaving(false);
    }
  }

  if (opportunityId && isLoading) return <LoadingState message="Loading opportunityâ€¦" />;
  if (opportunityId && error) return <ErrorState title="Opportunity unavailable" message={error.message} onRetry={reload} />;
  if (opportunityId && !data?.opportunity) return null;

  return (
    <section>
      <Link className="back-link" to={`/admin/${kind}`}><ArrowLeft size={16} /> Back to {isJob ? 'jobs' : 'internships'}</Link>
      <PageHeader eyebrow="OPPORTUNITY DETAILS" title={`${opportunityId ? 'Edit' : 'Create'} ${isJob ? 'job' : 'internship'}`} description="New listings are saved as drafts and must be published before students can view them." />
      {formError && <div className="form-alert" role="alert"><p>{formError}</p>{formErrors.length > 0 && <ul>{formErrors.map((item, index) => <li key={`${item.field}-${index}`}>{item.field}: {item.message}</li>)}</ul>}</div>}
      <form className="panel-card admin-form-card" onSubmit={handleSubmit}>
        <div className="form-grid">
          <Input name="title" label="Opportunity title" value={values.title} onChange={updateField} required maxLength={160} />
          <Input name="company" label="Company" value={values.company} onChange={updateField} required maxLength={160} />
          <Input name="companyWebsite" label="Company website" type="url" value={values.companyWebsite} onChange={updateField} />
          <Input name="location" label="Location" value={values.location} onChange={updateField} maxLength={160} />
          <label className="ui-field"><span className="ui-label">Work mode</span><select className="ui-input" name="workMode" value={values.workMode} onChange={updateField}><option value="onsite">On-site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option></select></label>
          {isJob ? <><label className="ui-field"><span className="ui-label">Employment type</span><select className="ui-input" name="employmentType" value={values.employmentType} onChange={updateField}><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contract</option><option value="temporary">Temporary</option></select></label><label className="ui-field"><span className="ui-label">Experience level</span><select className="ui-input" name="experienceLevel" value={values.experienceLevel} onChange={updateField}><option value="entry">Entry</option><option value="associate">Associate</option><option value="mid">Mid</option><option value="senior">Senior</option></select></label></> : <><Input name="durationWeeks" label="Duration (weeks)" type="number" min="1" max="104" value={values.durationWeeks} onChange={updateField} /><label className="ui-field"><span className="ui-label">Internship type</span><select className="ui-input" name="internshipType" value={values.internshipType} onChange={updateField}><option value="full-time">Full-time</option><option value="part-time">Part-time</option></select></label></>}
          <Input name="availablePositions" label="Available positions" type="number" min="1" max="10000" value={values.availablePositions} onChange={updateField} />
          <Input name="applicationDeadline" label="Application deadline" type="datetime-local" min={futureDateTimeLocal()} value={values.applicationDeadline} onChange={updateField} helperText={opportunityId ? `Current deadline: ${formatDate(data?.opportunity?.applicationDeadline)}` : 'Set before publishing; optional while saving a draft.'} />
          <Input name="compensationMinimum" label="Compensation minimum" type="number" min="0" value={values.compensationMinimum} onChange={updateField} />
          <Input name="compensationMaximum" label="Compensation maximum" type="number" min="0" value={values.compensationMaximum} onChange={updateField} />
          <Input name="compensationCurrency" label="Currency code" value={values.compensationCurrency} onChange={updateField} maxLength={3} />
        </div>
        <label className="ui-field"><span className="ui-label">Description</span><textarea className="ui-input ui-textarea" name="description" value={values.description} onChange={updateField} maxLength={10000} rows="5" /></label>
        <div className="form-grid"><label className="ui-field"><span className="ui-label">Requirements <small>(one per line)</small></span><textarea className="ui-input ui-textarea" name="requirements" value={values.requirements} onChange={updateField} rows="4" /></label><label className="ui-field"><span className="ui-label">Responsibilities <small>(one per line)</small></span><textarea className="ui-input ui-textarea" name="responsibilities" value={values.responsibilities} onChange={updateField} rows="4" /></label></div>
        <Input name="skillsRequired" label="Required skills (comma separated)" value={values.skillsRequired} onChange={updateField} />
        <div className="form-actions"><Button type="submit" disabled={isSaving}><Save size={16} /> {isSaving ? 'Savingâ€¦' : opportunityId ? 'Save changes' : 'Save as draft'}</Button></div>
      </form>
    </section>
  );
}
