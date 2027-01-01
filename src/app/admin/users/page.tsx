'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { History, Plus, Power, UserPlus } from 'lucide-react';
import Modal from '@/components/Modal';
import StatusBadge from '@/components/StatusBadge';
import { api, buildQuery, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatDateTime, roleLabel } from '@/lib/format';
import type { Paginated, Role, User } from '@/lib/types';

interface UserForm {
  name: string;
  email: string;
  password: string;
  role: Role;
  phone: string;
}

const emptyForm: UserForm = { name: '', email: '', password: '', role: 'passenger', phone: '' };

interface AuditRow {
  _id: string;
  action: string;
  entity?: string;
  createdAt: string;
  actorId?: { name?: string; email?: string; role?: string } | string | null;
  meta?: Record<string, unknown>;
}

export default function AdminUsersPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isSuper = user?.role === 'super_admin';
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<UserForm>(emptyForm);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pageError, setPageError] = useState('');
  const [notice, setNotice] = useState('');

  const users = useQuery({
    queryKey: ['admin-users', term, roleFilter],
    queryFn: () => api<Paginated<User>>(`/admin/users${buildQuery({ search: term, role: roleFilter, limit: 100 })}`),
  });
  const auditLogs = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () => api<Paginated<AuditRow>>('/admin/audit-logs?limit=12'),
    enabled: isSuper,
  });

  const openCreate = () => {
    setForm(emptyForm);
    setFormError('');
    setModalOpen(true);
  };

  const createUser = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError('');
    if (form.password.length < 8) {
      setFormError('Password must be at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      await api('/admin/users', {
        method: 'POST',
        body: {
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          role: form.role,
          phone: form.phone.trim() || undefined,
        },
      });
      setModalOpen(false);
      setNotice(`User ${form.email.trim()} created.`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] }),
      ]);
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async (target: User) => {
    setPageError('');
    setNotice('');
    const deactivating = target.isActive;
    if (deactivating && !window.confirm(`Deactivate ${target.name} (${target.email})? They will no longer be able to sign in.`)) return;
    try {
      await api(`/admin/users/${target.id}/status`, { method: 'PATCH', body: { isActive: !target.isActive } });
      setNotice(`${target.name} is now ${!target.isActive ? 'active' : 'inactive'}.`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] }),
      ]);
    } catch (error) {
      setPageError(errorMessage(error));
    }
  };

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 style={{ fontSize: '1.7rem' }}>Users</h1>
          <p>Staff and passenger accounts. Only a Super Admin can activate or deactivate an account.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}><Plus size={16} /> Create user</button>
      </div>
      {pageError && <div className="alert alert-error">{pageError}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <form className="filters" style={{ marginBottom: 0 }} onSubmit={(e) => { e.preventDefault(); setTerm(search); }}>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, email or phone…" aria-label="Search users" />
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Filter by role">
          <option value="">All roles</option>
          <option value="super_admin">Super Admin</option>
          <option value="dispatcher">Dispatcher</option>
          <option value="driver">Driver</option>
          <option value="passenger">Passenger</option>
        </select>
        <button type="submit" className="btn btn-outline btn-sm">Search</button>
      </form>

      {users.isError && <div className="alert alert-error">{errorMessage(users.error)}</div>}
      {users.isLoading ? (
        <div className="center-box"><span className="spinner" /> Loading users…</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Phone</th>
                <th>Status</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {(users.data?.items || []).map((item) => {
                const isSelf = item.id === user?.id;
                return (
                  <tr key={item.id}>
                    <td data-label="Name"><strong>{item.name}</strong>{isSelf ? <span className="badge badge-info" style={{ marginLeft: 6 }}>You</span> : null}</td>
                    <td data-label="Email">{item.email}</td>
                    <td data-label="Role"><span className="pill">{roleLabel(item.role)}</span></td>
                    <td data-label="Phone">{item.phone || '—'}</td>
                    <td data-label="Status"><StatusBadge status={item.isActive ? 'active' : 'inactive'} label={item.isActive ? 'Active' : 'Inactive'} /></td>
                    <td data-label="Created" className="small">{formatDateTime(item.createdAt)}</td>
                    <td data-label="Actions">
                      <button
                        type="button"
                        className={`btn btn-sm ${item.isActive ? 'btn-danger' : 'btn-primary'}`}
                        disabled={!isSuper || isSelf}
                        title={!isSuper ? 'Super Admin only' : isSelf ? 'You cannot deactivate your own account' : ''}
                        onClick={() => void toggleStatus(item)}
                      >
                        <Power size={13} /> {item.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {isSuper && (
        <div className="card">
          <div className="card-head">
            <h3 className="sidebar-title-icon"><History size={16} /> Recent audit logs</h3>
            <span className="badge badge-muted">{auditLogs.data?.total ?? 0}</span>
          </div>
          <div className="table-wrap" style={{ border: 0, boxShadow: 'none', borderRadius: 0 }}>
            <table>
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Entity</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {(auditLogs.data?.items || []).map((row) => (
                  <tr key={row._id}>
                    <td data-label="Action" className="mono small">{row.action}</td>
                    <td data-label="Actor" className="small">{row.actorId && typeof row.actorId === 'object' ? `${row.actorId.name || '—'} (${roleLabel(row.actorId.role)})` : '—'}</td>
                    <td data-label="Entity" className="small">{row.entity || '—'}</td>
                    <td data-label="When" className="small">{formatDateTime(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} title="Create user" onClose={() => setModalOpen(false)}>
        <form onSubmit={createUser}>
          {formError && <div className="alert alert-error" style={{ marginBottom: 12 }}>{formError}</div>}
          <div className="form-grid">
            <div className="field">
              <label htmlFor="new-user-name">Full name</label>
              <input id="new-user-name" required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="new-user-email">Email</label>
              <input id="new-user-email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="new-user-password">Password (min 8)</label>
              <input id="new-user-password" type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="new-user-role">Role</label>
              <select id="new-user-role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                <option value="passenger">Passenger</option>
                <option value="driver">Driver</option>
                <option value="dispatcher" disabled={!isSuper}>Dispatcher (Super Admin only)</option>
                <option value="super_admin" disabled={!isSuper}>Super Admin (Super Admin only)</option>
              </select>
              <span className="hint">Drivers still need a driver profile (license) on the Drivers page.</span>
            </div>
            <div className="field full">
              <label htmlFor="new-user-phone">Phone (optional)</label>
              <input id="new-user-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}><UserPlus size={15} /> {busy ? 'Creating…' : 'Create user'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
