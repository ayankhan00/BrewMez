import type { StaffUser } from '@brewmez/shared';
import { STAFF_ROLES } from '@brewmez/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  Loading,
  Section,
  Select,
  Toggle,
} from '../../../components/ui';
import { api, errorMessage, fieldErrors } from '../../../lib/api';
import { useMe } from '../../../lib/session';

const BASIC_ROLES = ['floor', 'bar', 'kitchen'] as const;

export function StaffPage() {
  const queryClient = useQueryClient();
  const me = useMe();
  const isOwner = me.data?.user.role === 'owner';
  const users = useQuery({
    queryKey: ['users'],
    queryFn: () => api.get<StaffUser[]>('/api/a/users'),
  });

  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState<{ email: string; name: string; role: string }>({
    email: '',
    name: '',
    role: 'floor',
  });
  const [passwordInfo, setPasswordInfo] = useState<{ name: string; password: string } | null>(null);
  const [resetTarget, setResetTarget] = useState<StaffUser | null>(null);

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['users'] });

  const createStaff = useMutation({
    mutationFn: () =>
      api.post<{ user: StaffUser; temporaryPassword: string }>('/api/a/users', {
        email: form.email.trim(),
        name: form.name.trim(),
        role: form.role,
      }),
    onSuccess: (result) => {
      setAddOpen(false);
      setForm({ email: '', name: '', role: 'floor' });
      setPasswordInfo({ name: result.user.name, password: result.temporaryPassword });
      invalidate();
    },
  });
  const updateStaff = useMutation({
    mutationFn: (value: { id: string; patch: { role?: string; active?: boolean } }) =>
      api.patch<StaffUser>(`/api/a/users/${value.id}`, value.patch),
    onSuccess: invalidate,
  });
  const resetPassword = useMutation({
    mutationFn: (id: string) =>
      api.post<{ temporaryPassword: string }>(`/api/a/users/${id}/reset-password`),
    onSuccess: (result) => {
      if (resetTarget) setPasswordInfo({ name: resetTarget.name, password: result.temporaryPassword });
      setResetTarget(null);
      invalidate();
    },
  });
  const revokeSessions = useMutation({
    mutationFn: (id: string) => api.post<{ ok: true }>(`/api/a/users/${id}/revoke-sessions`),
    onSuccess: invalidate,
  });

  if (users.isPending) return <Loading />;
  if (users.isError) return <ErrorState error={users.error} onRetry={() => users.refetch()} />;

  const error = [createStaff.error, updateStaff.error, resetPassword.error, revokeSessions.error].find(
    Boolean,
  );
  const roleOptions = isOwner ? [...STAFF_ROLES] : [...BASIC_ROLES];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title">Staff</h1>
        <Button onClick={() => setAddOpen(true)}>Add staff</Button>
      </div>

      {error && <Alert>{errorMessage(error)}</Alert>}
      {!isOwner && (
        <Alert tone="info">
          Only the owner can manage owners and managers, reset passwords or revoke sessions.
        </Alert>
      )}

      {users.data.length === 0 ? (
        <EmptyState>No staff accounts yet.</EmptyState>
      ) : (
        <div className="staff-directory ambient overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-stone-50 text-xs tracking-wide text-stone-600 uppercase">
              <tr>
                <th className="px-4 py-2">Name</th>
                <th className="px-4 py-2">Email</th>
                <th className="px-4 py-2">Role</th>
                <th className="px-4 py-2">Active</th>
                <th className="px-4 py-2">Last login</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {users.data.map((user) => {
                const privileged = user.role === 'owner' || user.role === 'manager';
                const locked = !isOwner && privileged;
                const self = me.data?.user.id === user.id;
                return (
                  <tr key={user.id} className="border-t border-stone-100">
                    <td className="px-4 py-2 font-medium text-stone-900">
                      {user.name}
                      {user.mustChangePassword && (
                        <span className="ml-2 text-xs text-amber-700">must change password</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-stone-600">{user.email}</td>
                    <td className="px-4 py-2">
                      <select
                        aria-label={`Role for ${user.name}`}
                        className="ambient amb-surface light-well min-h-12 w-full min-w-0 rounded-xl px-2 py-2 text-base xl:text-sm disabled:bg-stone-100"
                        value={user.role}
                        disabled={locked || self || updateStaff.isPending}
                        onChange={(event) =>
                          updateStaff.mutate({ id: user.id, patch: { role: event.target.value } })
                        }
                      >
                        {(roleOptions.includes(user.role) ? roleOptions : [user.role, ...roleOptions]).map(
                          (role) => (
                            <option key={role} value={role}>
                              {role}
                            </option>
                          ),
                        )}
                      </select>
                    </td>
                    <td className="px-4 py-2">
                      <span className="mr-2 xl:hidden">Active</span>
                      <Toggle
                        checked={user.active}
                        label=""
                        disabled={locked || self}
                        onChange={(active) =>
                          updateStaff.mutate({ id: user.id, patch: { active } })
                        }
                      />
                    </td>
                    <td className="px-4 py-2 text-stone-600">
                      <span className="xl:hidden">Last login: </span>{user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : 'Never'}
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          variant="secondary"
                          className="px-2 py-2 text-xs"
                          disabled={!isOwner}
                          onClick={() => setResetTarget(user)}
                        >
                          Reset password
                        </Button>
                        <Button
                          variant="secondary"
                          className="px-2 py-2 text-xs"
                          disabled={!isOwner}
                          onClick={() => revokeSessions.mutate(user.id)}
                        >
                          Revoke sessions
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog
        open={addOpen}
        title="Add staff"
        onClose={() => setAddOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={createStaff.isPending || !form.email.trim() || !form.name.trim()}
              onClick={() => createStaff.mutate()}
            >
              Create account
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Email"
            type="email"
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            error={fieldErrors(createStaff.error).email?.[0]}
          />
          <Input
            label="Name"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            error={fieldErrors(createStaff.error).name?.[0]}
          />
          <Select
            label="Role"
            value={form.role}
            onChange={(event) => setForm({ ...form, role: event.target.value })}
          >
            {roleOptions.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </Select>
          <p className="text-xs text-stone-600">
            The temporary password appears once after saving. Share it with them privately.
          </p>
        </div>
      </Dialog>

      <Dialog
        open={resetTarget !== null}
        title="Reset this password?"
        onClose={() => setResetTarget(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={resetPassword.isPending}
              onClick={() => resetTarget && resetPassword.mutate(resetTarget.id)}
            >
              Reset password
            </Button>
          </>
        }
      >
        <p className="text-sm text-stone-700">
          {resetTarget?.name} will be signed out everywhere and must set a new password after signing
          in with the temporary one.
        </p>
      </Dialog>

      <Dialog
        open={passwordInfo !== null}
        title="Temporary password"
        onClose={() => setPasswordInfo(null)}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                if (passwordInfo) void navigator.clipboard.writeText(passwordInfo.password);
              }}
            >
              Copy
            </Button>
            <Button onClick={() => setPasswordInfo(null)}>Done</Button>
          </>
        }
      >
        <div className="space-y-2 text-sm text-stone-700">
          <p>
            Password for <strong>{passwordInfo?.name}</strong>. It is shown only once.
          </p>
          <code className="block rounded-md bg-stone-100 px-4 py-2 font-mono text-base break-all">
            {passwordInfo?.password}
          </code>
        </div>
      </Dialog>
    </div>
  );
}
