import type { AuthSession } from '@brewmez/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Button, Input } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { useMe } from '../../lib/session';

export function LoginPage() {
  const me = useMe();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const login = useMutation({
    mutationFn: () => api.post<AuthSession>('/api/s/auth/login', { email, password }),
    onSuccess: (session) => {
      // Nothing cached for the previous login may show for this one.
      queryClient.clear();
      queryClient.setQueryData(['me'], session);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from ?? '/admin/menu', { replace: true });
    },
  });

  if (me.isSuccess) return <Navigate to="/admin/menu" replace />;

  return (
    <main className="welcome flex min-h-full items-center justify-center p-4">
      <form
        className="w-full max-w-md space-y-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-card sm:p-8"
        onSubmit={(event) => {
          event.preventDefault();
          login.mutate();
        }}
      >
        <div>
          <img src="/cafe.svg" alt="" className="mx-auto mb-4 h-32 sm:h-40" />
          <h1 className="page-title">BrewMez admin</h1>
          <p className="mt-2 text-sm text-stone-600">Sign in with your staff account.</p>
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

        {login.isError && <Alert>{errorMessage(login.error)}</Alert>}

        <Button type="submit" className="min-h-12 w-full" disabled={login.isPending}>
          {login.isPending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </main>
  );
}
