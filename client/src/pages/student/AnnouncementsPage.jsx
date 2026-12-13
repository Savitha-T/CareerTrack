import { useState } from 'react';
import { BellRing, Megaphone } from 'lucide-react';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import useRequest from '../../hooks/useRequest.js';
import { listAnnouncements } from '../../services/student.service.js';
import { formatDate, titleCase } from '../../utils/display.js';

const CATEGORIES = ['', 'general', 'placement', 'event', 'deadline'];

export default function AnnouncementsPage() {
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState('');
  const load = () => listAnnouncements({ page, limit: 20, ...(category ? { category } : {}) });
  const { data, isLoading, error, reload } = useRequest(load, [page, category]);

  return (
    <section>
      <PageHeader
        eyebrow="CAMPUS UPDATES"
        title="Announcements"
        description="Published updates and important information from your placement team."
        actions={<label className="compact-filter"><span className="sr-only">Filter announcements by category</span><select className="ui-input" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}><option value="">All categories</option>{CATEGORIES.filter(Boolean).map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}</select></label>}
      />
      {isLoading ? <LoadingState message="Loading announcements…" />
        : error ? <ErrorState title="Announcements unavailable" message={error.message} onRetry={reload} />
          : !data?.announcements?.length ? <EmptyState icon={Megaphone} title="No announcements yet" message="Active announcements intended for students will appear here." />
            : (
              <>
                <div className="announcement-list">
                  {data.announcements.map((announcement) => (
                    <article className="announcement-card panel-card" key={announcement._id}>
                      <span className="announcement-icon"><BellRing size={18} aria-hidden="true" /></span>
                      <div className="announcement-content">
                        <div className="announcement-meta"><span className={`category-tag category-${announcement.category}`}>{titleCase(announcement.category)}</span><time>{formatDate(announcement.publishedAt)}</time></div>
                        <h2>{announcement.title}</h2>
                        <p>{announcement.content}</p>
                        {announcement.expiresAt && <small className="announcement-expiry">Expires {formatDate(announcement.expiresAt)}</small>}
                      </div>
                    </article>
                  ))}
                </div>
                <Pagination page={data.pagination.page} totalPages={data.pagination.totalPages} onPageChange={setPage} disabled={isLoading} />
              </>
            )}
    </section>
  );
}
