import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { Booking, EventItem } from '../api/client';
import { BookingModal } from '../components/BookingModal';
import { BookingRow } from '../components/BookingRow';
import { EventCard } from '../components/EventCard';

const event: EventItem = {
  id: 'e1',
  code: 'LIVE1',
  name: 'Live at the Park',
  venue: 'Central Park',
  category: 'Music',
  startsAt: '2099-05-10T18:00:00.000Z',
  ticketPrice: 100,
  seatsAvailable: 4,
};

const booking: Booking = {
  id: 'b1',
  userId: 'u1',
  eventId: 'e1',
  tickets: 2,
  totalPrice: 200,
  bookedAt: '2099-01-01T00:00:00.000Z',
  status: 'CONFIRMED',
  event,
};

describe('EventCard', () => {
  it('disables booking when sold out', () => {
    render(<EventCard event={{ ...event, seatsAvailable: 0 }} onBook={vi.fn()} />);
    expect(screen.getByRole('button', { name: /sold out/i })).toBeDisabled();
  });

  it('disables booking when event has started', () => {
    render(
      <EventCard
        event={{ ...event, startsAt: '2000-01-01T00:00:00.000Z' }}
        onBook={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: /started/i })).toBeDisabled();
  });

  it('enables booking for upcoming events with seats', () => {
    const onBook = vi.fn();
    render(<EventCard event={event} onBook={onBook} />);
    const btn = screen.getByRole('button', { name: /book tickets/i });
    expect(btn).toBeEnabled();
    fireEvent.click(btn);
    expect(onBook).toHaveBeenCalledWith(event);
  });
});

describe('BookingRow', () => {
  it('shows cancel only for confirmed future bookings', () => {
    const onCancel = vi.fn();
    const { rerender } = render(<BookingRow booking={booking} onCancel={onCancel} />);
    expect(screen.getByRole('button', { name: /cancel booking/i })).toBeInTheDocument();

    rerender(<BookingRow booking={{ ...booking, status: 'CANCELLED' }} onCancel={onCancel} />);
    expect(screen.queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument();

    rerender(
      <BookingRow
        booking={{
          ...booking,
          event: { ...event, startsAt: '2000-01-01T00:00:00.000Z' },
        }}
        onCancel={onCancel}
      />,
    );
    expect(screen.queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument();
  });
});

describe('BookingModal', () => {
  it('lets the user choose a valid ticket count, updates total, and confirms', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render(<BookingModal event={event} onClose={vi.fn()} onConfirm={onConfirm} />);

    fireEvent.change(screen.getByLabelText(/number of tickets/i), { target: { value: '3' } });
    expect(screen.getByText('₹300.00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /confirm booking/i }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith(3));
  });

  it('rejects invalid counts below 1 or above available seats with validation messages', () => {
    render(<BookingModal event={event} onClose={vi.fn()} onConfirm={vi.fn()} />);
    const input = screen.getByLabelText(/number of tickets/i) as HTMLInputElement;
    expect(input.max).toBe('4');

    fireEvent.change(input, { target: { value: '0' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/at least 1 ticket/i);
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled();

    fireEvent.change(input, { target: { value: '5' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/only 4 seat\(s\) available/i);
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeDisabled();
  });

  it('shows submit loading state and displays API errors when confirmation fails', async () => {
    let rejectPromise!: (err: Error) => void;
    const onConfirm = vi.fn(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectPromise = reject;
        }),
    );

    render(<BookingModal event={event} onClose={vi.fn()} onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole('button', { name: /confirm booking/i }));

    expect(screen.getByRole('button', { name: /booking…/i })).toBeDisabled();

    rejectPromise(new Error('There are not enough seats available.'));

    await waitFor(() =>
      expect(screen.getByText(/there are not enough seats available/i)).toBeInTheDocument(),
    );
    expect(screen.getByRole('button', { name: /confirm booking/i })).toBeEnabled();
  });

  it('closes accessibly on Escape key and close button', () => {
    const onClose = vi.fn();
    render(<BookingModal event={event} onClose={onClose} onConfirm={vi.fn()} />);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /close dialog/i }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
