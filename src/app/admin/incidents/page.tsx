'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import StatusBadge from '@/components/StatusBadge';
import { api, buildQuery, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { IncidentItem } from '@/lib/types';

export default function AdminIncidentsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [pageError, setPageError] = useState('');

  const incidents = useQuery({
    queryKey: ['admin-incidents', statusFilter],
    queryFn: () => api<{ items: IncidentItem[] }>(`/incidents${buildQuery({ status: statusFilter })}`),
  });

  const updateStatus = async (id: string, status: string) => {
    setPageError('');
    try {
      await api(`/incidents/${id}/status`, { method: 'PATCH', body: { status } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-incidents'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
      ]);
    } catch (error) {
      setPageError(errorMessage(error));
    }
  };

  const items = incidents.data?.items || [];
  const countByStatus = (status: string) => items.filter((i) => i.status === status).length;

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 style={{ fontSize: '1.7rem' }}>Incidents</h1>
          <p>Driver-reported traffic, breakdown, safety and security issues.</p>
        </div>
        <div className="row">
          <span className="badge badge-danger">{countByStatus('open')} open</span>
          <span className="badge badge-warn">{countByStatus('acknowledged')} acknowledged</span>
          <span className="badge badge-success">{countByStatus('resolved')} resolved</span>
        </div>
      </div>
      {pageError && <div className="alert alert-error">{pageError}</div>}

      <div className="filters" style={{ marginBottom: 0 }}>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter incidents by status">
          <option value="">All statuses</option>
          <option value="open">Open</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="resolved">Resolved</option>
        </select>
      </div>

      {incidents.isError && <div className="alert alert-error">{errorMessage(incidents.error)}</div>}
      {incidents.isLoading ? (
        <div className="center-box"><span className="spinner" /> Loading incidents…</div>
      ) : items.length === 0 ? (
        <div className="empty"><AlertTriangle size={20} style={{ verticalAlign: 'middle' }} /> No incident reports for this filter.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Type</th>
                <th>Description</th>
                <th>Trip</th>
                <th>Reported</th>
                <th>Status</th>
                <th>Update status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((incident) => (
                <tr key={incident._id}>
                  <td data-label="Type"><strong style={{ textTransform: 'capitalize' }}>{incident.type}</strong></td>
                  <td data-label="Description" style={{ maxWidth: 360 }}>{incident.description}</td>
                  <td data-label="Trip" className="small">
                    {typeof incident.tripId === 'object' && incident.tripId ? (
                      <>
                        <span className="mono">…{incident.tripId._id.slice(-6)}</span>
                        {incident.tripId.status && <div className="muted">{incident.tripId.status}</div>}
                      </>
                    ) : (
                      <span className="mono">…{String(incident.tripId).slice(-6)}</span>
                    )}
                  </td>
                  <td data-label="Reported" className="small">{formatDateTime(incident.createdAt)}</td>
                  <td data-label="Status"><StatusBadge status={incident.status} /></td>
                  <td data-label="Update status">
                    <select
                      className="input"
                      style={{ padding: '6px 8px', fontSize: '0.8rem', minWidth: 130 }}
                      value={incident.status}
                      onChange={(e) => void updateStatus(incident._id, e.target.value)}
                      aria-label={`Update status for incident ${incident._id}`}
                    >
                      <option value="open">Open</option>
                      <option value="acknowledged">Acknowledged</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
