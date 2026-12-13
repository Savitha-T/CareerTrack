import { useEffect, useState } from 'react';
import { ArrowRight, BriefcaseBusiness, MapPin, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import Input from '../../components/ui/Input.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import useRequest from '../../hooks/useRequest.js';
import { listInternships, listJobs } from '../../services/student.service.js';
import { currencyValue, formatDate } from '../../utils/display.js';

const EMPTY_RESULT = { opportunities: [], pagination: { page: 1, totalPages: 0, total: 0 } };

export default function OpportunityListPage({ kind }) {
  const isJob = kind === 'jobs';
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    q: '',
    company: '',
    location: '',
    workMode: '',
    employmentType: '',
    experienceLevel: '',
    internshipType: '',
    durationMin: '',
    durationMax: '',
  });
  const [submittedFilters, setSubmittedFilters] = useState({});
  const load = () => {
    const params = { ...submittedFilters, page, limit: 12 };
    for (const key of Object.keys(params)) {
      if (params[key] === '') delete params[key];
    }
    return (isJob ? listJobs : listInternships)(params);
  };
  const { data, isLoading, error, reload } = useRequest(
    load,
    [isJob, page, submittedFilters],
  );
  const result = data || EMPTY_RESULT;

  useEffect(() => {
    setPage(1);
  }, [submittedFilters]);

  function submitFilters(event) {
    event.preventDefault();
    setPage(1);
    setSubmittedFilters({
      q: filters.q.trim(),
      company: filters.company.trim(),
      location: filters.location.trim(),
      workMode: filters.workMode,
      ...(isJob
        ? {
            employmentType: filters.employmentType,
            experienceLevel: filters.experienceLevel,
          }
        : {
            internshipType: filters.internshipType,
            durationMin: filters.durationMin,
            durationMax: filters.durationMax,
          }),
    });
  }

  return (
    <section>
      <PageHeader
        eyebrow={isJob ? 'CAREER OPPORTUNITIES' : 'EARLY CAREER EXPERIENCE'}
        title={isJob ? 'Find your next role' : 'Explore internships'}
        description={isJob
          ? 'Explore published roles that match your interests and experience.'
          : 'Discover internships to build experience and grow your skills.'}
      />
      <form className="filter-panel panel-card" onSubmit={submitFilters}>
        <Input
          label="Search"
          value={filters.q}
          placeholder="Title, company, skill…"
          onChange={(event) => setFilters((current) => ({ ...current, q: event.target.value }))}
        />
        <Input label="Company" value={filters.company} placeholder="Company name" onChange={(event) => setFilters((current) => ({ ...current, company: event.target.value }))} />
        <Input label="Location" value={filters.location} placeholder="City or region" onChange={(event) => setFilters((current) => ({ ...current, location: event.target.value }))} />
        <label className="ui-field">
          <span className="ui-label">Work mode</span>
          <select className="ui-input" value={filters.workMode} onChange={(event) => setFilters((current) => ({ ...current, workMode: event.target.value }))}>
            <option value="">All modes</option><option value="onsite">On-site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option>
          </select>
        </label>
        {isJob ? (
          <>
            <label className="ui-field">
              <span className="ui-label">Employment type</span>
              <select className="ui-input" value={filters.employmentType} onChange={(event) => setFilters((current) => ({ ...current, employmentType: event.target.value }))}>
                <option value="">All types</option><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contract</option><option value="temporary">Temporary</option>
              </select>
            </label>
            <label className="ui-field">
              <span className="ui-label">Experience level</span>
              <select className="ui-input" value={filters.experienceLevel} onChange={(event) => setFilters((current) => ({ ...current, experienceLevel: event.target.value }))}>
                <option value="">All levels</option><option value="entry">Entry</option><option value="associate">Associate</option><option value="mid">Mid</option><option value="senior">Senior</option>
              </select>
            </label>
          </>
        ) : (
          <>
            <label className="ui-field">
              <span className="ui-label">Internship type</span>
              <select className="ui-input" value={filters.internshipType} onChange={(event) => setFilters((current) => ({ ...current, internshipType: event.target.value }))}>
                <option value="">All types</option><option value="full-time">Full-time</option><option value="part-time">Part-time</option>
              </select>
            </label>
            <Input label="Minimum duration (weeks)" type="number" min="1" max="104" value={filters.durationMin} onChange={(event) => setFilters((current) => ({ ...current, durationMin: event.target.value }))} />
            <Input label="Maximum duration (weeks)" type="number" min="1" max="104" value={filters.durationMax} onChange={(event) => setFilters((current) => ({ ...current, durationMax: event.target.value }))} />
          </>
        )}
        <button className="ui-button ui-button-primary ui-button-medium filter-submit" type="submit">
          <Search size={16} aria-hidden="true" /> Search
        </button>
      </form>

      {isLoading ? (
        <LoadingState message="Finding opportunities…" />
      ) : error ? (
        <ErrorState title="Opportunities unavailable" message={error.message} onRetry={reload} />
      ) : result.opportunities.length === 0 ? (
        <EmptyState
          icon={BriefcaseBusiness}
          title="No opportunities match your search"
          message="Try adjusting your filters, or check back later for new openings."
        />
      ) : (
        <>
          <div className="opportunity-grid">
            {result.opportunities.map((opportunity) => (
              <article className="opportunity-card panel-card" key={opportunity._id}>
                <div className="opportunity-card-brand">
                  <span className="company-monogram">{opportunity.company?.[0]?.toUpperCase() || 'C'}</span>
                  <span className="opportunity-kind">{isJob ? 'JOB OPPORTUNITY' : 'INTERNSHIP'}</span>
                </div>
                <h2>{opportunity.title}</h2>
                <p className="opportunity-company">{opportunity.company}</p>
                <div className="opportunity-meta">
                  <span><MapPin size={14} />{opportunity.location || 'Location flexible'}</span>
                  <span>{opportunity.workMode || 'On-site'}</span>
                  <span>{isJob ? opportunity.employmentType : `${opportunity.durationWeeks} weeks`}</span>
                </div>
                <p className="opportunity-description">{opportunity.description}</p>
                <div className="opportunity-card-bottom">
                  <span className="opportunity-deadline">Deadline · {formatDate(opportunity.applicationDeadline)}</span>
                  <strong className="opportunity-compensation">{currencyValue(opportunity.compensation)}</strong>
                </div>
                <Link className="opportunity-card-link" to={`/student/${kind}/${opportunity._id}`}>
                  View details <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </article>
            ))}
          </div>
          <Pagination
            page={result.pagination?.page || page}
            totalPages={result.pagination?.totalPages || 0}
            onPageChange={setPage}
            disabled={isLoading}
          />
        </>
      )}
    </section>
  );
}
