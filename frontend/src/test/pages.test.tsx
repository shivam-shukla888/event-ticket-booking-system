import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { AuthResponse, Booking, EventItem } from '../api/client';
import { AuthProvider } from '../context/AuthContext';

const futureEvent: EventItem = {
  id: 'e1',
  code: 'CONF-1',
  name: 'Craft Summit',
  venue: 'Metro Hall',
  category: 'Tech',
  startsAt: '2099-06-15T10:00:00.000Z',
  ticketPrice: 50,
  seatsAvailable: 10,
};

const futureBooking: Booking = {
  id: 'b1',
  userId: 'u1',
  eventId: 'e1',
  tickets: 2,
  totalPrice: 100,
  bookedAt: '2099-01-01T00:00:00.000Z',
  status: 'CONFIRMED',
  event: futureEvent,
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function seedSession(role: 'USER' | 'ADMIN' = 'USER') {
  const session: AuthResponse = {
    token: 'header.payload.sig',
    user: {
      id: role === 'ADMIN' ? 'a1' : 'u1',
      name: role === 'ADMIN' ? 'Admin User' : 'Jane Doe',
      email: role === 'ADMIN' ? 'admin@example.com' : 'jane@example.com',
      role,
    },
  };
  localStorage.setItem('event-session', JSON.stringify(session));
}

function renderApp(initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('Application routes, authentication, filtering, bookings, and admin flows', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('redirects unauthenticated users from protected routes to login', () => {
    renderApp('/events');
    expect(screen.getByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
  });

  it('blocks non-admin users from accessing the admin route', async () => {
    seedSession('USER');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse([futureEvent]));

    renderApp('/admin');

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /find your next event/i })).toBeInTheDocument(),
    );
    expect(screen.queryByRole('link', { name: /^admin$/i })).not.toBeInTheDocument();
  });

  it('validates login and registration forms and handles API errors', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'Email or password is incorrect.' } }, 401),
      );

    renderApp('/login');
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/valid email/i);

    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'jane@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'wrongpass' },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(/email or password is incorrect/i),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('link', { name: /create an account/i }));
    expect(screen.getByRole('heading', { name: /create your account/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Jane' } });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: 'jane@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/at least 8 characters/i);
  });

  it('loads events, supports combined filters, handles API errors, and books tickets', async () => {
    seedSession('USER');
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse([futureEvent]))
      .mockResolvedValueOnce(jsonResponse([futureEvent]))
      .mockResolvedValueOnce(jsonResponse(futureBooking, 201))
      .mockResolvedValueOnce(jsonResponse([{ ...futureEvent, seatsAvailable: 8 }]));

    renderApp('/events');
    expect(screen.getByText(/loading events/i)).toBeInTheDocument();

    await waitFor(() => expect(screen.getByText('Craft Summit')).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/event name/i), { target: { value: 'Craft' } });
    fireEvent.change(screen.getByLabelText(/venue/i), { target: { value: 'Metro' } });
    fireEvent.change(screen.getByLabelText(/category/i), { target: { value: 'Tech' } });
    fireEvent.change(screen.getByLabelText(/minimum price/i), { target: { value: '20' } });
    fireEvent.change(screen.getByLabelText(/maximum price/i), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: /apply filters/i }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/events/search?name=Craft&venue=Metro&category=Tech&minPrice=20&maxPrice=100'),
        expect.any(Object),
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: /book tickets/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /confirm booking/i }));

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(/your tickets are confirmed/i),
    );
  });

  it('requires cancel confirmation on My Bookings and shows success or error feedback', async () => {
    seedSession('USER');
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse([futureBooking]))
      .mockResolvedValueOnce(jsonResponse({ id: 'b1', status: 'CANCELLED' }))
      .mockResolvedValueOnce(jsonResponse([{ ...futureBooking, status: 'CANCELLED' }]));

    renderApp('/bookings');
    await waitFor(() => expect(screen.getByText('Craft Summit')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /cancel booking/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /confirm cancellation/i }));

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(/booking cancelled and seats restored/i),
    );
    expect(screen.queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument();
  });

  it('displays an error message when booking cancellation fails', async () => {
    seedSession('USER');
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse([futureBooking]))
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { code: 'EVENT_ALREADY_STARTED', message: 'This event has already started.' } },
          409,
        ),
      );

    renderApp('/bookings');
    await waitFor(() => expect(screen.getByText('Craft Summit')).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /cancel booking/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm cancellation/i }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(/this event has already started/i),
    );
  });

  it('allows ADMIN users to create events, validate inputs, add seats, and delete events', async () => {
    seedSession('ADMIN');
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse([futureEvent]))
      .mockResolvedValueOnce(jsonResponse(futureEvent, 201))
      .mockResolvedValueOnce(jsonResponse([futureEvent]))
      .mockResolvedValueOnce(jsonResponse({ ...futureEvent, seatsAvailable: 15 }))
      .mockResolvedValueOnce(jsonResponse([{ ...futureEvent, seatsAvailable: 15 }]))
      .mockResolvedValueOnce(jsonResponse(null, 204))
      .mockResolvedValueOnce(jsonResponse([]));

    renderApp('/admin');
    await waitFor(() => expect(screen.getByText('Craft Summit')).toBeInTheDocument());

    // Submit empty form -> validation error displayed
    fireEvent.click(screen.getByRole('button', { name: /create event/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/event code must be at least 2/i);

    fireEvent.change(screen.getByLabelText(/event code/i), { target: { value: 'NEW-2' } });
    fireEvent.change(screen.getByLabelText(/event name/i), { target: { value: 'Jazz Live' } });
    fireEvent.change(screen.getByLabelText(/venue/i), { target: { value: 'City Hall' } });
    fireEvent.change(screen.getByLabelText(/category/i), { target: { value: 'Music' } });
    fireEvent.change(screen.getByLabelText(/date and time/i), {
      target: { value: '2099-08-01T19:00' },
    });
    fireEvent.change(screen.getByLabelText(/ticket price/i), { target: { value: '45' } });
    fireEvent.change(screen.getByLabelText(/available seats/i), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: /create event/i }));

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(/event created/i),
    );

    fireEvent.click(screen.getByRole('button', { name: /add seats/i }));
    fireEvent.change(screen.getByLabelText(/seats to add/i), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /confirm seats/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/greater than zero/i);

    fireEvent.change(screen.getByLabelText(/seats to add/i), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: /confirm seats/i }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/added 5 seat/i));

    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/event deleted/i));
    expect(fetchMock).toHaveBeenCalledTimes(7);
  });
});
