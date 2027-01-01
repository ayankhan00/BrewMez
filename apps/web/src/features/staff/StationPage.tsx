import { ProductImage } from '../../components/ProductImage';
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
  if (minutes >= 10) return 'border-red-500 bg-red-50';
  if (minutes >= 5) return 'border-amber-400 bg-amber-50';
  return 'border-stone-300 bg-white';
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
        <h1 className="page-title">{STATION_LABEL[station]} station</h1>
        <Button variant="secondary" className="min-h-14" onClick={() => setSoldOutOpen(true)}>
          Sold out
        </Button>
      </div>

      <div className="station-lanes grid items-start gap-4 md:grid-cols-3">
        {COLUMNS.map((column) => {
          const columnTickets = list.filter((ticket) => ticket.status === column.status);
          return (
            <section key={column.status} className="min-w-0 rounded-2xl p-4 md:max-lg:p-2">
              <h2 className="px-2 pb-4 section-title md:max-lg:py-2">
                {column.title} ({columnTickets.length})
              </h2>
              {columnTickets.length === 0 ? (
                <EmptyState>Nothing here.</EmptyState>
              ) : (
                <ul className="space-y-4">
                  {columnTickets.map((ticket) => {
                    const minutes = ageMinutes(ticket.createdAt, now);
                    return (
                      <li key={ticket.id} className={`rounded-xl border-l-4 border-y border-r p-4 ambient md:max-lg:p-2 ${ageTone(minutes)}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-lg font-bold text-stone-900 md:max-lg:text-base">
                            Table {ticket.tableLabel} · {ticket.shortCode}
                          </p>
                          <span
                            className={`shrink-0 rounded-full px-2 py-2 text-sm font-semibold tabular-nums ${
                              minutes >= 10
                                ? 'bg-red-700 text-white'
                                : minutes >= 5
                                  ? 'bg-amber-200 text-amber-950'
                                  : 'bg-stone-200 text-stone-700'
                            }`}
                          >
                            {minutes} min
                          </span>
                        </div>
                        <ul className="mt-4 space-y-2 text-base text-stone-800">
                          {ticket.items.map((line) => (
                            <li key={line.id} className="flex items-start gap-2">
                              <ProductImage name={line.itemName} />
                              <div className="min-w-0 break-words">
                                <span className="font-semibold">
                                  {line.quantity}× {line.itemName}
                                </span>{' '}
                                <span className="text-stone-600">({line.sizeName})</span>
                                {line.options.length > 0 && (
                                  <span className="font-semibold">
                                    {' '}
                                    · {line.options.join(', ')}
                                  </span>
                                )}
                                {line.note && (
                                  <span className="mt-2 block rounded-lg bg-amber-100 px-2 py-2 text-sm font-semibold text-amber-950">
                                    {line.note}
                                  </span>
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>
                        {canMove && column.status === 'new' && (
                          <Button
                            className="mt-4 min-h-14 w-full text-base!"
                            disabled={!online || move.isPending}
                            onClick={() => move.mutate({ id: ticket.id, to: 'preparing' })}
                          >
                            Start
                          </Button>
                        )}
                        {canMove && column.status === 'preparing' && (
                          <Button
                            variant="success" className="mt-4 min-h-14 w-full"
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
