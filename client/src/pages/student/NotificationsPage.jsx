import { useState } from 'react';
import { Bell, CheckCheck, CircleCheck } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import PageHeader from '../../components/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import useRequest from '../../hooks/useRequest.js';
import {
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/student.service.js';
import { formatDateTime, titleCase } from '../../utils/display.js';

export default function NotificationsPage() {
  const [page, setPage] = useState(1);
  const [isUpdating, setIsUpdating] = useState(false);
  const [actionError, setActionError] = useState('');
  const load = async () => {
    const [notifications, unread] = await Promise.all([
      listNotifications({ page, limit: 20 }),
      getUnreadNotificationCount(),
    ]);
    return { ...notifications, unreadCount: unread.unreadCount };
  };
  const { data, setData, isLoading, error, reload } = useRequest(load, [page]);

  async function handleMarkRead(id) {
    setIsUpdating(true);
    setActionError('');
    try {
      await markNotificationRead(id);
      await reload();
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setIsUpdating(false);
    }
  }

  async function handleMarkAllRead() {
    setIsUpdating(true);
    setActionError('');
    try {
      await markAllNotificationsRead();
      await reload();
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setIsUpdating(false);
    }
  }

  async function handleNotificationAction(notification) {
    if (notification.readAt) return;
    setIsUpdating(true);
    setActionError('');
    try {
      await markNotificationRead(notification._id);
      setData((current) => current && ({
        ...current,
        unreadCount: Math.max(0, current.unreadCount - 1),
        notifications: current.notifications.map((item) => item._id === notification._id
          ? { ...item, readAt: new Date().toISOString() }
          : item),
      }));
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <section>
      <PageHeader
        eyebrow="YOUR UPDATES"
        title="Notifications"
        description="Keep up with application changes, interview schedules, and opportunity announcements."
        actions={data?.unreadCount > 0 && (
          <Button variant="outline" size="small" disabled={isUpdating} onClick={handleMarkAllRead}>
            <CheckCheck size={15} /> Mark all read
          </Button>
        )}
      />
      <div className="notification-summary panel-card">
        <span className="notification-summary-icon"><Bell size={18} /></span>
        <span><strong>{data?.unreadCount ?? 0}</strong><small>unread notifications</small></span>
      </div>
      {actionError && <p className="form-alert" role="alert">{actionError}</p>}
      {isLoading ? <LoadingState message="Loading notifications…" />
        : error ? <ErrorState title="Notifications unavailable" message={error.message} onRetry={reload} />
          : !data?.notifications?.length ? <EmptyState icon={Bell} title="You’re all caught up" message="New updates will appear here when available." />
            : (
              <>
                <div className="notification-list">
                  {data.notifications.map((notification) => (
                    <article className={`notification-card panel-card${notification.readAt ? ' is-read' : ' is-unread'}`} key={notification._id}>
                      <span className="notification-dot" aria-hidden="true" />
                      <div className="notification-content">
                        <div className="notification-meta"><span>{titleCase(notification.type)}</span><time>{formatDateTime(notification.createdAt)}</time></div>
                        <h2>{notification.title}</h2>
                        <p>{notification.message}</p>
                      </div>
                      {!notification.readAt && (
                        <Button variant="ghost" size="small" disabled={isUpdating} onClick={() => handleNotificationAction(notification)}>
                          <CircleCheck size={15} /> Mark read
                        </Button>
                      )}
                      {notification.readAt && <span className="read-label">Read</span>}
                    </article>
                  ))}
                </div>
                <Pagination page={data.pagination.page} totalPages={data.pagination.totalPages} onPageChange={setPage} disabled={isLoading} />
              </>
            )}
    </section>
  );
}
