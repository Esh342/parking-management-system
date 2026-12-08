import React, { useCallback, useEffect, useMemo, useState } from 'react';
import seedSpots from '../../public/data/parkingLotSeed.json';
import { api } from './api.js';
import { formatSlot } from './helpers.js';
import { Countdown, formatDateTime, ProtectedPhoto } from './Shared.jsx';

const LEVELS = [1, 2, 3];
const CATEGORIES = ['all', 'general', 'reserved', 'ev', 'valet'];

export default function DriverPage({ session, now, navigate, notify }) {
  const [level, setLevel] = useState(() => Number(sessionStorage.getItem('parkingLevel')) || 1);
  const [category, setCategory] = useState(() => {
    const savedCategory = sessionStorage.getItem('categoryFilter');
    return CATEGORIES.includes(savedCategory) ? savedCategory : 'all';
  });
  const [bookings, setBookings] = useState([]);
  const [pricing, setPricing] = useState(null);
  const [modalSpot, setModalSpot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [highlighted, setHighlighted] = useState('');

  const refresh = useCallback(async () => {
    const [activeBookings, currentPricing] = await Promise.all([
      api('/bookings'),
      api('/bookings/pricing'),
    ]);
    setBookings(activeBookings);
    setPricing(currentPricing);
  }, []);

  useEffect(() => {
    let active = true;
    refresh()
      .then(() => {
        if (active) setLoadError('');
      })
      .catch((error) => {
        if (active) setLoadError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const timer = window.setInterval(() => refresh().catch((error) => notify(error.message, 'error')), 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [refresh, notify]);

  useEffect(() => {
    if (!photo) {
      setPhotoPreview('');
      return undefined;
    }
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  useEffect(() => {
    sessionStorage.setItem('categoryFilter', category);
  }, [category]);

  const bookingBySpot = useMemo(
    () => new Map(bookings.filter((booking) => booking.level === level).map((booking) => [booking.spotNumber, booking])),
    [bookings, level]
  );

  const spots = useMemo(() => {
    const prices = pricing?.levels?.[level]?.prices || {};
    return seedSpots.map((spot) => {
      const booking = bookingBySpot.get(spot.spotNumber);
      return {
        ...spot,
        level,
        floor: `Basement ${level}`,
        pricePerHour: prices[spot.spotNumber] ?? spot.pricePerHour,
        status: booking ? 'booked' : 'available',
        bookingDetails: booking,
      };
    });
  }, [bookingBySpot, level, pricing]);

  const visibleSpots = category === 'all' ? spots : spots.filter((spot) => spot.category === category);
  const bookedCount = spots.filter((spot) => spot.status === 'booked').length;
  const levelPricing = pricing?.levels?.[level];

  async function changeLevel(nextLevel) {
    setLevel(nextLevel);
    sessionStorage.setItem('parkingLevel', String(nextLevel));
    setModalSpot(null);
    setHighlighted('');
    try {
      await refresh();
    } catch (error) {
      notify(error.message, 'error');
    }
  }

  function findNearest(gate) {
    const candidates = spots.filter((spot) => spot.status === 'available' && spot.nearestGate === gate);
    const anchor = gate === 'gateA' ? 1 : 10;
    candidates.sort((a, b) => Math.abs(a.column - anchor) - Math.abs(b.column - anchor));
    if (!candidates.length) {
      notify(`No available spots near ${gate === 'gateA' ? 'Gate A' : 'Gate B'}.`, 'error');
      return;
    }
    setHighlighted(candidates[0].spotNumber);
    window.setTimeout(() => setHighlighted(''), 3000);
    notify(`Nearest available spot: ${candidates[0].spotNumber}.`);
  }

  async function confirmBooking(event) {
    event.preventDefault();
    if (!modalSpot) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    const image = formData.get('vehiclePhoto');
    if (!(image instanceof File) || !image.size) {
      setFormError('Please upload a photo of the vehicle with the car number visible.');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type) || image.size > 5 * 1024 * 1024) {
      setFormError('Choose a JPG, PNG or WEBP photo no larger than 5 MB.');
      return;
    }

    formData.set('level', String(level));
    formData.set('spotNumber', modalSpot.spotNumber);
    setFormError('');
    setBusy(true);
    try {
      const booking = await api('/bookings', { method: 'POST', body: formData });
      await refresh();
      setModalSpot({ ...modalSpot, status: 'booked', bookingDetails: booking });
      setPhoto(null);
      notify('Booking confirmed');
    } catch (error) {
      setFormError(error.message);
      notify(error.message, 'error');
      if (error.status === 409) await refresh().catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page-shell driver-page">
      <section className="page-heading">
        <p className="eyebrow">SMART PARKING</p>
        <h1>Find your spot</h1>
        <p className="muted">Choose a basement and reserve a space that works for you.</p>
      </section>

      <section className="level-cards" aria-label="Basement levels">
        {LEVELS.map((floor) => {
          const item = pricing?.levels?.[floor];
          const free = (item?.totalSpots ?? seedSpots.length) - (item?.bookedCount ?? 0);
          return (
            <button type="button" className={`level-card${level === floor ? ' active' : ''}`} key={floor} onClick={() => changeLevel(floor)}>
              <span className="level-card-name">Basement {floor}</span>
              <span className="level-card-meta">{free} free · {item?.occupancyPercent ?? 0}% full</span>
              {item?.busy && <span className="busy-pill">Busy</span>}
            </button>
          );
        })}
      </section>

      <section className="parking-panel panel">
        <div className="panel-heading">
          <div>
            <h2>Basement {level}</h2>
            {levelPricing?.busy && (
              <p className="muted">Busy level · gate-adjacent spots include ₹{pricing.busyGateSurcharge}/hour surcharge</p>
            )}
          </div>
          <label className="inline-select">
            Category
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              {CATEGORIES.map((item) => <option value={item} key={item}>{item === 'all' ? 'All spots' : item}</option>)}
            </select>
          </label>
        </div>

        <div className="parking-toolbar">
          <div className="legend">
            <span><i className="legend-dot available-dot" /> Available</span>
            <span><i className="legend-dot booked-dot" /> Booked</span>
          </div>
          <div className="button-row">
            <button className="secondary-button" type="button" onClick={() => findNearest('gateA')}>Nearest to Gate A</button>
            <button className="secondary-button" type="button" onClick={() => findNearest('gateB')}>Nearest to Gate B</button>
          </div>
        </div>

        <p className="spot-summary" aria-live="polite">
          {loading ? 'Loading spots…' : `${spots.length - bookedCount} available · ${bookedCount} booked · ${spots.length} total`}
        </p>
        {loadError && <p className="form-message form-error" role="alert">{loadError}</p>}

        <div className="spot-grid" aria-label={`Parking spots in Basement ${level}`}>
          {visibleSpots.map((spot) => (
            <button
              type="button"
              key={spot.spotNumber}
              className={`spot-tile ${spot.status}${highlighted === spot.spotNumber ? ' highlighted' : ''}`}
              onClick={() => { setFormError(''); setPhoto(null); setModalSpot(spot); }}
              aria-label={`${spot.spotNumber}, ${spot.category}, ${spot.status}, ₹${spot.pricePerHour} per hour`}
            >
              <strong>{spot.spotNumber}</strong>
              <span>{spot.category}</span>
            </button>
          ))}
        </div>
      </section>

      {modalSpot && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalSpot(null); }}>
          <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-heading">
            <button className="modal-close" type="button" aria-label="Close dialog" onClick={() => setModalSpot(null)}>×</button>
            {modalSpot.status === 'available' ? (
              <>
                <p className="eyebrow">BASEMENT {level} · {modalSpot.category.toUpperCase()}</p>
                <h2 id="modal-heading">Reserve spot {modalSpot.spotNumber}</h2>
                <p className="price-line">₹{modalSpot.pricePerHour}<span> / hour</span></p>
                <form className="stack-form" onSubmit={confirmBooking}>
                  <label>
                    Name
                    <input name="name" defaultValue={session.name} required maxLength={80} />
                  </label>
                  <label>
                    Vehicle number
                    <input name="vehicleNumber" autoComplete="off" required />
                  </label>
                  <label>
                    Duration (hours)
                    <input name="duration" type="number" min="1" max="24" step="1" required />
                  </label>
                  <label>
                    Vehicle photo
                    <input name="vehiclePhoto" type="file" accept="image/jpeg,image/png,image/webp" required onChange={(event) => setPhoto(event.target.files?.[0] || null)} />
                    <span className="field-note">Car number must be visible. JPG, PNG or WEBP, up to 5 MB.</span>
                  </label>
                  {photoPreview && <img className="photo-preview" src={photoPreview} alt="Vehicle photo preview" />}
                  {formError && <p className="form-message form-error" role="alert">{formError}</p>}
                  <button className="primary-button full-width" type="submit" disabled={busy}>{busy ? 'Reserving…' : 'Confirm booking'}</button>
                </form>
              </>
            ) : (
              <BookingDetails
                spot={modalSpot}
                session={session}
                now={now}
                onPay={() => navigate(`/payment/${modalSpot.bookingDetails.id}/method`)}
              />
            )}
          </section>
        </div>
      )}
    </main>
  );
}

function BookingDetails({ spot, session, now, onPay }) {
  const booking = spot.bookingDetails;
  const mine = booking?.mine;
  if (!booking) return <p className="muted">Booking details are unavailable. Refresh the page.</p>;

  return (
    <>
      <p className="eyebrow">BASEMENT {spot.level}</p>
      <h2 id="modal-heading">Spot {spot.spotNumber} is booked</h2>
      <div className="detail-list">
        <p><span>Time slot</span><strong>{formatSlot(booking)}</strong></p>
        <p><span>Time remaining</span><Countdown endTime={booking.endTime} now={now} /></p>
        {mine && (
          <>
            <p><span>Vehicle</span><strong>{booking.vehicleNumber}</strong></p>
            <p><span>Duration</span><strong>{booking.duration} hour(s)</strong></p>
            <p><span>Amount</span><strong>₹{booking.amount}</strong></p>
            <p><span>Payment</span><strong className={`payment-badge ${booking.paymentStatus === 'demo-paid' ? 'paid' : ''}`}>{booking.paymentStatus === 'demo-paid' ? 'Demo paid · no charge' : 'Unpaid'}</strong></p>
            <p><span>Booked at</span><strong>{formatDateTime(booking.bookedAt)}</strong></p>
            {booking.hasPhoto && <ProtectedPhoto bookingId={booking.id} />}
          </>
        )}
      </div>
      {!mine && <p className="muted">This spot is reserved by another driver.</p>}
      {mine && booking.paymentStatus !== 'demo-paid' && (
        <button className="primary-button full-width" type="button" onClick={onPay}>Proceed to checkout</button>
      )}
      {mine && booking.paymentStatus === 'demo-paid' && (
        <button className="secondary-button full-width" type="button" onClick={() => onPay()}>View receipt</button>
      )}
      <p className="field-note">Demo checkout does not process or transfer money.</p>
    </>
  );
}
