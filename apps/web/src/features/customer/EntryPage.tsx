import type { DeviceSession } from '@brewmez/shared';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BrandMark } from '../../components/icons';
import { Button } from '../../components/ui';
import { ApiError } from '../../lib/api';
import { fetchMenu, startDeviceSession } from '../../lib/customer-api';
import { saveSession } from '../../lib/table';
import { ScanScreen } from './ScanScreen';
import { useCart } from './store';

type EntryState =
  | { kind: 'opening' }
  | { kind: 'error'; message: string; retry: boolean };

function messageFor(error: unknown): { message: string; retry: boolean } {
  if (error instanceof ApiError) {
    if (error.code === 'table_not_found') {
      return { message: 'This table code is not active, please ask staff.', retry: false };
    }
    if (error.code === 'device_blocked') {
      return { message: 'Ordering is not available on this device, please ask staff.', retry: false };
    }
    if (error.code === 'rate_limited') {
      return { message: 'Please wait a moment and try again.', retry: true };
    }
  }
  return {
    message: 'Could not reach the café. Check your connection and try again.',
    retry: true,
  };
}

/** C1: read the token, start the device session, then go to /menu. */
export function EntryPage() {
  const { qrToken } = useParams<{ qrToken: string }>();
  const navigate = useNavigate();
  const [state, setState] = useState<EntryState>({ kind: 'opening' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ kind: 'opening' });

    const open = async () => {
      if (!qrToken) {
        setState({
          kind: 'error',
          message: 'This table code is not active, please ask staff.',
          retry: false,
        });
        return;
      }

      try {
        const session: DeviceSession = await startDeviceSession(qrToken);
        saveSession({ ...session, qrToken });
        useCart.getState().setTable(qrToken);

        // Section 16.10: a session that cannot be read back means the cookie was dropped.
        try {
          await fetchMenu(qrToken);
        } catch (error) {
          if (error instanceof ApiError && error.code === 'session_expired') {
            setState({
              kind: 'error',
              message:
                'Cookies seem to be blocked, please allow cookies or open the link in your normal browser (no private mode).',
              retry: false,
            });
            return;
          }
          // A menu problem is shown on the menu screen with Retry.
        }

        if (!cancelled) navigate('/menu', { replace: true });
      } catch (error) {
        if (!cancelled) setState({ kind: 'error', ...messageFor(error) });
      }
    };

    void open();
    return () => {
      cancelled = true;
    };
  }, [qrToken, attempt, navigate]);

  if (state.kind === 'error') {
    return (
      <ScanScreen title="Can’t open this table" message={state.message}>
        {state.retry && <Button onClick={() => setAttempt((value) => value + 1)}>Retry</Button>}
      </ScanScreen>
    );
  }

  return (
    <main className="flex min-h-full items-center justify-center p-6">
      <div className="text-center">
        <BrandMark className="mx-auto h-20 w-20 animate-pulse" />
        <p className="mt-4 text-base text-stone-600">Opening your table…</p>
      </div>
    </main>
  );
}
