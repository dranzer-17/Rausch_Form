import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Rausch Physical Therapy & Wellness | Perform Practice Solutions",
  description: "New patient inquiries and the Rausch PT lead dashboard.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Runs before paint: a saved dark preference must not flash white first. */}
        <script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('perform-theme')==='dark')document.documentElement.dataset.theme='dark'}catch(e){}" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
