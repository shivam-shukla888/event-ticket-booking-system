import { Booking } from '../api/client';
import { Button } from './Button';

export function BookingRow({
  booking,
  onCancel,
  cancelling = false,
}: {
  booking: Booking;
  onCancel: (id: string) => void;
  cancelling?: boolean;
}) {
  const cancellable =
    booking.status === 'CONFIRMED' && new Date(booking.event.startsAt) > new Date();

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h3 className="font-bold">{booking.event.name}</h3>
        <p className="mt-1 text-sm text-muted">
          {booking.tickets} ticket(s) · {new Date(booking.event.startsAt).toLocaleString()}
        </p>
        <p className="mt-1 text-sm font-semibold">₹{booking.totalPrice.toFixed(2)}</p>
        <span
          className={`mt-2 inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${
            booking.status === 'CONFIRMED'
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-gray-100 text-gray-500'
          }`}
        >
          {booking.status.toLowerCase()}
        </span>
      </div>
      {cancellable && (
        <Button variant="danger" disabled={cancelling} onClick={() => onCancel(booking.id)}>
          {cancelling ? 'Cancelling…' : 'Cancel booking'}
        </Button>
      )}
    </div>
  );
}
