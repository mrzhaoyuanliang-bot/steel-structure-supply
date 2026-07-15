import type { Metadata } from "next";

function getSiteBaseUrl() {
  return new URL("https://mysteelhub.com");
}

export const metadata: Metadata = {
  title: "Contact Us | Request a Steel Quote - GXT Steel Hub",
  description:
    "Contact GXT Steel Hub for steel product inquiries and RFQs. Send specifications, quantities, destination port, and packing preferences for a tailored quotation.",
  metadataBase: getSiteBaseUrl(),
  alternates: { canonical: "/contact" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    title: "Contact Us | Request a Steel Quote - GXT Steel Hub",
    description:
      "Contact GXT Steel Hub for steel product inquiries and RFQs. Send specifications, quantities, destination port, and packing preferences for a tailored quotation.",
    siteName: "GXT Steel Hub",
  },
  twitter: {
    card: "summary_large_image",
    title: "Contact Us | Request a Steel Quote - GXT Steel Hub",
    description:
      "Contact GXT Steel Hub for steel product inquiries and RFQs. Send specifications, quantities, destination port, and packing preferences for a tailored quotation.",
  },
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
