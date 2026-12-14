import Link from "next/link";

export default function NotFound() {
  return (
    <div className="ui-container" style={{ padding: "64px 0 96px" }}>
      <div className="ui-empty">
        <h1 className="ui-display ui-h2">This page could not be found</h1>
        <p>The piece or page you&apos;re looking for may have moved or is no longer available.</p>
        <div className="ui-hero__actions" style={{ justifyContent: "center" }}>
          <Link href="/shop" className="ui-btn">Browse the collection</Link>
          <Link href="/" className="ui-link">Back to home</Link>
        </div>
      </div>
    </div>
  );
}
