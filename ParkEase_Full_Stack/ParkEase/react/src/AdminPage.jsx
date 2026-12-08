import React, { useCallback, useEffect, useMemo, useState } from 'react';
import seedSpots from '../../public/data/parkingLotSeed.json';
import { api } from './api.js';
import { formatSlot } from './helpers.js';
import { Countdown, formatDateTime, ProtectedPhoto } from './Shared.jsx';

const LEVELS = [1, 2, 3];

export default function AdminPage({ now, notify }) {
  const [bookings, setBookings] = useState([]);
  const [levelFilter, setLevelFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setBookings(await api('/bookings'));
  }, []);

  useEffect(() => {
    let active = true;
    refresh()
      .catch((error) => notify(error.message, 'error'))
      .finally(() => {
        if (active) setLoading(false);
      });
    const timer = window.setInterval(() => refresh().catch((error) => notify(error.message, 'error')), 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [refresh, notify]);

  const visibleSpots = useMemo(() => {
    const levels = levelFilter === 'all' ? LEVELS : [Number(levelFilter)];
    const bookingBySpot = new Map(bookings.map((booking) => [`${booking.level}-${booking.spotNumber}`, booking]));
    return levels.flatMap((level) => seedSpots.map((spot) => ({
      ...spot,
      level,
      bookingDetails: bookingBySpot.get(`${level}-${spot.spotNumber}`),
    })));
  }, [bookings, levelFilter]);

  const total = visibleSpots.length;
  const booked = visibleSpots.filter((spot) => spot.bookingDetails).length;
  const revenue = visibleSpots.reduce((sum, spot) => sum + (spot.bookingDetails?.amount || 0), 0);
  const categories = [...new Set(visibleSpots.map((spot) => spot.category))].sort();

  async function release(booking) {
    try {
      await api(`/bookings/${booking.id}`, { method: 'DELETE' });
      await refresh();
      notify(`Basement ${booking.level}, spot ${booking.spotNumber} released.`);
    } catch (error) {
      notify(error.message, 'error');
    }
  }

  return (
    <main className="page-shell admin-page">
      <section className="page-heading">
        <p className="eyebrow">OPERATIONS</p>
        <h1>Admin console</h1>
        <p className="muted">Occupancy analytics and active booking oversight.</p>
      </section>

      <div className="admin-filter">
        <label htmlFor="admin-level-filter">Show</label>
        <select id="admin-level-filter" value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)}>
          <option value="all">All basements</option>
          {LEVELS.map((level) => <option value={level} key={level}>Basement {level}</option>)}
        </select>
        <span className="muted">{loading ? 'Refreshing…' : `${bookings.length} active booking(s)`}</span>
      </div>

      <section className="stat-grid" aria-label="Parking overview">
        <Stat label="Total spots" value={total} />
        <Stat label="Available" value={total - booked} accent="green" />
        <Stat label="Booked" value={booked} accent="violet" />
        <Stat label="Active booking value" value={`₹${revenue}`} accent="violet" />
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Occupancy by category</h2>
            <p className="muted">Booked spots compared to capacity.</p>
          </div>
        </div>
        <div className="category-breakdown">
          {categories.map((category) => {
            const count = visibleSpots.filter((spot) => spot.category === category).length;
            const bookedInCategory = visibleSpots.filter((spot) => spot.category === category && spot.bookingDetails).length;
            const percent = count ? Math.round((bookedInCategory / count) * 100) : 0;
            return (
              <div className="category-row" key={category}>
                <div className="category-row-top">
                  <strong>{category}</strong>
                  <span>{bookedInCategory}/{count} booked · {percent}%</span>
                </div>
                <div className="progress-track" role="progressbar" aria-valuenow={percent} aria-valuemin="0" aria-valuemax="100" aria-label={`${category} occupancy`}>
                  <div className="progress-fill" style={{ width: `${percent}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Active bookings</h2>
            <p className="muted">Countdowns update every second. Demo payment states do not represent real transactions.</p>
          </div>
        </div>
        <div className="table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Level</th>
                <th>Spot</th>
                <th>Category</th>
                <th>Driver</th>
                <th>Vehicle</th>
                <th>Photo</th>
                <th>Email</th>
                <th>Slot</th>
                <th>Remaining</th>
                <th>Duration</th>
                <th>Amount</th>
                <th>Payment</th>
                <th>Booked at</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {bookings
                .filter((booking) => levelFilter === 'all' || booking.level === Number(levelFilter))
                .map((booking) => (
                  <tr key={booking.id}>
                    <td>B{booking.level}</td>
                    <td>{booking.spotNumber}</td>
                    <td className="capitalize">{booking.category}</td>
                    <td>{booking.name}</td>
                    <td>{booking.vehicleNumber}</td>
                    <td>{booking.hasPhoto ? <ProtectedPhoto bookingId={booking.id} className="photo-thumb" /> : '—'}</td>
                    <td>{booking.email}</td>
                    <td>{formatSlot(booking)}</td>
                    <td><Countdown endTime={booking.endTime} now={now} /></td>
                    <td>{booking.duration}h</td>
                    <td>₹{booking.amount}</td>
                    <td>
                      <span className={`payment-badge ${booking.paymentStatus === 'demo-paid' ? 'paid' : ''}`}>
                        {booking.paymentStatus === 'demo-paid' ? 'Demo paid' : 'Unpaid'}
                      </span>
                    </td>
                    <td>{formatDateTime(booking.bookedAt)}</td>
                    <td><button className="danger-button compact" type="button" onClick={() => release(booking)}>Release</button></td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {!loading && !bookings.length && <p className="empty-state">No active bookings yet.</p>}
      </section>
    </main>
  );
}

function Stat({ label, value, accent = '' }) {
  return (
    <div className="stat-card">
      <span className="stat-card-label">{label}</span>
      <strong className={`stat-card-value ${accent ? `stat-${accent}` : ''}`}>{value}</strong>
    </div>
  );
}
