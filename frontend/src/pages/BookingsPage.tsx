import { useCallback, useEffect, useState } from 'react';
import { Booking, bookingApi } from '../api/client';
import { BookingRow } from '../components/BookingRow';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { Toast } from '../components/Toast';
import { useAuth } from '../hooks/useAuth';

export function BookingsPage() {
  const { token } = useAuth();
  const [items, setItems] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [pendingCancel, setPendingCancel] = useState<Booking | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setItems(await bookingApi.mine(token));
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Unable to load bookings.',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function confirmCancel() {
    if (!token || !pendingCancel || cancellingId) return;

    setCancellingId(pendingCancel.id);
    setToast(null);
    try {
      await bookingApi.cancel(token, pendingCancel.id);
      setPendingCancel(null);
      setToast({ message: 'Booking cancelled and seats restored.', type: 'success' });
      await load();
    } catch (err) {
      setPendingCancel(null);
      setToast({
        message: err instanceof Error ? err.message : 'Cancellation failed.',
        type: 'error',
      });
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <section>
      <h1 className="text-3xl font-bold">My bookings</h1>
      <p className="mb-7 mt-2 text-muted">Your tickets and booking history.</p>

      {toast && <Toast message={toast.message} type={toast.type} />}

      {loading ? (
        <p className="py-12 text-center text-muted">Loading bookings…</p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white py-16 text-center text-muted">
          You haven&apos;t booked any events yet.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <BookingRow
              key={item.id}
              booking={item}
              cancelling={cancellingId === item.id}
              onCancel={(id) => {
                const target = items.find((b) => b.id === id) ?? null;
                setPendingCancel(target);
              }}
            />
          ))}
        </div>
      )}

      {pendingCancel && (
        <Modal
          title="Confirm cancellation"
          onClose={() => {
            if (!cancellingId) setPendingCancel(null);
          }}
        >
          <p className="text-sm text-muted">
            Cancel your booking of <strong>{pendingCancel.tickets}</strong> ticket(s) for{' '}
            <strong>{pendingCancel.event.name}</strong>? Seats will be released immediately.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={Boolean(cancellingId)}
              onClick={() => setPendingCancel(null)}
            >
              Keep booking
            </Button>
            <Button
              variant="danger"
              disabled={Boolean(cancellingId)}
              onClick={() => void confirmCancel()}
            >
              {cancellingId ? 'Cancelling…' : 'Confirm cancellation'}
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
