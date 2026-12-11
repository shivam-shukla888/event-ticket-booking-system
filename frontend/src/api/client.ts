const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

export type Role = 'USER' | 'ADMIN';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface EventItem {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  ticketPrice: number;
  seatsAvailable: number;
}

export interface Booking {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  bookedAt: string;
  status: 'CONFIRMED' | 'CANCELLED';
  event: EventItem;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      body.error?.message ?? 'Something went wrong.',
      response.status,
      body.error?.code ?? 'REQUEST_FAILED',
    );
  }

  return body as T;
}

export const authApi = {
  register: (data: { name: string; email: string; password: string }) =>
    api<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  login: (data: { email: string; password: string }) =>
    api<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(data) }),
};

export const eventApi = {
  list: (token: string) => api<EventItem[]>('/events', {}, token),
  search: (token: string, params: URLSearchParams) =>
    api<EventItem[]>(`/events/search?${params}`, {}, token),
  create: (token: string, data: Partial<EventItem>) =>
    api<EventItem>('/events', { method: 'POST', body: JSON.stringify(data) }, token),
  update: (token: string, id: string, data: Partial<EventItem>) =>
    api<EventItem>(`/events/${id}`, { method: 'PUT', body: JSON.stringify(data) }, token),
  remove: (token: string, id: string) =>
    api<void>(`/events/${id}`, { method: 'DELETE' }, token),
  addSeats: (token: string, id: string, seats: number) =>
    api<EventItem>(
      `/events/${id}/add-seats`,
      { method: 'POST', body: JSON.stringify({ seats }) },
      token,
    ),
  book: (token: string, id: string, tickets: number) =>
    api<Booking>(`/events/${id}/book`, { method: 'POST', body: JSON.stringify({ tickets }) }, token),
};

export const bookingApi = {
  mine: (token: string) => api<Booking[]>('/bookings/me', {}, token),
  cancel: (token: string, id: string) =>
    api<{ id: string; status: string }>(`/bookings/${id}/cancel`, { method: 'POST' }, token),
};
