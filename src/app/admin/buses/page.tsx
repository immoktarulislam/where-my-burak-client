'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BusFront, Pencil, Plus, Power } from 'lucide-react';
import Modal from '@/components/Modal';
import StatusBadge from '@/components/StatusBadge';
import { api, buildQuery, errorMessage } from '@/lib/api';
import type { Bus, Paginated } from '@/lib/types';

interface BusForm {
  busNumber: string;
  registrationNumber: string;
  busType: string;
  capacity: string;
  amenities: string;
  status: 'active' | 'maintenance' | 'inactive';
}

const emptyForm: BusForm = {
  busNumber: '',
  registrationNumber: '',
  busType: 'AC',
  capacity: '40',
  amenities: 'GPS',
  status: 'active',
};

export default function AdminBusesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [term, setTerm] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Bus | null>(null);
  const [form, setForm] = useState<BusForm>(emptyForm);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pageError, setPageError] = useState('');

  const buses = useQuery({
    queryKey: ['admin-buses', term, status],
    queryFn: () => api<Paginated<Bus>>(`/buses${buildQuery({ search: term, status, limit: 100 })}`),
  });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setModalOpen(true);
  };
  const openEdit = (bus: Bus) => {
    setEditing(bus);
    setForm({
      busNumber: bus.busNumber,
      registrationNumber: bus.registrationNumber,
      busType: bus.busType,
      capacity: String(bus.capacity),
      amenities: bus.amenities.join(', '),
      status: bus.status,
    });
    setFormError('');
    setModalOpen(true);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError('');
    const capacity = Number(form.capacity);
    if (!Number.isFinite(capacity) || capacity < 1) {
      setFormError('Capacity must be a positive number.');
      return;
    }
    setBusy(true);
    try {
      const body = {
        busNumber: form.busNumber.trim(),
        registrationNumber: form.registrationNumber.trim(),
        busType: form.busType.trim() || 'standard',
        capacity,
        amenities: form.amenities.split(',').map((a) => a.trim()).filter(Boolean),
        status: form.status,
      };
      if (editing) await api(`/buses/${editing._id}`, { method: 'PATCH', body });
      else await api('/buses', { method: 'POST', body });
      setModalOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-buses'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
      ]);
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (bus: Bus) => {
    setPageError('');
    const deactivating = bus.status !== 'inactive';
    if (deactivating && !window.confirm(`Deactivate ${bus.busNumber}? It cannot be assigned to new trips.`)) return;
    try {
      if (deactivating) await api(`/buses/${bus._id}`, { method: 'DELETE' });
      else await api(`/buses/${bus._id}`, { method: 'PATCH', body: { status: 'active' } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-buses'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
      ]);
    } catch (error) {
      setPageError(errorMessage(error));
    }
  };

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 style={{ fontSize: '1.7rem' }}>Buses</h1>
          <p>Manage the fleet: registration, capacity, amenities and availability.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}><Plus size={16} /> Add bus</button>
      </div>
      {pageError && <div className="alert alert-error">{pageError}</div>}
      <form
        className="filters"
        style={{ marginBottom: 0 }}
        onSubmit={(event) => {
          event.preventDefault();
          setTerm(search);
        }}
      >
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search bus number, registration or type…" aria-label="Search buses" />
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="maintenance">Maintenance</option>
          <option value="inactive">Inactive</option>
        </select>
        <button type="submit" className="btn btn-outline btn-sm">Search</button>
      </form>

      {buses.isError && <div className="alert alert-error">{errorMessage(buses.error)}</div>}
      {buses.isLoading ? (
        <div className="center-box"><span className="spinner" /> Loading buses…</div>
      ) : (buses.data?.items.length || 0) === 0 ? (
        <div className="empty">No buses found. Add your first bus to get started.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Bus</th>
                <th>Registration</th>
                <th>Type</th>
                <th>Capacity</th>
                <th>Amenities</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {buses.data?.items.map((bus) => (
                <tr key={bus._id}>
                  <td data-label="Bus"><strong>{bus.busNumber}</strong></td>
                  <td data-label="Registration" className="mono">{bus.registrationNumber}</td>
                  <td data-label="Type">{bus.busType}</td>
                  <td data-label="Capacity">{bus.capacity}</td>
                  <td data-label="Amenities">
                    <div className="pill-list">
                      {bus.amenities.length === 0 ? <span className="muted small">—</span> : bus.amenities.map((a) => <span key={a} className="pill">{a}</span>)}
                    </div>
                  </td>
                  <td data-label="Status"><StatusBadge status={bus.status} /></td>
                  <td data-label="Actions">
                    <div className="table-actions">
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => openEdit(bus)}><Pencil size={13} /> Edit</button>
                      <button type="button" className={`btn btn-sm ${bus.status === 'inactive' ? 'btn-primary' : 'btn-danger'}`} onClick={() => void toggleActive(bus)}>
                        <Power size={13} /> {bus.status === 'inactive' ? 'Reactivate' : 'Deactivate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} title={editing ? `Edit ${editing.busNumber}` : 'Add bus'} onClose={() => setModalOpen(false)}>
        <form onSubmit={save}>
          {formError && <div className="alert alert-error" style={{ marginBottom: 12 }}>{formError}</div>}
          <div className="form-grid">
            <div className="field">
              <label htmlFor="bus-number">Bus number</label>
              <input id="bus-number" required value={form.busNumber} onChange={(e) => setForm({ ...form, busNumber: e.target.value })} placeholder="BUS-104" />
            </div>
            <div className="field">
              <label htmlFor="bus-reg">Registration number</label>
              <input id="bus-reg" required value={form.registrationNumber} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })} placeholder="WB 11A 1104" />
            </div>
            <div className="field">
              <label htmlFor="bus-type">Bus type</label>
              <input id="bus-type" value={form.busType} onChange={(e) => setForm({ ...form, busType: e.target.value })} placeholder="AC / Non-AC" />
            </div>
            <div className="field">
              <label htmlFor="bus-capacity">Capacity</label>
              <input id="bus-capacity" type="number" min={1} max={200} required value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} />
            </div>
            <div className="field full">
              <label htmlFor="bus-amenities">Amenities (comma separated)</label>
              <input id="bus-amenities" value={form.amenities} onChange={(e) => setForm({ ...form, amenities: e.target.value })} placeholder="AC, WiFi, GPS" />
            </div>
            <div className="field full">
              <label htmlFor="bus-status">Status</label>
              <select id="bus-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as BusForm['status'] })}>
                <option value="active">Active</option>
                <option value="maintenance">Maintenance</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}><BusFront size={15} /> {busy ? 'Saving…' : editing ? 'Save changes' : 'Create bus'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
