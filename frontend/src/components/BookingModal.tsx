import { FormEvent, useState } from 'react';
import { EventItem } from '../api/client';
import { Button } from './Button';
import { Input } from './Input';
import { Modal } from './Modal';
import { Toast } from './Toast';

export function BookingModal({
  event,
  onClose,
  onConfirm,
}: {
  event: EventItem;
  onClose: () => void;
  onConfirm: (tickets: number) => void | Promise<void>;
}) {
  const [rawTickets, setRawTickets] = useState('1');
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState('');

  const parsed = Number(rawTickets);
  const isWhole = rawTickets.trim() !== '' && Number.isInteger(parsed);
  let validationError = '';
  if (!isWhole || parsed < 1) {
    validationError = 'Enter a whole number of at least 1 ticket.';
  } else if (parsed > event.seatsAvailable) {
    validationError = `Only ${event.seatsAvailable} seat(s) available.`;
  }

  const validTickets = validationError ? 0 : parsed;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (validationError || submitting) return;

    setSubmitting(true);
    setApiError('');
    try {
      await onConfirm(validTickets);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to complete booking.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title="Book your tickets" onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        <p className="font-semibold">{event.name}</p>
        <p className="mb-5 mt-1 text-sm text-muted">
          {event.seatsAvailable} seats available · ₹{event.ticketPrice.toFixed(2)} each
        </p>

        {apiError && <Toast message={apiError} type="error" />}

        <Input
          label="Number of tickets"
          type="number"
          min={1}
          max={event.seatsAvailable}
          step={1}
          value={rawTickets}
          error={validationError}
          onChange={(e) => {
            setRawTickets(e.target.value);
            if (apiError) setApiError('');
          }}
        />

        <div className="my-5 flex justify-between border-t border-line pt-4">
          <span className="text-sm text-muted">Total</span>
          <strong>₹{(event.ticketPrice * validTickets).toFixed(2)}</strong>
        </div>

        <Button
          type="submit"
          className="w-full"
          disabled={Boolean(validationError) || submitting}
        >
          {submitting ? 'Booking…' : 'Confirm booking'}
        </Button>
      </form>
    </Modal>
  );
}
