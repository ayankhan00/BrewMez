import { useMutation, useQueryClient } from '@tanstack/react-query';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ChangePasswordScreen } from '../../components/ChangePasswordScreen';
import { Icon } from '../../components/icons';
import { Button, Loading } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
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
    <div className="flex min-h-full flex-col lg:flex-row">
      <aside className="border-b border-stone-200 bg-white p-4 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-64 lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:border-r lg:border-b-0">
        <div className="mb-4 lg:mb-6">
          <p className="mb-2 flex items-center gap-2 text-lg font-bold tracking-tight text-stone-900">
            <Icon name="cup" className="h-6 w-6 text-brand-700" />
            {me.data.brand.name}</p>
          <p className="text-sm font-medium text-stone-900">{me.data.user.name}</p>
          <p className="text-xs text-stone-500 capitalize">{me.data.user.role}</p>
        </div>
        <nav
          aria-label="Admin screens"
          className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0"
        >
          {NAV.map((entry) => (
            <NavLink
              key={entry.to}
              to={entry.to}
              className={({ isActive }) =>
                `flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition ${isActive ? 'bg-brand-700 text-white' : 'text-stone-700 hover:bg-stone-100'}`
              }
            >
              <Icon name={entry.icon} />
              {entry.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-4 lg:mt-auto">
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
        <Outlet />
      </main>
    </div>
  );
}
