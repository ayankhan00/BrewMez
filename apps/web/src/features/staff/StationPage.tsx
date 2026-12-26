import type { Station, StationTicket, TicketStatusRequest } from '@brewmez/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Alert, Button, EmptyState, ErrorState, Loading, UnstableBanner } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useStaffEvents } from '../../lib/events';
import { useOnline } from '../../lib/online';
import { useMe } from '../../lib/session';
import { playChime, soundUnlocked } from '../../lib/sound';
import { AvailabilityDrawer } from './AvailabilityPanel';

const COLUMNS = [
  { status: 'new', title: 'New' },
  { status: 'preparing', title: 'Preparing' },
  { status: 'ready', title: 'Ready' },
] as const;

const STATION_LABEL: Record<Station, string> = { bar: 'Bar', kitchen: 'Kitchen' };

function ageMinutes(createdAt: string, now: number): number {
  return Math.max(0, Math.floor((now - new Date(createdAt).getTime()) / 60_000));
}

function ageTone(minutes: number): string {
  if (minutes >= 10) return 'border-red-400 bg-red-50';
  if (minutes >= 5) return 'border-amber-400 bg-amber-50';
  return 'border-slate-200 bg-white';
}

/** S3 (10.2): New, Preparing and Ready for one station, one-tap Start and Ready. */
export function StationPage() {
  const me = useMe();
  const online = useOnline();
  const location = useLocation();
  const queryClient = useQueryClient();
  const events = useStaffEvents();
  const [now, setNow] = useState(Date.now());
  const [actionError, setActionError] = useState<unknown>(null);
  const [soldOutOpen, setSoldOutOpen] = useState(false);
  const seen = useRef<Set<string> | null>(null);

  const routeStation: Station = location.pathname.endsWith('/kitchen') ? 'kitchen' : 'bar';
  const role = me.data?.user.role;
  const station: Station = role === 'bar' || role === 'kitchen' ? role : routeStation;
  const canMove = role === 'bar' || role === 'kitchen' || role === 'manager' || role === 'owner';

  const tickets = useQuery({
    queryKey: ['station-tickets', station],
    queryFn: () => api.get<StationTicket[]>(`/api/s/tickets?station=${station}`),
    refetchInterval: events.unstable ? 10_000 : false,
  });

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  // Switching between bar and kitchen starts a new list, not a batch of new tickets.
  useEffect(() => {
    seen.current = null;
  }, [station]);

  const newIds = tickets.data
    ?.filter((ticket) => ticket.status === 'new')
    .map((ticket) => ticket.id)
    .join(',');
  useEffect(() => {
    if (!tickets.data) return;
    const ids = new Set(tickets.data.map((ticket) => ticket.id));
    if (!seen.current) {
      seen.current = ids;
      return;
    }
    const fresh = [...ids].filter((id) => !seen.current!.has(id));
    seen.current = ids;
    if (fresh.length > 0 && soundUnlocked()) playChime();
  }, [newIds, tickets.data]);

  const move = useMutation({
    mutationFn: (input: { id: string; to: TicketStatusRequest['to'] }) =>
      api.post<StationTicket>(`/api/s/tickets/${input.id}/status`, { to: input.to }),
    onSuccess: async () => {
      setActionError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['station-tickets'] }),
        queryClient.invalidateQueries({ queryKey: ['floor'] }),
      ]);
    },
    onError: (error) => setActionError(error),
  });

  if (me.isPending) return <Loading />;
  if (me.isError) return <ErrorState error={me.error} onRetry={() => void me.refetch()} />;
  if (tickets.isPending) return <Loading label="Loading tickets" />;
  if (tickets.isError) {
    return <ErrorState error={tickets.error} onRetry={() => void tickets.refetch()} />;
  }

  const list = tickets.data;

  return (
    <div className="space-y-4">
      {!online && <Alert tone="warning">You are offline. Actions are disabled.</Alert>}
      {events.unstable && <UnstableBanner />}
      {Boolean(actionError) && <Alert tone="error">{errorMessage(actionError)}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold text-slate-900">{STATION_LABEL[station]} station</h1>
        <Button className="min-h-14" onClick={() => setSoldOutOpen(true)}>
          Sold out
        </Button>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        {COLUMNS.map((column) => {
          const columnTickets = list.filter((ticket) => ticket.status === column.status);
          return (
            <section key={column.status} className="rounded-lg bg-slate-200/60 p-2">
              <h2 className="px-1 py-1 text-sm font-semibold text-slate-700">
                {column.title} ({columnTickets.length})
              </h2>
              {columnTickets.length === 0 ? (
                <EmptyState>Nothing here.</EmptyState>
              ) : (
                <ul className="space-y-2">
                  {columnTickets.map((ticket) => {
                    const minutes = ageMinutes(ticket.createdAt, now);
                    return (
                      <li key={ticket.id} className={`rounded-lg border p-3 ${ageTone(minutes)}`}>
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold text-slate-900">
                            Table {ticket.tableLabel} · {ticket.shortCode}
                          </p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                              minutes >= 10
                                ? 'bg-red-600 text-white'
                                : minutes >= 5
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {minutes} min
                          </span>
                        </div>
                        <ul className="mt-2 space-y-1 text-sm text-slate-800">
                          {ticket.items.map((line) => (
                            <li key={line.id}>
                              <span className="font-medium">
                                {line.quantity}× {line.itemName}
                              </span>{' '}
                              <span className="text-slate-600">({line.sizeName})</span>
                              {line.options.length > 0 && (
                                <span className="font-semibold">
                                  {' '}
                                  · {line.options.join(', ')}
                                </span>
                              )}
                              {line.note && (
                                <span className="mt-0.5 block rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900">
                                  {line.note}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                        {canMove && column.status === 'new' && (
                          <Button
                            className="mt-2 min-h-14 w-full"
                            disabled={!online || move.isPending}
                            onClick={() => move.mutate({ id: ticket.id, to: 'preparing' })}
                          >
                            Start
                          </Button>
                        )}
                        {canMove && column.status === 'preparing' && (
                          <Button
                            className="mt-2 min-h-14 w-full bg-green-600 hover:bg-green-700"
                            disabled={!online || move.isPending}
                            onClick={() => move.mutate({ id: ticket.id, to: 'ready' })}
                          >
                            Ready
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      <AvailabilityDrawer open={soldOutOpen} onClose={() => setSoldOutOpen(false)} />
    </div>
  );
}
