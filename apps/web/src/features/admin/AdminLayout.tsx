import { ScreenNav } from '../../components/ScreenNav';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ChangePasswordScreen } from '../../components/ChangePasswordScreen';
import { Icon } from '../../components/icons';
import { Button, Loading } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { useTheme } from '../../lib/theme';
import { useMe } from '../../lib/session';

// A8 (Audit) arrives with its own chunk.
const NAV = [
  { to: '/admin/today', label: 'Today', icon: 'chart' },
  { to: '/admin/menu', label: 'Menu', icon: 'menu' },
  { to: '/admin/option-groups', label: 'Option groups', icon: 'options' },
  { to: '/admin/tables', label: 'Tables', icon: 'table' },
  { to: '/admin/orders', label: 'Orders', icon: 'receipt' },
  { to: '/admin/staff', label: 'Staff', icon: 'staff' },
  { to: '/admin/settings', label: 'Settings', icon: 'settings' },
] as const;

export function AdminLayout() {
  const me = useMe();
  useTheme(me.data?.brand.theme);
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const logout = useMutation({
    mutationFn: () => api.post<{ ok: true }>('/api/s/auth/logout'),
    onSettled: () => {
      queryClient.clear();
      navigate('/admin/login', { replace: true });
    },
  });

  if (me.isPending) {
    return (
      <main className="p-8">
        <Loading />
      </main>
    );
  }
  // A dropped connection must not sign anyone out; only a refused session does.
  const signedOut = me.error instanceof ApiError && me.error.status === 401;
  if (me.isError && (signedOut || !me.data)) {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }
  if (!me.data) return null;
  if (me.data.user.mustChangePassword) return <ChangePasswordScreen />;

  return (
    <div className="workspace flex min-h-full flex-col lg:flex-row">
      <aside className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-brand-900 ambient glass-surface glass-forest p-4 lg:items-stretch lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-64 lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:border-r lg:border-b-0">
        <div className="min-w-0 lg:mb-4 lg:border-b lg:border-white/15 lg:pb-6">
          <p className="workspace-label text-apricot">Administration</p>
          <p className="mt-2 flex items-center gap-2 font-display text-xl font-semibold tracking-tight text-white">
            <Icon name="cup" className="size-6 text-apricot" />
            <span className="truncate">{me.data.brand.name}</span></p>
        </div>
        <select
          className="col-span-2 row-start-2 min-h-12 w-full rounded-xl border border-white/20 ambient glass-inset bg-brand-800 px-4 text-base font-semibold text-white lg:hidden"
          aria-label="Admin screens"
          value={NAV.find(entry => location.pathname.startsWith(entry.to))?.to}
          onChange={event => navigate(event.target.value)}
        >
          {NAV.map(entry => <option key={entry.to} value={entry.to}>{entry.label}</option>)}
        </select>
        <ScreenNav
          aria-label="Admin screens"
          className="mb-4 hidden flex-col gap-2 lg:flex"
        >
          {NAV.map((entry) => (
            <NavLink
              key={entry.to}
              to={entry.to}
              className={({ isActive }) =>
                `flex min-h-12 shrink-0 items-center gap-2 rounded-lg px-4 text-sm font-medium transition ${isActive ? 'ambient glass-inset bg-apricot text-brand-900' : 'text-brand-50 hover:bg-brand-800'}`
              }
            >
              <Icon name={entry.icon} />
              {entry.label}
            </NavLink>
          ))}
        </ScreenNav>
        <div className="lg:mt-auto lg:border-t lg:border-white/15 lg:pt-4">
          <div className="mb-4 hidden items-center gap-2 lg:flex">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-700 font-display text-xl text-apricot">{me.data.user.name.slice(0, 1)}</span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">{me.data.user.name}</p>
              <p className="text-xs text-brand-200 capitalize">{me.data.user.role}</p>
            </div>
          </div>
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => logout.mutate()}
            disabled={logout.isPending}
          >
            <Icon name="logout" />
            Sign out
          </Button>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 p-4 lg:p-8">
        <Outlet context={me.data.brand.name} />
      </main>
    </div>
  );
}
