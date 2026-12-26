import { useMutation, useQueryClient } from '@tanstack/react-query';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ChangePasswordScreen } from '../../components/ChangePasswordScreen';
import { Button, Loading } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { useMe } from '../../lib/session';

// A8 (Audit) arrives with its own chunk.
const NAV = [
  { to: '/admin/today', label: 'Today' },
  { to: '/admin/menu', label: 'Menu' },
  { to: '/admin/option-groups', label: 'Option groups' },
  { to: '/admin/tables', label: 'Tables' },
  { to: '/admin/orders', label: 'Orders' },
  { to: '/admin/staff', label: 'Staff' },
  { to: '/admin/settings', label: 'Settings' },
];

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
      <aside className="border-b border-slate-200 bg-white p-4 lg:flex lg:w-60 lg:flex-col lg:border-r lg:border-b-0">
        <div className="mb-4">
          <p className="text-xs tracking-wide text-slate-500 uppercase">{me.data.brand.name}</p>
          <p className="text-sm font-medium text-slate-900">{me.data.user.name}</p>
          <p className="text-xs text-slate-500 capitalize">{me.data.user.role}</p>
        </div>
        <nav className="flex flex-wrap gap-1 lg:flex-col">
          {NAV.map((entry) => (
            <NavLink
              key={entry.to}
              to={entry.to}
              className={({ isActive }) =>
                `rounded-md px-3 py-2 text-sm ${isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`
              }
            >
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
            Sign out
          </Button>
        </div>
      </aside>
      <main className="flex-1 p-4 lg:p-8">
        <Outlet />
      </main>
    </div>
  );
}
