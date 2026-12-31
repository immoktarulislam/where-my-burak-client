'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, MapPin, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import Modal from '@/components/Modal';
import StatusBadge from '@/components/StatusBadge';
import { api, buildQuery, errorMessage } from '@/lib/api';
import type { BusRoute, Paginated } from '@/lib/types';

interface StopRow {
  name: string;
  lng: string;
  lat: string;
}

interface RouteForm {
  routeNumber: string;
  routeName: string;
  startPoint: string;
  endPoint: string;
  isActive: boolean;
  stops: StopRow[];
}

const emptyRow: StopRow = { name: '', lng: '90.40', lat: '23.76' };
const emptyForm: RouteForm = {
  routeNumber: '',
  routeName: '',
  startPoint: '',
  endPoint: '',
  isActive: true,
  stops: [{ ...emptyRow, name: '' }, { ...emptyRow, name: '' }],
};

export default function AdminRoutesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BusRoute | null>(null);
  const [form, setForm] = useState<RouteForm>(emptyForm);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pageError, setPageError] = useState('');

  const routes = useQuery({
    queryKey: ['admin-routes', term],
    queryFn: () => api<Paginated<BusRoute>>(`/routes${buildQuery({ search: term, limit: 100 })}`),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm, stops: [{ ...emptyRow, name: '' }, { ...emptyRow, name: '' }] });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (route: BusRoute) => {
    setEditing(route);
    setForm({
      routeNumber: route.routeNumber,
      routeName: route.routeName,
      startPoint: route.startPoint,
      endPoint: route.endPoint,
      isActive: route.isActive,
      stops: route.stops.map((s) => ({
        name: s.name,
        lng: String(s.location.coordinates[0]),
        lat: String(s.location.coordinates[1]),
      })),
    });
    setFormError('');
    setModalOpen(true);
  };

  const updateStop = (index: number, patch: Partial<StopRow>) => {
    setForm((prev) => ({ ...prev, stops: prev.stops.map((row, i) => (i === index ? { ...row, ...patch } : row)) }));
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError('');
    if (form.stops.length < 2) {
      setFormError('At least two stops are required.');
      return;
    }
    const stops = [];
    for (let i = 0; i < form.stops.length; i += 1) {
      const row = form.stops[i];
      const lng = Number(row.lng);
      const lat = Number(row.lat);
      if (!row.name.trim()) {
        setFormError(`Stop ${i + 1} needs a name.`);
        return;
      }
      if (!Number.isFinite(lng) || lng < -180 || lng > 180 || !Number.isFinite(lat) || lat < -90 || lat > 90) {
        setFormError(`Stop ${i + 1} has invalid coordinates. Longitude must be -180..180 and latitude -90..90.`);
        return;
      }
      stops.push({ name: row.name.trim(), sequence: i + 1, lng, lat });
    }
    setBusy(true);
    try {
      const body = {
        routeNumber: form.routeNumber.trim(),
        routeName: form.routeName.trim(),
        startPoint: form.startPoint.trim(),
        endPoint: form.endPoint.trim(),
        isActive: form.isActive,
        stops,
      };
      if (editing) {
        const id = editing._id || editing.id;
        await api(`/routes/${id}`, { method: 'PATCH', body });
      } else {
        await api('/routes', { method: 'POST', body });
      }
      setModalOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-routes'] }),
        queryClient.invalidateQueries({ queryKey: ['routes'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
      ]);
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (route: BusRoute) => {
    setPageError('');
    const id = route._id || route.id || '';
    const deactivating = route.isActive;
    if (deactivating && !window.confirm(`Deactivate ${route.routeNumber}? It cannot be assigned to new trips.`)) return;
    try {
      if (deactivating) await api(`/routes/${id}`, { method: 'DELETE' });
      else await api(`/routes/${id}`, { method: 'PATCH', body: { isActive: true } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-routes'] }),
        queryClient.invalidateQueries({ queryKey: ['routes'] }),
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
          <h1 style={{ fontSize: '1.7rem' }}>Routes &amp; stops</h1>
          <p>Define route geometry and ordered stops with GeoJSON coordinates (longitude, latitude).</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}><Plus size={16} /> Add route</button>
      </div>
      {pageError && <div className="alert alert-error">{pageError}</div>}

      <form className="filters" style={{ marginBottom: 0 }} onSubmit={(e) => { e.preventDefault(); setTerm(search); }}>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search route number, name or stop…" aria-label="Search routes" />
        <button type="submit" className="btn btn-outline btn-sm">Search</button>
      </form>

      {routes.isError && <div className="alert alert-error">{errorMessage(routes.error)}</div>}
      {routes.isLoading ? (
        <div className="center-box"><span className="spinner" /> Loading routes…</div>
      ) : (routes.data?.items.length || 0) === 0 ? (
        <div className="empty">No routes found. Create a route with at least two stops.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Route</th>
                <th>Start → End</th>
                <th>Stops</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {routes.data?.items.map((route) => {
                const id = route._id || route.id || '';
                return (
                  <tr key={id}>
                    <td>
                      <strong><span className="route-number" style={{ marginRight: 7 }}>{route.routeNumber}</span>{route.routeName}</strong>
                    </td>
                    <td>{route.startPoint} → {route.endPoint}</td>
                    <td>
                      <div className="pill-list">
                        {route.stops.slice(0, 4).map((s) => <span key={s.sequence} className="pill">{s.sequence}. {s.name}</span>)}
                        {route.stops.length > 4 && <span className="pill">+{route.stops.length - 4}</span>}
                      </div>
                    </td>
                    <td>{route.isActive ? <StatusBadge status="active" label="Active" /> : <StatusBadge status="inactive" />}</td>
                    <td>
                      <div className="table-actions">
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => openEdit(route)}><Pencil size={13} /> Edit</button>
                        <Link href={`/routes/${id}`} className="btn btn-ghost btn-sm"><ExternalLink size={13} /> View</Link>
                        <button type="button" className={`btn btn-sm ${route.isActive ? 'btn-danger' : 'btn-primary'}`} onClick={() => void toggleActive(route)}>
                          <Power size={13} /> {route.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} title={editing ? `Edit ${editing.routeNumber}` : 'Add route'} onClose={() => setModalOpen(false)} wide>
        <form onSubmit={save}>
          {formError && <div className="alert alert-error" style={{ marginBottom: 12 }}>{formError}</div>}
          <div className="form-grid">
            <div className="field">
              <label htmlFor="route-number">Route number</label>
              <input id="route-number" required value={form.routeNumber} onChange={(e) => setForm({ ...form, routeNumber: e.target.value })} placeholder="R3" />
            </div>
            <div className="field">
              <label htmlFor="route-name">Route name</label>
              <input id="route-name" required value={form.routeName} onChange={(e) => setForm({ ...form, routeName: e.target.value })} placeholder="Mirpur - Motijheel" />
            </div>
            <div className="field">
              <label htmlFor="route-start">Start point</label>
              <input id="route-start" required value={form.startPoint} onChange={(e) => setForm({ ...form, startPoint: e.target.value })} placeholder="Mirpur 10" />
            </div>
            <div className="field">
              <label htmlFor="route-end">End point</label>
              <input id="route-end" required value={form.endPoint} onChange={(e) => setForm({ ...form, endPoint: e.target.value })} placeholder="Motijheel" />
            </div>
          </div>

          <div className="row-between" style={{ margin: '16px 0 8px' }}>
            <strong className="small"><MapPin size={13} style={{ verticalAlign: '-2px' }} /> Stops (in order)</strong>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setForm((prev) => ({ ...prev, stops: [...prev.stops, { ...emptyRow, name: '' }] }))}
            >
              <Plus size={13} /> Add stop
            </button>
          </div>
          <div className="stack" style={{ gap: 8 }}>
            {form.stops.map((row, index) => (
              <div key={index} className="row" style={{ alignItems: 'flex-end', flexWrap: 'nowrap' }}>
                <div className="field" style={{ flex: 2, minWidth: 110 }}>
                  <label htmlFor={`stop-name-${index}`}>Stop {index + 1} name</label>
                  <input id={`stop-name-${index}`} required value={row.name} onChange={(e) => updateStop(index, { name: e.target.value })} placeholder="Stop name" />
                </div>
                <div className="field" style={{ flex: 1, minWidth: 85 }}>
                  <label htmlFor={`stop-lng-${index}`}>Longitude</label>
                  <input id={`stop-lng-${index}`} required inputMode="decimal" value={row.lng} onChange={(e) => updateStop(index, { lng: e.target.value })} />
                </div>
                <div className="field" style={{ flex: 1, minWidth: 85 }}>
                  <label htmlFor={`stop-lat-${index}`}>Latitude</label>
                  <input id={`stop-lat-${index}`} required inputMode="decimal" value={row.lat} onChange={(e) => updateStop(index, { lat: e.target.value })} />
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  title="Remove stop"
                  disabled={form.stops.length <= 2}
                  onClick={() => setForm((prev) => ({ ...prev, stops: prev.stops.filter((_, i) => i !== index) }))}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
          <p className="muted small" style={{ marginTop: 8 }}>
            Route path is generated automatically by connecting stops in order when coordinates are saved. Coordinates use [longitude, latitude].
          </p>
          <label className="row small" style={{ marginTop: 10, fontWeight: 600 }}>
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Route is active / published
          </label>

          <div className="form-actions">
            <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save route' : 'Create route'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
