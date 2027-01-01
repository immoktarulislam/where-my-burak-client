import Link from 'next/link';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div>
          <strong>SmartBus</strong> · where-my-burak · Kolkata &amp; Howrah
        </div>
        <div className="footer-links">
          <Link href="/search">Find a route</Link>
          <Link href="/live">Live map</Link>
          <Link href="/login">Staff login</Link>
        </div>
        <div className="muted small">ETA values are estimates. Map data © OpenStreetMap contributors.</div>
      </div>
    </footer>
  );
}
