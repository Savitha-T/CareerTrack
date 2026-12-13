import { useState } from 'react';
import { ArrowLeft, BriefcaseBusiness, CalendarDays, MapPin } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import Button from '../../components/ui/Button.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import Input from '../../components/ui/Input.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import useRequest from '../../hooks/useRequest.js';
import { applyToInternship, applyToJob, getInternship, getJob } from '../../services/student.service.js';
import { currencyValue, formatDate, titleCase } from '../../utils/display.js';

export default function OpportunityDetailPage({ kind }) {
  const { opportunityId } = useParams();
  const isJob = kind === 'jobs';
  const [coverLetter, setCoverLetter] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [applied, setApplied] = useState(false);
  const request = () => (isJob ? getJob : getInternship)(opportunityId);
  const { data, isLoading, error, reload } = useRequest(
    request,
    [isJob, opportunityId],
  );
  const opportunity = data?.opportunity;

  async function handleApply(event) {
    event.preventDefault();
    setIsSubmitting(true);
    setFormError('');
    try {
      const result = await (isJob ? applyToJob : applyToInternship)(
        opportunityId,
        coverLetter.trim() ? { coverLetter: coverLetter.trim() } : {},
      );
      setApplied(true);
      setFormError(`Application submitted${result?.application?._id ? ` · reference ${result.application._id.slice(-6)}` : ''}.`);
    } catch (submitError) {
      setFormError(submitError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isLoading) return <LoadingState message="Loading opportunity details…" />;
  if (error) return <ErrorState title="Opportunity unavailable" message={error.message} onRetry={reload} />;
  if (!opportunity) return null;

  return (
    <section className="opportunity-detail-page">
      <Link className="back-link" to={`/student/${kind}`}><ArrowLeft size={16} /> Back to {isJob ? 'jobs' : 'internships'}</Link>
      <div className="detail-hero panel-card">
        <span className="company-monogram large-monogram">{opportunity.company?.[0]?.toUpperCase() || 'C'}</span>
        <div className="detail-hero-copy">
          <span className="panel-eyebrow">{isJob ? 'JOB OPPORTUNITY' : 'INTERNSHIP OPPORTUNITY'}</span>
          <h1>{opportunity.title}</h1>
          <p>{opportunity.company}</p>
          <div className="opportunity-meta">
            <span><MapPin size={14} />{opportunity.location || 'Location flexible'}</span>
            <span>{titleCase(opportunity.workMode)}</span>
            <StatusBadge status="published" />
          </div>
        </div>
      </div>

      <div className="detail-layout">
        <article className="panel-card detail-content">
          <div className="detail-facts">
            <div><CalendarDays size={16} /><span><small>Application deadline</small><strong>{formatDate(opportunity.applicationDeadline)}</strong></span></div>
            <div><BriefcaseBusiness size={16} /><span><small>{isJob ? 'Employment type' : 'Duration'}</small><strong>{isJob ? titleCase(opportunity.employmentType) : `${opportunity.durationWeeks} weeks`}</strong></span></div>
            <div><span className="fact-dollar">$</span><span><small>Compensation</small><strong>{currencyValue(opportunity.compensation)}</strong></span></div>
          </div>
          <h2>About the opportunity</h2>
          <p className="detail-paragraph">{opportunity.description}</p>
          {opportunity.responsibilities?.length > 0 && (
            <><h3>Responsibilities</h3><ul className="detail-bullet-list">{opportunity.responsibilities.map((item) => <li key={item}>{item}</li>)}</ul></>
          )}
          {opportunity.requirements?.length > 0 && (
            <><h3>Requirements</h3><ul className="detail-bullet-list">{opportunity.requirements.map((item) => <li key={item}>{item}</li>)}</ul></>
          )}
          {opportunity.skillsRequired?.length > 0 && (
            <><h3>Skills</h3><div className="skill-chip-list">{opportunity.skillsRequired.map((skill) => <span className="skill-chip" key={skill}>{skill}</span>)}</div></>
          )}
          {opportunity.companyWebsite && (
            <p className="company-website">Company website: <a href={opportunity.companyWebsite} target="_blank" rel="noreferrer">{opportunity.companyWebsite}</a></p>
          )}
        </article>

        <aside className="panel-card apply-panel">
          <span className="panel-eyebrow">READY TO APPLY?</span>
          <h2>Take the next step</h2>
          <p>Applications are accepted until {formatDate(opportunity.applicationDeadline)}.</p>
          {applied ? (
            <div className="success-message" role="status">{formError}</div>
          ) : (
            <form className="apply-form" onSubmit={handleApply}>
              <label className="ui-field">
                <span className="ui-label">Cover letter <small>(optional)</small></span>
                <textarea className="ui-input ui-textarea" rows="7" maxLength="5000" value={coverLetter} onChange={(event) => setCoverLetter(event.target.value)} placeholder="Introduce yourself and share why you're interested…" />
              </label>
              {formError && <div className="inline-form-error" role="alert">{formError}</div>}
              <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Submitting…' : 'Submit application'}</Button>
            </form>
          )}
        </aside>
      </div>
    </section>
  );
}
