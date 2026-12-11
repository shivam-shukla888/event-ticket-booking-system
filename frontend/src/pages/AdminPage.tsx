import { FormEvent, useCallback, useEffect, useState } from 'react';
import { EventItem, eventApi } from '../api/client';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { Modal } from '../components/Modal';
import { Toast } from '../components/Toast';
import { useAuth } from '../hooks/useAuth';

const blankForm = {
  code: '',
  name: '',
  venue: '',
  category: '',
  startsAt: '',
  ticketPrice: '',
  seatsAvailable: '',
};

function toLocalDateTimeInput(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function AdminPage() {
  const { token } = useAuth();
  const [items, setItems] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(blankForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const [seatTarget, setSeatTarget] = useState<EventItem | null>(null);
  const [seatCount, setSeatCount] = useState('1');
  const [seatError, setSeatError] = useState('');
  const [addingSeats, setAddingSeats] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setItems(await eventApi.list(token));
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Unable to load events.',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  function validateForm(): string | null {
    if (form.code.trim().length < 2) return 'Event code must be at least 2 characters.';
    if (form.name.trim().length < 2) return 'Event name must be at least 2 characters.';
    if (form.venue.trim().length < 2) return 'Venue must be at least 2 characters.';
    if (form.category.trim().length < 2) return 'Category must be at least 2 characters.';

    const startsAtDate = new Date(form.startsAt);
    if (!form.startsAt || Number.isNaN(startsAtDate.getTime())) {
      return 'Please enter a valid start date and time.';
    }

    const price = Number(form.ticketPrice);
    if (form.ticketPrice.trim() === '' || !Number.isFinite(price) || price < 0) {
      return 'Ticket price must be zero or greater.';
    }

    const seats = Number(form.seatsAvailable);
    if (form.seatsAvailable.trim() === '' || !Number.isInteger(seats) || seats < 0) {
      return 'Available seats must be a whole number of zero or more.';
    }

    return null;
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!token || saving) return;

    const validationError = validateForm();
    if (validationError) {
      setToast({ message: validationError, type: 'error' });
      return;
    }

    setSaving(true);
    setToast(null);
    const data = {
      code: form.code.trim(),
      name: form.name.trim(),
      venue: form.venue.trim(),
      category: form.category.trim(),
      startsAt: new Date(form.startsAt).toISOString(),
      ticketPrice: Number(form.ticketPrice),
      seatsAvailable: Number(form.seatsAvailable),
    };

    try {
      if (editing) {
        await eventApi.update(token, editing, data);
        setToast({ message: 'Event updated.', type: 'success' });
      } else {
        await eventApi.create(token, data);
        setToast({ message: 'Event created.', type: 'success' });
      }
      setForm(blankForm);
      setEditing(null);
      await load();
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : 'Unable to save event.',
        type: 'error',
      });
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!token || !deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await eventApi.remove(token, deleteTarget.id);
      if (editing === deleteTarget.id) {
        setEditing(null);
        setForm(blankForm);
      }
      setDeleteTarget(null);
      setToast({ message: 'Event deleted.', type: 'success' });
      await load();
    } catch (err) {
      setDeleteTarget(null);
      setToast({
        message: err instanceof Error ? err.message : 'Unable to delete event.',
        type: 'error',
      });
    } finally {
      setDeleting(false);
    }
  }

  async function confirmAddSeats(e: FormEvent) {
    e.preventDefault();
    if (!token || !seatTarget || addingSeats) return;

    const seats = Number(seatCount);
    if (seatCount.trim() === '' || !Number.isInteger(seats) || seats < 1) {
      setSeatError('Enter a whole number greater than zero.');
      return;
    }

    setAddingSeats(true);
    setSeatError('');
    try {
      await eventApi.addSeats(token, seatTarget.id, seats);
      setSeatTarget(null);
      setSeatCount('1');
      setToast({ message: `Added ${seats} seat(s) to ${seatTarget.name}.`, type: 'success' });
      await load();
    } catch (err) {
      setSeatError(err instanceof Error ? err.message : 'Unable to add seats.');
    } finally {
      setAddingSeats(false);
    }
  }

  function startEdit(item: EventItem) {
    setEditing(item.id);
    setToast(null);
    setForm({
      code: item.code,
      name: item.name,
      venue: item.venue,
      category: item.category,
      startsAt: toLocalDateTimeInput(item.startsAt),
      ticketPrice: String(item.ticketPrice),
      seatsAvailable: String(item.seatsAvailable),
    });
  }

  return (
    <section>
      <h1 className="text-3xl font-bold">Admin panel</h1>
      <p className="mb-7 mt-2 text-muted">Create events and manage ticket inventory.</p>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <form
          onSubmit={save}
          noValidate
          className="h-fit space-y-4 rounded-2xl border border-line bg-white p-5"
        >
          <h2 className="text-lg font-bold">{editing ? 'Update event' : 'Add an event'}</h2>
          {toast && <Toast message={toast.message} type={toast.type} />}

          <Input
            label="Event code"
            required
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
          />
          <Input
            label="Event name"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <Input
            label="Venue"
            required
            value={form.venue}
            onChange={(e) => setForm({ ...form, venue: e.target.value })}
          />
          <Input
            label="Category"
            required
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          />
          <Input
            label="Date and time"
            type="datetime-local"
            required
            value={form.startsAt}
            onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Ticket price"
              type="number"
              min="0"
              step="0.01"
              required
              value={form.ticketPrice}
              onChange={(e) => setForm({ ...form, ticketPrice: e.target.value })}
            />
            <Input
              label="Available seats"
              type="number"
              min="0"
              required
              value={form.seatsAvailable}
              onChange={(e) => setForm({ ...form, seatsAvailable: e.target.value })}
            />
          </div>

          <div className="flex gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create event'}
            </Button>
            {editing && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setEditing(null);
                  setForm(blankForm);
                }}
              >
                Discard
              </Button>
            )}
          </div>
        </form>

        <div className="space-y-3">
          <h2 className="text-lg font-bold">Upcoming events</h2>
          {loading ? (
            <p className="py-8 text-sm text-muted">Loading events…</p>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-white py-12 text-center text-sm text-muted">
              No upcoming events yet.
            </div>
          ) : (
            items.map((item) => (
              <div key={item.id} className="rounded-2xl border border-line bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold">{item.name}</h3>
                    <p className="text-sm text-muted">
                      {item.code} · {item.seatsAvailable} seats · ₹{item.ticketPrice.toFixed(2)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => startEdit(item)}>
                      Edit
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setSeatTarget(item);
                        setSeatCount('1');
                        setSeatError('');
                      }}
                    >
                      Add seats
                    </Button>
                    <Button variant="danger" onClick={() => setDeleteTarget(item)}>
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {seatTarget && (
        <Modal
          title={`Add seats — ${seatTarget.name}`}
          onClose={() => {
            if (!addingSeats) setSeatTarget(null);
          }}
        >
          <form onSubmit={confirmAddSeats} noValidate className="space-y-4">
            <Input
              label="Seats to add"
              type="number"
              min={1}
              step={1}
              value={seatCount}
              error={seatError}
              onChange={(e) => {
                setSeatCount(e.target.value);
                if (seatError) setSeatError('');
              }}
            />
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                disabled={addingSeats}
                onClick={() => setSeatTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={addingSeats}>
                {addingSeats ? 'Adding…' : 'Confirm seats'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {deleteTarget && (
        <Modal
          title="Delete event"
          onClose={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        >
          <p className="text-sm text-muted">
            Delete <strong>{deleteTarget.name}</strong> ({deleteTarget.code})? This cannot be
            undone.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
            >
              Keep event
            </Button>
            <Button
              variant="danger"
              disabled={deleting}
              onClick={() => void confirmDelete()}
            >
              {deleting ? 'Deleting…' : 'Confirm delete'}
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
