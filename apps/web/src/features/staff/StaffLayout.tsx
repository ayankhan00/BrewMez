import { ScreenNav } from '../../components/ScreenNav';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { ChangePasswordScreen } from '../../components/ChangePasswordScreen';
import { Icon } from '../../components/icons';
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
    <div className="flex min-h-full flex-col">
      <header className="flex items-center justify-between gap-2 bg-brand-900 px-4 py-4 lg:px-8">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
          <span className="flex min-w-0 items-center gap-2 font-display text-xl font-semibold tracking-tight text-white">
            <Icon name="cup" className="h-6 w-6 text-apricot" />
            <span className="truncate">{brand.name}</span>
          </span>
          <span className="hidden rounded-full bg-white/10 px-2 py-2 text-xs font-medium text-brand-100 capitalize sm:block">{user.role}</span>
          <span className="inline-flex items-center gap-2 text-xs text-brand-100">
            <span
              aria-hidden
              className={`h-2 w-2 rounded-full ${events.unstable ? 'bg-amber-500' : 'bg-green-500'}`}
            />
            {events.unstable ? 'Reconnecting' : 'Connected'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            aria-pressed={soundOn}
            className="max-sm:size-12 max-sm:px-0"
            title={soundOn ? 'Turn off order alerts' : 'Enable sound for new orders'}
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
            <Icon name={soundOn ? 'sound' : 'mute'} />
            <span className="max-sm:sr-only">{soundOn ? 'Sound on' : 'Sound off'}</span>
          </Button>
          <Button
            variant="secondary"
            className="max-sm:size-12 max-sm:px-0"
            title="Log out"
            onClick={() => logout.mutate()}
            disabled={logout.isPending}
          >
            <Icon name="logout" />
            <span className="max-sm:sr-only">Log out</span>
          </Button>
        </div>
      </header>

      <ScreenNav
        aria-label="Staff screens"
        className="no-scrollbar sticky top-0 z-20 flex gap-2 overflow-x-auto border-b border-stone-200 bg-white px-4 py-2 lg:px-8"
      >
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
      </ScreenNav>

      {!soundOn && (
        <button
          type="button"
          className="flex min-h-12 items-center gap-2 bg-[#f9ebd2] px-4 lg:px-8 text-left text-sm font-medium text-amber-900 hover:bg-amber-200"
          onClick={() => {
            unlockSound();
            playChime();
            setSoundOn(true);
          }}
        >
          <Icon name="mute" />
          Tap to enable sound for new orders.
        </button>
      )}
      {events.unstable && (
        <div className="bg-amber-50 px-4 py-2 text-sm text-amber-800">
          Connection unstable. Checking for updates every 10 seconds.
        </div>
      )}

      <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-8">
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
        `inline-flex min-h-14 shrink-0 items-center rounded-xl px-4 text-base font-semibold transition ${
          isActive ? 'bg-brand-700 text-white' : 'text-stone-700 hover:bg-stone-100'
        }`
      }
    >
      {label}
    </NavLink>
  );
}
