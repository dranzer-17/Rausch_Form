import InquiryForm from "@/components/InquiryForm";

export default function HomePage() {
  return (
    <div className="public-page">
      <header className="public-header">
        <a className="client-logo" href="/" aria-label="Perform Practice Solutions"><span className="sr-only">Perform Practice Solutions</span></a>
        <span className="public-clinic">Rausch Physical Therapy &amp; Wellness</span>
      </header>
      <main className="public-main">
        <InquiryForm />
      </main>
      <footer className="demo-footer">Perform Practice Solutions · Rausch Physical Therapy &amp; Wellness</footer>
    </div>
  );
}
