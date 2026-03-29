import InquiryForm from "@/components/InquiryForm";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";

export default function HomePage() {
  return (
    <>
      <SiteHeader />

      <section className="bg-slate-50 py-12 sm:py-16">
        <div className="mx-auto max-w-lg px-4 sm:px-6">
          <InquiryForm />
        </div>
      </section>

      <SiteFooter />
    </>
  );
}
