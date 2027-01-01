'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Pencil, Plus, XCircle } from 'lucide-react';
import Modal from '@/components/Modal';
import StatusBadge from '@/components/StatusBadge';
import { api, buildQuery, errorMessage } from '@/lib/api';
import { formatDateTime, formatTime, toLocalInput } from '@/lib/format';
import type { Bus, BusRoute, Driver, Paginated, Trip } from '@/lib/types';

interface TripForm {
  busId: string;
  driverId: string;
  routeId: string;
  scheduledStartAt: string;
}

function defaultStart() {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0);
  return toLocalInput(d);
}

function driverName(driver: Driver): string {
  if (typeof driver.userId === 'string') return driver.userId;
  return driver.userId.name || driver.userId.email;
}

export default function AdminTripsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Trip | null>(null);
  const [form, setForm] = useState<TripForm>({ busId: '', driverId: '', routeId: '', scheduledStartAt: defaultStart() });
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pageError, setPageError] = useState('');

  const trips = useQuery({
    queryKey: ['admin-trips', statusFilter],
    queryFn: () => api<Paginated<Trip>>(`/trips${buildQuery({ status: statusFilter, limit: 100 })}`),
  });
  const buses = useQuery({ queryKey: ['admin-buses', 'active-options'], queryFn: () => api<Paginated<Bus>>('/buses?status=active&limit=100') });
  const drivers = useQuery({ queryKey: ['admin-drivers', 'active-options'], queryFn: () => api<Paginated<Driver>>('/drivers?employmentStatus=active&limit=100') });
  const routes = useQuery({ queryKey: ['admin-routes', 'active-options'], queryFn: () => api<Paginated<BusRoute>>('/routes?isActive=true&limit=100') });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin-trips'] }),
      queryClient.invalidateQueries({ queryKey: ['live-trips'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
    ]);
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ busId: '', driverId: '', routeId: '', scheduledStartAt: defaultStart() });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (trip: Trip) => {
    setEditing(trip);
    setForm({
      busId: trip.bus?.id || '',
      driverId: trip.driver?.id || '',
      routeId: trip.route?.id || '',
      scheduledStartAt: toLocalInput(new Date(trip.scheduledStartAt)),
    });
    setFormError('');
    setModalOpen(true);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError('');
    if (!form.busId || !form.driverId || !form.routeId) {
      setFormError('Select an active bus, active driver and active route.');
      return;
    }
    const when = new Date(form.scheduledStartAt);
    if (Number.isNaN(when.getTime())) {
      setFormError('Enter a valid scheduled start time.');
      return;
    }
    setBusy(true);
    try {
      const body = {
        busId: form.busId,
        driverId: form.driverId,
        routeId: form.routeId,
        scheduledStartAt: when.toISOString(),
      };
      if (editing) await api(`/trips/${editing.id}`, { method: 'PATCH', body });
      else await api('/trips', { method: 'POST', body });
      setModalOpen(false);
      await refresh();
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const cancelTrip = async (trip: Trip) => {
    setPageError('');
    if (!window.confirm('Cancel this scheduled trip?')) return;
    try {
      await api(`/trips/${trip.id}/cancel`, { method: 'POST' });
      await refresh();
    } catch (error) {
      setPageError(errorMessage(error));
    }
  };

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 style={{ fontSize: '1.7rem' }}>Trips &amp; assignments</h1>
          <p>Assign an active bus and driver to a route. The assigned driver starts and ends the trip from the Driver Console.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}><Plus size={16} /> Schedule trip</button>
      </div>
      {pageError && <div className="alert alert-error">{pageError}</div>}
      <div className="alert alert-info small">
        Start/end is restricted to the assigned driver by the backend. Creating a trip never requires the driver’s personal info on public pages.
      </div>

      <div className="filters" style={{ marginBottom: 0 }}>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter trips by status">
          <option value="">All statuses</option>
          <option value="scheduled">Scheduled</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {trips.isError && <div className="alert alert-error">{errorMessage(trips.error)}</div>}
      {trips.isLoading ? (
        <div className="center-box"><span className="spinner" /> Loading trips…</div>
      ) : (trips.data?.items.length || 0) === 0 ? (
        <div className="empty">No trips found for this filter. Schedule a trip to assign a bus and driver.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Route</th>
                <th>Bus</th>
                <th>Driver</th>
                <th>Scheduled start</th>
                <th>Started / Ended</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {trips.data?.items.map((trip) => (
                <tr key={trip.id}>
                  <td data-label="Route"><strong>{trip.route?.routeNumber}</strong> · {trip.route?.routeName}</td>
                  <td data-label="Bus">{trip.bus?.busNumber}</td>
                  <td data-label="Driver">
                    {trip.driver?.name || '—'}
                    {trip.driver?.email && <div className="muted small">{trip.driver.email}</div>}
                  </td>
                  <td data-label="Scheduled start">{formatDateTime(trip.scheduledStartAt)}</td>
                  <td data-label="Started / Ended" className="small">
                    {trip.startedAt ? formatTime(trip.startedAt) : '—'} / {trip.endedAt ? formatTime(trip.endedAt) : '—'}
                  </td>
                  <td data-label="Status"><StatusBadge status={trip.status} /></td>
                  <td data-label="Actions">
                    {trip.status === 'scheduled' ? (
                      <div className="table-actions">
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => openEdit(trip)}><Pencil size={13} /> Edit</button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => void cancelTrip(trip)}><XCircle size={13} /> Cancel</button>
                      </div>
                    ) : trip.status === 'active' ? (
                      <span className="muted small">Live · driver controls trip</span>
                    ) : (
                      <span className="muted small">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Edit scheduled trip' : 'Schedule trip'} onClose={() => setModalOpen(false)}>
        <form onSubmit={save}>
          {formError && <div className="alert alert-error" style={{ marginBottom: 12 }}>{formError}</div>}
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="trip-route">Route</label>
              <select id="trip-route" required value={form.routeId} onChange={(e) => setForm({ ...form, routeId: e.target.value })}>
                <option value="">Select an active route…</option>
                {(routes.data?.items || []).map((route) => (
                  <option key={route._id || route.id} value={route._id || route.id}>{route.routeNumber} — {route.routeName}</option>
                ))}
              </select>
            </div>
            <div className="field full">
              <label htmlFor="trip-bus">Bus</label>
              <select id="trip-bus" required value={form.busId} onChange={(e) => setForm({ ...form, busId: e.target.value })}>
                <option value="">Select an active bus…</option>
                {(buses.data?.items || []).map((bus) => (
                  <option key={bus._id} value={bus._id}>{bus.busNumber} · {bus.registrationNumber} ({bus.capacity} seats)</option>
                ))}
              </select>
            </div>
            <div className="field full">
              <label htmlFor="trip-driver">Driver</label>
              <select id="trip-driver" required value={form.driverId} onChange={(e) => setForm({ ...form, driverId: e.target.value })}>
                <option value="">Select an active driver…</option>
                {(drivers.data?.items || []).map((driver) => (
                  <option key={driver._id} value={driver._id}>{driverName(driver)} · {driver.licenseNumber}</option>
                ))}
              </select>
            </div>
            <div className="field full">
              <label htmlFor="trip-start">Scheduled start (local time)</label>
              <input id="trip-start" type="datetime-local" required value={form.scheduledStartAt} onChange={(e) => setForm({ ...form, scheduledStartAt: e.target.value })} />
              <span className="hint">The backend blocks buses/drivers that are active or scheduled within 2 hours of this time.</span>
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <CalendarClock size={15} /> {busy ? 'Saving…' : editing ? 'Save changes' : 'Schedule trip'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
