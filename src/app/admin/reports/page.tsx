'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, BarChart3, CalendarClock, Clock, MapPinned, RefreshCw } from 'lucide-react';
import { api, buildQuery, errorMessage } from '@/lib/api';
import { timeAgo } from '@/lib/format';

interface ReportData {
  range: { from: string | null; to: string | null };
  totals: {
    trips: number;
    completedTrips: number;
    completionRate: number;
    avgTripDurationMinutes: number;
    locationPoints: number;
    unreadNotifications: number;
    buses: number;
    drivers: number;
    routes: number;
    users: number;
  };
  tripsByStatus: Array<{ status: string; count: number }>;
  incidentsByStatus: Array<{ status: string; count: number }>;
  daily: Array<{ date: string; total: number; completed: number; cancelled: number }>;
  generatedAt: string;
}

export default function AdminReportsPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [applied, setApplied] = useState({ from: '', to: '' });

  const reports = useQuery({
    queryKey: ['admin-reports', applied.from, applied.to],
    queryFn: () =>
      api<ReportData>(
        `/admin/reports${buildQuery({
          from: applied.from ? new Date(`${applied.from}T00:00:00`).toISOString() : undefined,
          to: applied.to ? new Date(`${applied.to}T23:59:59`).toISOString() : undefined,
        })}`,
      ),
  });

  const data = reports.data;

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 style={{ fontSize: '1.7rem' }}>Reports</h1>
          <p>Operational summary of trips, incidents and GPS history. Location history is retained for 30 days.</p>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => void reports.refetch()}><RefreshCw size={14} /> Refresh</button>
      </div>

      <form
        className="filters"
        style={{ marginBottom: 0 }}
        onSubmit={(event) => {
          event.preventDefault();
          setApplied({ from, to });
        }}
      >
        <div className="field" style={{ minWidth: 170 }}>
          <label htmlFor="report-from">From date</label>
          <input id="report-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="field" style={{ minWidth: 170 }}>
          <label htmlFor="report-to">To date</label>
          <input id="report-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-end' }}>Apply range</button>
        {(applied.from || applied.to) && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ alignSelf: 'flex-end' }}
            onClick={() => {
              setFrom('');
              setTo('');
              setApplied({ from: '', to: '' });
            }}
          >
            Clear range
          </button>
        )}
      </form>

      {reports.isError && <div className="alert alert-error">{errorMessage(reports.error)}</div>}
      {reports.isLoading || !data ? (
        <div className="center-box"><span className="spinner" /> Building report…</div>
      ) : (
        <>
          <div className="grid grid-4">
            <div className="stat-card">
              <span className="stat-icon"><CalendarClock size={19} /></span>
              <div className="stat-value">{data.totals.trips}</div>
              <div className="stat-label">Trips in range</div>
              <div className="muted small" style={{ marginTop: 3 }}>{data.totals.completedTrips} completed</div>
            </div>
            <div className="stat-card">
              <span className="stat-icon"><BarChart3 size={19} /></span>
              <div className="stat-value">{data.totals.completionRate}%</div>
              <div className="stat-label">Completion rate</div>
              <div className="muted small" style={{ marginTop: 3 }}>Completed ÷ all trips</div>
            </div>
            <div className="stat-card">
              <span className="stat-icon"><Clock size={19} /></span>
              <div className="stat-value">{data.totals.avgTripDurationMinutes} min</div>
              <div className="stat-label">Avg completed trip duration</div>
              <div className="muted small" style={{ marginTop: 3 }}>Started → ended</div>
            </div>
            <div className="stat-card">
              <span className="stat-icon"><MapPinned size={19} /></span>
              <div className="stat-value">{data.totals.locationPoints}</div>
              <div className="stat-label">Stored GPS points</div>
              <div className="muted small" style={{ marginTop: 3 }}>Retention: 30 days</div>
            </div>
          </div>

          <div className="grid grid-3">
            <div className="card">
              <div className="card-head"><h3>Trips by status</h3></div>
              <div className="card-body">
                {data.tripsByStatus.length === 0 ? (
                  <div className="muted small">No trips in this range.</div>
                ) : (
                  data.tripsByStatus.map((row) => {
                    const max = Math.max(...data.tripsByStatus.map((r) => r.count), 1);
                    return (
                      <div key={row.status} className="bar-row">
                        <span style={{ textTransform: 'capitalize' }}>{row.status}</span>
                        <div className="bar-track"><div className="bar-fill" style={{ width: `${(row.count / max) * 100}%` }} /></div>
                        <strong>{row.count}</strong>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
            <div className="card">
              <div className="card-head"><h3>Incidents by status</h3></div>
              <div className="card-body">
                {data.incidentsByStatus.length === 0 ? (
                  <div className="muted small">No incidents reported.</div>
                ) : (
                  data.incidentsByStatus.map((row) => {
                    const max = Math.max(...data.incidentsByStatus.map((r) => r.count), 1);
                    return (
                      <div key={row.status} className="bar-row">
                        <span style={{ textTransform: 'capitalize' }}>{row.status}</span>
                        <div className="bar-track"><div className="bar-fill" style={{ width: `${(row.count / max) * 100}%`, background: row.status === 'open' ? 'var(--danger)' : row.status === 'resolved' ? 'var(--success)' : 'var(--accent)' }} /></div>
                        <strong>{row.count}</strong>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
            <div className="card">
              <div className="card-head"><h3 className="sidebar-title-icon"><Activity size={15} /> Network snapshot</h3></div>
              <div className="card-body stack" style={{ gap: 9 }}>
                <div className="row-between small"><span className="muted">Users</span><strong>{data.totals.users}</strong></div>
                <div className="row-between small"><span className="muted">Buses</span><strong>{data.totals.buses}</strong></div>
                <div className="row-between small"><span className="muted">Drivers</span><strong>{data.totals.drivers}</strong></div>
                <div className="row-between small"><span className="muted">Routes</span><strong>{data.totals.routes}</strong></div>
                <div className="row-between small"><span className="muted">Unread notifications</span><strong>{data.totals.unreadNotifications}</strong></div>
                <div className="muted small" style={{ marginTop: 5 }}>Generated {timeAgo(data.generatedAt)}</div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <h3>Trips scheduled — last 7 days</h3>
              <span className="muted small">Total trips per day (all statuses)</span>
            </div>
            <div className="card-body">
              <div className="daily-chart">
                {data.daily.map((day) => {
                  const max = Math.max(...data.daily.map((d) => d.total), 1);
                  const heightPct = Math.max(3, (day.total / max) * 100);
                  return (
                    <div key={day.date} className="daily-col" title={`${day.date}: ${day.total} trips, ${day.completed} completed`}>
                      <strong style={{ color: 'var(--ink)' }}>{day.total}</strong>
                      <div className="daily-bar" style={{ height: `${heightPct}%` }} />
                      <span>{day.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
