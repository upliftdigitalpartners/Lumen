import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lumen — The StreetEasy Truth Engine",
  description:
    "Reverse-engineer the natural light of any NYC apartment listing. Hour-by-hour, season-by-season shadow simulation, free.",
  metadataBase: new URL("https://lumen.local"),
  openGraph: {
    title: "Lumen — The StreetEasy Truth Engine",
    description:
      "Stop falling for wide-angle lenses. See exactly how much real sunlight an apartment gets.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen antialiased font-display">
        {children}
      </body>
    </html>
  );
}
