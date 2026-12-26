import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { ChangePasswordScreen } from '../../components/ChangePasswordScreen';
import { Button, Loading } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { useStaffEvents } from '../../lib/events';
import { useMe } from '../../lib/session';
import { lockSound, playChime, soundUnlocked, unlockSound } from '../../lib/sound';

interface WakeLockSentinel {
  release: () => Promise<void>;
}

/** Section 10.2: the tablet shell with connection state, sound and the wake lock. */
export function StaffLayout() {
  const me = useMe();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // The server refuses the stream until a temporary password is changed.
  const events = useStaffEvents(me.data?.user.mustChangePassword === false);
  const [soundOn, setSoundOn] = useState(soundUnlocked());
  const [wakeLock, setWakeLock] = useState<WakeLockSentinel | null>(null);

  const logout = useMutation({
    mutationFn: () => api.post<{ ok: true }>('/api/s/auth/logout'),
    onSettled: () => {
      queryClient.clear();
      navigate('/staff/login', { replace: true });
    },
  });

  useEffect(() => {
    type WakeLockNavigator = Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinel> };
    };
    const locks = (navigator as WakeLockNavigator).wakeLock;
    if (!locks) return;

    let sentinel: WakeLockSentinel | null = null;
    const request = () => {
      void locks
        .request('screen')
        .then((lock) => {
          sentinel = lock;
          setWakeLock(lock);
        })
        .catch(() => undefined);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') request();
    };

    request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void sentinel?.release().catch(() => undefined);
    };
  }, []);

  if (me.isPending) {
    return (
      <main className="p-8">
        <Loading />
      </main>
    );
  }
  // A dropped connection must not sign the tablet out; only a refused session does.
  const signedOut = me.error instanceof ApiError && me.error.status === 401;
  if (me.isError && (signedOut || !me.data)) return <Navigate to="/staff/login" replace />;
  if (!me.data) return null;
  if (me.data.user.mustChangePassword) return <ChangePasswordScreen />;

  const { user, brand } = me.data;
  const isFloorRole = user.role === 'floor' || user.role === 'manager' || user.role === 'owner';

  return (
    <div className="flex min-h-full flex-col bg-slate-100">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-slate-900">{brand.name}</span>
          <span className="text-xs text-slate-500 capitalize">{user.role}</span>
          <span className="inline-flex items-center gap-1 text-xs text-slate-600">
            <span
              aria-hidden
              className={`h-2 w-2 rounded-full ${events.unstable ? 'bg-amber-500' : 'bg-green-500'}`}
            />
            {events.unstable ? 'Reconnecting' : 'Connected'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={soundOn ? 'primary' : 'secondary'}
            className="min-h-14"
            onClick={() => {
              if (soundOn) {
                lockSound();
                setSoundOn(false);
                return;
              }
              unlockSound();
              playChime();
              setSoundOn(true);
            }}
          >
            {soundOn ? 'Sound on' : 'Sound off'}
          </Button>
          <Button
            variant="secondary"
            className="min-h-14"
            onClick={() => logout.mutate()}
            disabled={logout.isPending}
          >
            Log out
          </Button>
        </div>
      </header>

      <nav className="flex gap-2 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2">
        {isFloorRole && (
          <>
            <StaffNav to="/staff/floor" label="Floor" />
            <StaffNav to="/staff/orders" label="Orders" />
            <StaffNav to="/staff/new-order" label="New order" />
          </>
        )}
        {user.role !== 'kitchen' && <StaffNav to="/staff/bar" label="Bar" />}
        {user.role !== 'bar' && <StaffNav to="/staff/kitchen" label="Kitchen" />}
        <StaffNav to="/staff/availability" label="Sold out" />
      </nav>

      {!soundOn && (
        <button
          type="button"
          className="bg-amber-100 px-4 py-2 text-left text-sm text-amber-900"
          onClick={() => {
            unlockSound();
            playChime();
            setSoundOn(true);
          }}
        >
          Tap to enable sound for new orders.
        </button>
      )}
      {events.unstable && (
        <div className="bg-amber-50 px-4 py-2 text-sm text-amber-800">
          Connection unstable. Checking for updates every 10 seconds.
        </div>
      )}

      <main className="flex-1 p-4">
        <Outlet />
      </main>
      {wakeLock && <span className="sr-only">Screen is kept awake</span>}
    </div>
  );
}

function StaffNav({ to, label }: { to: string; label: string }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `inline-flex min-h-14 items-center rounded-md px-4 text-sm font-medium ${
          isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
        }`
      }
    >
      {label}
    </NavLink>
  );
}
