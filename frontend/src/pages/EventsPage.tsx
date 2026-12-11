import { FormEvent, useState } from 'react';
import { EventItem, eventApi } from '../api/client';
import { BookingModal } from '../components/BookingModal';
import { Button } from '../components/Button';
import { EventCard } from '../components/EventCard';
import { Input } from '../components/Input';
import { Toast } from '../components/Toast';
import { useAuth } from '../hooks/useAuth';
import { useEvents } from '../hooks/useEvents';

const emptyQuery = {
  name: '',
  venue: '',
  category: '',
  dateFrom: '',
  dateTo: '',
  minPrice: '',
  maxPrice: '',
};

export function EventsPage() {
  const { token } = useAuth();
  const { events, loading, error, refresh } = useEvents(token);
  const [selected, setSelected] = useState<EventItem | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [query, setQuery] = useState(emptyQuery);

  async function search(e: FormEvent) {
    e.preventDefault();
    setToast(null);

    if (query.dateFrom && query.dateTo && query.dateFrom > query.dateTo) {
      setToast({ message: 'The "To" date must be on or after the "From" date.', type: 'error' });
      return;
    }

    if (
      query.minPrice &&
      query.maxPrice &&
      Number(query.minPrice) > Number(query.maxPrice)
    ) {
      setToast({
        message: 'Maximum price must be greater than or equal to minimum price.',
        type: 'error',
      });
      return;
    }

    const entries = Object.entries(query)
      .filter(([, value]) => value.trim() !== '')
      .map(([key, value]) => {
        if (key === 'dateFrom') {
          return [key, new Date(`${value}T00:00:00`).toISOString()];
        }
        if (key === 'dateTo') {
          return [key, new Date(`${value}T23:59:59.999`).toISOString()];
        }
        return [key, value.trim()];
      });

    await refresh(new URLSearchParams(entries));
  }

  async function handleConfirmBooking(count: number) {
    if (!token || !selected) return;

    try {
      await eventApi.book(token, selected.id, count);
      setToast({ message: 'Your tickets are confirmed.', type: 'success' });
      setSelected(null);
      await refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete booking.';
      setToast({ message: `Booking failed: ${msg}`, type: 'error' });
      throw err;
    }
  }

  return (
    <section>
      <div className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-widest text-brand">Discover</p>
        <h1 className="mt-2 text-3xl font-bold">Find your next event</h1>
        <p className="mt-2 text-muted">
          Live music, big ideas and unforgettable experiences.
        </p>
      </div>

      <form
        onSubmit={search}
        className="mb-7 grid gap-3 rounded-2xl border border-line bg-white p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Input
          label="Event name"
          value={query.name}
          onChange={(e) => setQuery({ ...query, name: e.target.value })}
        />
        <Input
          label="Venue"
          value={query.venue}
          onChange={(e) => setQuery({ ...query, venue: e.target.value })}
        />
        <Input
          label="Category"
          value={query.category}
          onChange={(e) => setQuery({ ...query, category: e.target.value })}
        />
        <Input
          label="Minimum price"
          type="number"
          min="0"
          value={query.minPrice}
          onChange={(e) => setQuery({ ...query, minPrice: e.target.value })}
        />
        <Input
          label="Maximum price"
          type="number"
          min="0"
          value={query.maxPrice}
          onChange={(e) => setQuery({ ...query, maxPrice: e.target.value })}
        />
        <Input
          label="From"
          type="date"
          value={query.dateFrom}
          onChange={(e) => setQuery({ ...query, dateFrom: e.target.value })}
        />
        <Input
          label="To"
          type="date"
          value={query.dateTo}
          onChange={(e) => setQuery({ ...query, dateTo: e.target.value })}
        />
        <div className="flex items-end gap-2">
          <Button type="submit">Apply filters</Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setQuery(emptyQuery);
              setToast(null);
              void refresh();
            }}
          >
            Reset
          </Button>
        </div>
      </form>

      {toast && <Toast message={toast.message} type={toast.type} />}
      {error && <Toast message={error} type="error" />}

      {loading ? (
        <p className="py-16 text-center text-muted">Loading events…</p>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white py-16 text-center">
          <h2 className="font-semibold">No events found</h2>
          <p className="mt-1 text-sm text-muted">
            Try changing your filters or check back soon.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {events.map((event) => (
            <EventCard key={event.id} event={event} onBook={(item) => setSelected(item)} />
          ))}
        </div>
      )}

      {selected && (
        <BookingModal
          event={selected}
          onClose={() => setSelected(null)}
          onConfirm={handleConfirmBooking}
        />
      )}
    </section>
  );
}
