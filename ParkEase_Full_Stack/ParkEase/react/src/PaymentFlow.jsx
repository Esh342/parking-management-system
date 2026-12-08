import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { api } from './api.js';
import { downloadReceipt, formatSlot, parsePaymentRoute } from './helpers.js';
import { Countdown } from './Shared.jsx';

export default function PaymentFlow({ route, now, navigate, notify }) {
  const { id, step } = parsePaymentRoute(route);
  const [booking, setBooking] = useState(null);
  const [method, setMethod] = useState('demo-qr');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api('/bookings')
      .then((list) => {
        if (!active) return;
        const found = list.find((item) => item.id === id && item.mine);
        setBooking(found || null);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [id]);

  async function completePayment() {
    setBusy(true);
    setError('');
    try {
      const updated = await api(`/bookings/${id}/demo-payment`, {
        method: 'POST',
        body: { method },
      });
      setBooking(updated);
      notify('Demo payment confirmed — no money was charged.');
      navigate(`/payment/${encodeURIComponent(id)}/receipt`);
    } catch (requestError) {
      setError(requestError.message);
      notify(requestError.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <main className="page-shell"><p className="muted">Loading checkout…</p></main>;
  if (error && !booking) {
    return (
      <main className="page-shell">
        <section className="payment-card">
          <h1>Checkout unavailable</h1>
          <p className="form-message form-error">{error}</p>
          <button className="secondary-button" type="button" onClick={() => navigate('/parking')}>Return to parking</button>
        </section>
      </main>
    );
  }
  if (!booking) {
    return (
      <main className="page-shell">
        <section className="payment-card">
          <h1>Booking not found</h1>
          <p className="muted">Only your active bookings can be checked out.</p>
          <button className="secondary-button" type="button" onClick={() => navigate('/parking')}>Return to parking</button>
        </section>
      </main>
    );
  }

  const isPaid = booking.paymentStatus === 'demo-paid';
  const safeId = encodeURIComponent(id);
  const goTo = (nextStep) => navigate(`/payment/${safeId}/${nextStep}`);

  return (
    <main className="page-shell payment-page">
      <section className="page-heading">
        <p className="eyebrow">BOOKING CHECKOUT</p>
        <h1>{step === 'receipt' ? 'Receipt' : 'Complete your checkout'}</h1>
        <p className="muted">Basement {booking.level} · Spot {booking.spotNumber} · ₹{booking.amount}</p>
      </section>

      <nav className="checkout-steps" aria-label="Checkout progress">
        <Step number="1" label="Method" active={step === 'method'} complete={step !== 'method'} />
        <Step number="2" label="Pay" active={step === 'pay'} complete={step === 'receipt'} />
        <Step number="3" label="Receipt" active={step === 'receipt'} complete={false} />
      </nav>

      {step === 'method' && !isPaid && (
        <section className="payment-card">
          <h2>Choose a demo payment method</h2>
          <p className="muted">This is a non-charging demo. No payment provider is connected.</p>
          <div className="method-options">
            <label className={`method-option ${method === 'demo-qr' ? 'selected' : ''}`}>
              <input type="radio" name="payment-method" value="demo-qr" checked={method === 'demo-qr'} onChange={() => setMethod('demo-qr')} />
              <span className="method-icon">▦</span>
              <span><strong>QR code</strong><small>Demo QR · no money transfer</small></span>
            </label>
            <label className={`method-option ${method === 'demo-counter' ? 'selected' : ''}`}>
              <input type="radio" name="payment-method" value="demo-counter" checked={method === 'demo-counter'} onChange={() => setMethod('demo-counter')} />
              <span className="method-icon">⌂</span>
              <span><strong>Pay at counter</strong><small>Record a counter-payment demo</small></span>
            </label>
          </div>
          <div className="checkout-summary">
            <span>Parking · {booking.duration} hour(s)</span><strong>₹{booking.amount}</strong>
            <span>Spot · Basement {booking.level}, {booking.spotNumber}</span><span>{formatSlot(booking)}</span>
          </div>
          <button className="primary-button full-width" type="button" onClick={() => goTo('pay')}>Continue to payment</button>
          <button className="text-button centered" type="button" onClick={() => navigate('/parking')}>Back to parking</button>
        </section>
      )}

      {step === 'pay' && !isPaid && (
        <section className="payment-card payment-step">
          <h2>{method === 'demo-qr' ? 'Scan the demo QR' : 'Counter payment demo'}</h2>
          <p className="demo-warning">DEMO ONLY — this screen does not charge or transfer money.</p>
          {method === 'demo-qr' ? (
            <div className="qr-frame">
              <QRCodeSVG value={`PARKEASE DEMO ONLY | ${booking.id} | INR ${booking.amount}`} size={208} level="M" includeMargin />
            </div>
          ) : (
            <div className="counter-note"><span>DEMO</span><p>No counter payment will be collected. Continue to record a simulated payment only.</p></div>
          )}
          <div className="checkout-summary">
            <span>Amount shown</span><strong>₹{booking.amount}</strong>
            <span>Spot countdown</span><Countdown endTime={booking.endTime} now={now} />
          </div>
          {error && <p className="form-message form-error" role="alert">{error}</p>}
          <button className="primary-button full-width" type="button" disabled={busy} onClick={completePayment}>
            {busy ? 'Recording demo…' : 'Complete demo checkout'}
          </button>
          <button className="text-button centered" type="button" onClick={() => goTo('method')}>Choose another method</button>
        </section>
      )}

      {(step === 'receipt' || isPaid) && (
        <section className="payment-card receipt-card">
          <div className="receipt-mark" aria-hidden="true">✓</div>
          <p className="eyebrow">DEMO PAYMENT RECORDED</p>
          <h2>Receipt ready</h2>
          <div className="checkout-summary">
            <span>Reference</span><strong className="receipt-reference">{booking.id}</strong>
            <span>Booking</span><strong>B{booking.level} · {booking.spotNumber}</strong>
            <span>Amount</span><strong>₹{booking.amount}</strong>
            <span>Method</span><strong>{booking.paymentMethod === 'demo-qr' ? 'QR simulation' : 'Counter simulation'}</strong>
          </div>
          <button className="primary-button full-width" type="button" onClick={() => downloadReceipt(booking)}>Download PDF receipt</button>
          <button className="secondary-button full-width" type="button" onClick={() => navigate('/parking')}>Back to parking</button>
        </section>
      )}
    </main>
  );
}

function Step({ number, label, active, complete }) {
  return (
    <div className={`checkout-step${active ? ' active' : ''}${complete ? ' complete' : ''}`}>
      <span>{complete ? '✓' : number}</span>
      <strong>{label}</strong>
    </div>
  );
}
