import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { NotificationItem } from '../types';
import { formatDate } from '../utils/constants';
import { Button, Card, EmptyState, ErrorState, LoadingState, PageHeader } from '../components/ui';

export function NotificationsPage() {
  const qc = useQueryClient();
  const toast = useToast();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiRequest<{ notifications: NotificationItem[] }>('/notifications'),
  });

  const notifications = data?.notifications || [];
  const unread = notifications.filter((n) => !n.read).length;

  const markRead = async (id: string) => {
    await apiRequest(`/notifications/${id}/read`, { method: 'POST' });
    await qc.invalidateQueries({ queryKey: ['notifications'] });
  };

  const markAllRead = async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    await qc.invalidateQueries({ queryKey: ['notifications'] });
    toast.success('All caught up!');
  };

  if (isLoading) return <LoadingState label="Loading notifications..." />;
  if (error) return <ErrorState message={error instanceof Error ? error.message : 'Unable to load notifications.'} onRetry={() => void refetch()} />;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <PageHeader
        eyebrow="Live Activity"
        title="Notifications"
        subtitle="Generated dynamically from reservations, simulated contributions, marketplace sales, and deliveries."
        actions={
          unread > 0 ? (
            <Button size="sm" variant="outline" icon={<CheckCheck className="h-4 w-4" />} onClick={() => void markAllRead()}>
              Mark all read ({unread})
            </Button>
          ) : undefined
        }
      />

      {notifications.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="No notifications yet"
          description="When guests reserve your wishes or travellers accept deliveries, updates will appear here."
        />
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <Card
              key={n.id}
              className={`p-4 flex items-start justify-between gap-4 ${n.read ? 'opacity-80' : 'border-mango-300 bg-mango-50/40'}`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {!n.read && <span className="h-2 w-2 rounded-full bg-gulabi-500 shrink-0" />}
                  <p className="font-display font-bold text-sm text-ink">{n.title}</p>
                </div>
                <p className="text-sm text-ink-soft">{n.message}</p>
                <div className="flex items-center gap-3 text-xs text-ink-muted pt-1">
                  <span>{formatDate(n.createdAt)}</span>
                  {n.link && (
                    <Link to={n.link} className="text-jamun-600 font-semibold hover:underline">
                      Open →
                    </Link>
                  )}
                </div>
              </div>
              {!n.read && (
                <Button size="sm" variant="ghost" onClick={() => void markRead(n.id)}>
                  Mark read
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
