import type { AuthSession } from '@brewmez/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { BrandMark } from '../../components/icons';
import { Alert, Button, Input } from '../../components/ui';
import { api, ApiError, errorMessage } from '../../lib/api';
import { useMe } from '../../lib/session';

const ROLE_HOME: Record<AuthSession['user']['role'], string> = {
  owner: '/staff/floor',
  manager: '/staff/floor',
  floor: '/staff/floor',
  bar: '/staff/bar',
  kitchen: '/staff/kitchen',
};

/** S1: staff sign in and land on the screen for their role. */
export function StaffLoginPage() {
  const me = useMe();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const login = useMutation({
    mutationFn: () => api.post<AuthSession>('/api/s/auth/login', { email, password }),
    onSuccess: (session) => {
      // Nothing cached for the previous login may show for this one.
      queryClient.clear();
      queryClient.setQueryData(['me'], session);
      navigate(ROLE_HOME[session.user.role], { replace: true });
    },
  });

  if (me.isSuccess) return <Navigate to={ROLE_HOME[me.data.user.role]} replace />;

  const error = login.error;
  const message =
    error instanceof ApiError && error.code === 'rate_limited'
      ? 'Too many attempts, try again later.'
      : error instanceof ApiError && error.code === 'unauthorized'
        ? 'Check your email and password.'
        : error
          ? errorMessage(error)
          : '';

  return (
    <main className="flex min-h-full items-center justify-center p-4">
      <form
        className="w-full max-w-sm space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-card sm:p-8"
        onSubmit={(event) => {
          event.preventDefault();
          login.mutate();
        }}
      >
        <div>
          <BrandMark className="mb-5" />
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900">BrewMez staff</h1>
          <p className="mt-1 text-sm text-stone-500">Sign in to take orders.</p>
        </div>

        <Input
          label="Email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />

        {message && <Alert>{message}</Alert>}

        <Button type="submit" className="min-h-14 w-full" disabled={login.isPending}>
          {login.isPending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </main>
  );
}
