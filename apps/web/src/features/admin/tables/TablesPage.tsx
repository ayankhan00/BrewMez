import type { AdminTable } from '@brewmez/shared';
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
  Toggle,
} from '../../../components/ui';
import { api, errorMessage, fieldErrors } from '../../../lib/api';
import { useMe } from '../../../lib/session';

export function TablesPage() {
  const queryClient = useQueryClient();
  const me = useMe();
  const tables = useQuery({
    queryKey: ['tables'],
    queryFn: () => api.get<AdminTable[]>('/api/a/tables'),
  });

  const [label, setLabel] = useState('');
  const [rotateTarget, setRotateTarget] = useState<AdminTable | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null);

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['tables'] });

  const createTable = useMutation({
    mutationFn: () => api.post<AdminTable>('/api/a/tables', { label: label.trim() }),
    onSuccess: () => {
      setLabel('');
      invalidate();
    },
  });
  const updateTable = useMutation({
    mutationFn: (value: { id: string; patch: { label?: string; active?: boolean } }) =>
      api.patch<AdminTable>(`/api/a/tables/${value.id}`, value.patch),
    onSuccess: () => {
      setRenaming(null);
      invalidate();
    },
  });
  const rotateQr = useMutation({
    mutationFn: (id: string) => api.post<AdminTable>(`/api/a/tables/${id}/rotate-qr`),
    onSuccess: () => {
      setRotateTarget(null);
      invalidate();
    },
  });

  if (tables.isPending) return <Loading />;
  if (tables.isError) return <ErrorState error={tables.error} onRetry={() => tables.refetch()} />;

  const error = [createTable.error, updateTable.error, rotateQr.error].find(Boolean);

  async function downloadQr(table: AdminTable) {
    const response = await fetch(`/api/a/tables/${table.id}/qr.png`, { credentials: 'include' });
    if (!response.ok) return;

    const bitmap = await createImageBitmap(await response.blob());
    const pad = 48;
    const caption = 170;
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width + pad * 2;
    canvas.height = bitmap.height + pad * 2 + caption;

    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, pad, pad);
    context.textAlign = 'center';
    context.fillStyle = '#0f172a';
    context.font = 'bold 64px sans-serif';
    context.fillText(table.label, canvas.width / 2, pad + bitmap.height + 72);
    context.fillStyle = '#475569';
    context.font = '36px sans-serif';
    context.fillText(me.data?.brand.name ?? '', canvas.width / 2, pad + bitmap.height + 130);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${table.label}-qr.png`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function printAll() {
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.title = 'Table QR codes';
    const style = win.document.createElement('style');
    style.textContent =
      'body{font-family:sans-serif;margin:24px}.grid{display:grid;grid-template-columns:repeat(2,1fr);gap:32px}' +
      '.card{text-align:center;break-inside:avoid}.card img{width:280px;height:280px}' +
      '.label{font-size:20px;font-weight:600}';
    win.document.head.append(style);

    const grid = win.document.createElement('div');
    grid.className = 'grid';
    for (const table of tables.data ?? []) {
      const card = win.document.createElement('div');
      card.className = 'card';
      const image = win.document.createElement('img');
      image.src = `/api/a/tables/${table.id}/qr.png`;
      image.alt = `QR code for ${table.label}`;
      const caption = win.document.createElement('div');
      caption.className = 'label';
      caption.textContent = table.label;
      card.append(image, caption);
      grid.append(card);
    }
    win.document.body.append(grid);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-stone-900">Tables</h1>
        <Button variant="secondary" onClick={printAll} disabled={tables.data.length === 0}>
          Print all
        </Button>
      </div>

      {error && <Alert>{errorMessage(error)}</Alert>}

      <Section title="Add table" description="The label must be unique in the branch.">
        <form
          className="grid gap-2 sm:grid-cols-[1fr_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            if (label.trim()) createTable.mutate();
          }}
        >
          <Input
            label="Label"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            error={fieldErrors(createTable.error).label?.[0]}
            placeholder="T11"
          />
          <div className="flex items-end">
            <Button type="submit" disabled={createTable.isPending || !label.trim()}>
              Add table
            </Button>
          </div>
        </form>
      </Section>

      {tables.data.length === 0 ? (
        <EmptyState>No tables yet. Add the first one above.</EmptyState>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {tables.data.map((table) => (
            <div key={table.id} className="rounded-xl border border-stone-200 bg-white p-4 shadow-card">
              {renaming?.id === table.id ? (
                <form
                  className="flex items-end gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (renaming.value.trim()) {
                      updateTable.mutate({ id: table.id, patch: { label: renaming.value.trim() } });
                    }
                  }}
                >
                  <Input
                    label="Label"
                    value={renaming.value}
                    onChange={(event) => setRenaming({ id: table.id, value: event.target.value })}
                  />
                  <Button type="submit" className="px-2 py-2 text-xs">
                    Save
                  </Button>
                </form>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-base font-semibold text-stone-900">{table.label}</p>
                  <Toggle
                    checked={table.active}
                    label={table.active ? 'Active' : 'Inactive'}
                    onChange={(active) => updateTable.mutate({ id: table.id, patch: { active } })}
                  />
                </div>
              )}

              <p className="mt-2 truncate text-xs text-stone-500" title={table.qrUrl}>
                {table.qrUrl}
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="secondary" className="px-2 py-1 text-xs" onClick={() => downloadQr(table)}>
                  Download QR
                </Button>
                <Button
                  variant="secondary"
                  className="px-2 py-1 text-xs"
                  onClick={() => setRenaming({ id: table.id, value: table.label })}
                >
                  Rename
                </Button>
                <Button
                  variant="secondary"
                  className="px-2 py-1 text-xs"
                  onClick={() => setRotateTarget(table)}
                >
                  Rotate QR
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog
        open={rotateTarget !== null}
        title="Rotate this QR code?"
        onClose={() => setRotateTarget(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRotateTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={rotateQr.isPending}
              onClick={() => rotateTarget && rotateQr.mutate(rotateTarget.id)}
            >
              Rotate QR
            </Button>
          </>
        }
      >
        <p className="text-sm text-stone-700">
          Every printed copy of the old code for {rotateTarget?.label} stops working at once, and
          phones already sitting at this table must scan again. Print the new code before you start.
        </p>
      </Dialog>
    </div>
  );
}
