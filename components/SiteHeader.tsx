import Image from "next/image";
import Link from "next/link";

const BOOK_URL = "https://rauschpt.net/";
const LOGO = "https://rauschpt.net/wp-content/uploads/2025/02/logo.png";

const locations = [
  { label: "Laguna Niguel", href: `${BOOK_URL}` },
  { label: "Dana Point", href: `${BOOK_URL}` },
  { label: "Mission Viejo", href: `${BOOK_URL}` },
  { label: "Fort Fitness", href: `${BOOK_URL}` },
];

export default function SiteHeader() {
  return (
    <header className="bg-white shadow-sm">
      <div className="bg-rausch-navy px-4 py-2 text-center text-xs text-white sm:px-6 sm:text-sm">
        <span className="font-semibold">Our Locations:</span>{" "}
        {locations.map((loc, i) => (
          <span key={loc.label}>
            {i > 0 ? <span className="text-white/60"> | </span> : null}
            <Link href={loc.href} className="hover:underline">
              {loc.label}
            </Link>
          </span>
        ))}
      </div>

      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Link href={BOOK_URL} className="flex items-center">
          <Image
            src={LOGO}
            alt="Rausch Physical Therapy & Wellness"
            width={220}
            height={56}
            className="h-10 w-auto sm:h-12"
            priority
          />
        </Link>

        <nav className="hidden flex-wrap items-center gap-1 text-sm font-semibold text-rausch-navy md:flex">
          {["Home", "About Us", "Physical Therapy", "Wellness Program", "Pricing", "StretchFix", "Rx Massage", "Blog"].map(
            (item, idx) => (
              <span key={item} className="flex items-center">
                {idx > 0 ? <span className="px-2 text-slate-300">|</span> : null}
                <Link href={BOOK_URL} className="hover:text-rausch-orange">
                  {item}
                </Link>
              </span>
            ),
          )}
        </nav>
      </div>
    </header>
  );
}
