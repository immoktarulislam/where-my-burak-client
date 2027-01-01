'use client';

import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, UserRound } from 'lucide-react';
import Modal from '@/components/Modal';
import StatusBadge from '@/components/StatusBadge';
import { api, buildQuery, errorMessage } from '@/lib/api';
import { formatDateTime, normalizeId } from '@/lib/format';
import type { Driver, Paginated, User } from '@/lib/types';

interface DriverForm {
  mode: 'new' | 'existing';
  userId: string;
  name: string;
  email: string;
  password: string;
  phone: string;
  licenseNumber: string;
  licenseExpiry: string;
  employmentStatus: 'active' | 'on_leave' | 'inactive';
}

function defaultExpiry() {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

const initialForm: DriverForm = {
  mode: 'new',
  userId: '',
  name: '',
  email: '',
  password: '',
  phone: '',
  licenseNumber: '',
  licenseExpiry: defaultExpiry(),
  employmentStatus: 'active',
};

function driverUser(driver: Driver): { name: string; email: string; phone?: string; isActive?: boolean } {
  if (typeof driver.userId === 'string') return { name: driver.userId, email: '—' };
  return { name: driver.userId.name, email: driver.userId.email, phone: driver.userId.phone, isActive: driver.userId.isActive };
}

export default function AdminDriversPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Driver | null>(null);
  const [form, setForm] = useState<DriverForm>(initialForm);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const drivers = useQuery({
    queryKey: ['admin-drivers', term, statusFilter],
    queryFn: () => api<Paginated<Driver>>(`/drivers${buildQuery({ search: term, employmentStatus: statusFilter, limit: 100 })}`),
  });
  const driverUsers = useQuery({
    queryKey: ['admin-users', 'driver-role'],
    queryFn: () => api<Paginated<User>>('/admin/users?role=driver&limit=100'),
  });

  const availableUsers = useMemo(() => {
    const existing = new Set((drivers.data?.items || []).map((d) => normalizeId(d.userId)));
    return (driverUsers.data?.items || []).filter((u) => !existing.has(u.id));
  }, [driverUsers.data, drivers.data]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...initialForm, licenseExpiry: defaultExpiry() });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (driver: Driver) => {
    setEditing(driver);
    setForm({
      ...initialForm,
      phone: driver.phone || '',
      licenseNumber: driver.licenseNumber,
      licenseExpiry: new Date(driver.licenseExpiry).toISOString().slice(0, 10),
      employmentStatus: driver.employmentStatus,
      userId: normalizeId(driver.userId),
    });
    setFormError('');
    setModalOpen(true);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError('');
    if (!form.licenseNumber.trim()) {
      setFormError('License number is required.');
      return;
    }
    const expiry = new Date(`${form.licenseExpiry}T23:59:59`);
    if (Number.isNaN(expiry.getTime())) {
      setFormError('Enter a valid license expiry date.');
      return;
    }
    if (!editing && expiry.getTime() <= Date.now()) {
      setFormError('License expiry must be in the future.');
      return;
    }
    setBusy(true);
    try {
      if (editing) {
        await api(`/drivers/${editing._id}`, {
          method: 'PATCH',
          body: {
            licenseNumber: form.licenseNumber.trim(),
            licenseExpiry: expiry.toISOString(),
            phone: form.phone.trim() || undefined,
            employmentStatus: form.employmentStatus,
          },
        });
      } else {
        let userId = form.userId;
        if (form.mode === 'new') {
          const created = await api<User>('/admin/users', {
            method: 'POST',
            body: {
              name: form.name.trim(),
              email: form.email.trim(),
              password: form.password,
              role: 'driver',
              phone: form.phone.trim() || undefined,
            },
          });
          userId = created.id;
        }
        if (!userId) {
          setFormError('Select an existing driver-role user or create a new driver account.');
          setBusy(false);
          return;
        }
        await api('/drivers', {
          method: 'POST',
          body: {
            userId,
            licenseNumber: form.licenseNumber.trim(),
            licenseExpiry: expiry.toISOString(),
            phone: form.phone.trim() || undefined,
            employmentStatus: form.employmentStatus,
          },
        });
      }
      setModalOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-drivers'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
      ]);
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 style={{ fontSize: '1.7rem' }}>Drivers</h1>
          <p>Driver profiles, licenses and employment status. Driver accounts are created here too.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}><Plus size={16} /> Add driver</button>
      </div>

      <form
        className="filters"
        style={{ marginBottom: 0 }}
        onSubmit={(event) => {
          event.preventDefault();
          setTerm(search);
        }}
      >
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, email, phone or license…" aria-label="Search drivers" />
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter employment status">
          <option value="">All employment statuses</option>
          <option value="active">Active</option>
          <option value="on_leave">On leave</option>
          <option value="inactive">Inactive</option>
        </select>
        <button type="submit" className="btn btn-outline btn-sm">Search</button>
      </form>

      {drivers.isError && <div className="alert alert-error">{errorMessage(drivers.error)}</div>}
      {drivers.isLoading ? (
        <div className="center-box"><span className="spinner" /> Loading drivers…</div>
      ) : (drivers.data?.items.length || 0) === 0 ? (
        <div className="empty">No driver profiles found. Add a driver to assign trips.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Driver</th>
                <th>Contact</th>
                <th>License</th>
                <th>License expiry</th>
                <th>Employment</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {drivers.data?.items.map((driver) => {
                const u = driverUser(driver);
                return (
                  <tr key={driver._id}>
                    <td data-label="Driver">
                      <strong>{u.name}</strong>
                      <div className="muted small">{u.email}</div>
                    </td>
                    <td data-label="Contact">{driver.phone || u.phone || '—'}</td>
                    <td data-label="License" className="mono">{driver.licenseNumber}</td>
                    <td data-label="License expiry">{formatDateTime(driver.licenseExpiry)}</td>
                    <td data-label="Employment"><StatusBadge status={driver.employmentStatus} /></td>
                    <td data-label="Actions">
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => openEdit(driver)}>
                        <Pencil size={13} /> Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Edit driver' : 'Add driver'} onClose={() => setModalOpen(false)} wide>
        <form onSubmit={save}>
          {formError && <div className="alert alert-error" style={{ marginBottom: 12 }}>{formError}</div>}
          {!editing && (
            <div className="field" style={{ marginBottom: 14 }}>
              <label htmlFor="driver-mode">Account</label>
              <select id="driver-mode" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value as DriverForm['mode'] })}>
                <option value="new">Create a new driver account</option>
                <option value="existing">Use an existing driver-role user</option>
              </select>
              <span className="hint">New accounts receive role “driver” and can sign in to the Driver Console.</span>
            </div>
          )}
          {!editing && form.mode === 'new' && (
            <div className="form-grid" style={{ marginBottom: 14 }}>
              <div className="field">
                <label htmlFor="driver-name">Full name</label>
                <input id="driver-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Driver name" />
              </div>
              <div className="field">
                <label htmlFor="driver-email">Email</label>
                <input id="driver-email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="driver@example.com" />
              </div>
              <div className="field">
                <label htmlFor="driver-password">Temporary password (min 8)</label>
                <input id="driver-password" type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </div>
            </div>
          )}
          {!editing && form.mode === 'existing' && (
            <div className="field" style={{ marginBottom: 14 }}>
              <label htmlFor="driver-user">Driver-role user without a profile</label>
              <select id="driver-user" value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })}>
                <option value="">Select a user…</option>
                {availableUsers.map((u) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.email})</option>
                ))}
              </select>
              {availableUsers.length === 0 && <span className="hint">No eligible driver-role users found. Create a new driver account instead.</span>}
            </div>
          )}
          <div className="form-grid">
            <div className="field">
              <label htmlFor="driver-license">License number</label>
              <input id="driver-license" required value={form.licenseNumber} onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })} placeholder="WB-1234" />
            </div>
            <div className="field">
              <label htmlFor="driver-expiry">License expiry</label>
              <input id="driver-expiry" type="date" required value={form.licenseExpiry} onChange={(e) => setForm({ ...form, licenseExpiry: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="driver-phone">Phone</label>
              <input id="driver-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91…" />
            </div>
            <div className="field">
              <label htmlFor="driver-employment">Employment status</label>
              <select id="driver-employment" value={form.employmentStatus} onChange={(e) => setForm({ ...form, employmentStatus: e.target.value as DriverForm['employmentStatus'] })}>
                <option value="active">Active</option>
                <option value="on_leave">On leave</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <UserRound size={15} /> {busy ? 'Saving…' : editing ? 'Save changes' : 'Create driver'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
