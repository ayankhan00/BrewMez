import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Button, Input } from './ui';
import { api, errorMessage } from '../lib/api';

/** Section 16.8: a temporary password must be replaced before any other screen works. */
export function ChangePasswordScreen() {
  const queryClient = useQueryClient();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const change = useMutation({
    mutationFn: () =>
      api.post<{ ok: true }>('/api/s/auth/change-password', { currentPassword, newPassword }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });

  return (
    <main className="flex min-h-full items-center justify-center p-4">
      <form
        className="w-full max-w-sm space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-card sm:p-8"
        onSubmit={(event) => {
          event.preventDefault();
          change.mutate();
        }}
      >
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900">Change your password</h1>
        <p className="text-sm text-stone-500">
          Your password was set by the owner. Choose your own before continuing.
        </p>
        <Input
          label="Temporary password"
          type="password"
          autoComplete="current-password"
          required
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
        />
        <Input
          label="New password"
          type="password"
          autoComplete="new-password"
          required
          hint="At least 10 characters"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
        />
        {change.isError && <Alert>{errorMessage(change.error)}</Alert>}
        <Button type="submit" className="w-full" disabled={change.isPending}>
          Save new password
        </Button>
      </form>
    </main>
  );
}
