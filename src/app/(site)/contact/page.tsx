"use client";

import Image from "next/image";
import { Mail, MapPin, MessageCircle, ChevronRight, Sparkles } from "lucide-react";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import RfqForm from "./RfqForm";

const WHATSAPP_HREF =
  "https://wa.me/447761220242?text=Hello%2C%20I%20would%20like%20to%20request%20a%20quote%20for%20your%20steel%20products.";
const CONTACT_EMAIL = "wangnazhao@gmail.com";

/* =============================
   📍 Contact page — international RFQ & inquiry hub
============================= */
export default function ContactPage() {
  const { settings } = useSiteSettings();
  const officeAddress = "No.6 Keji Avenue, Daliuzhuang Town, Jinghai District, Tianjin, China";
  const officeAddressNote = "Please confirm an appointment before visiting";

  const companyName =
    settings?.company_name_en ||
    settings?.site_name_en ||
    settings?.company_name ||
    settings?.site_name ||
    "GXT Steel Hub";
  const logoSrc = "/logo.webp";

  return (
    <main className="min-h-screen bg-gradient-to-b from-gray-50 to-green-50 pb-20">
      {/* ======= Company header card ======= */}
      <section className="w-full max-w-4xl mx-auto px-4 pt-4 sm:pt-8">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 px-5 py-5 sm:px-8 sm:py-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-center gap-3 sm:gap-5 text-center sm:text-left">
            <Image
              src={logoSrc}
              alt="logo"
              width={64}
              height={64}
              className="mx-auto h-12 w-12 shrink-0 opacity-90 sm:mx-0 sm:h-16 sm:w-16"
            />
            <div className="min-w-0 max-w-full leading-tight">
              <h1 className="whitespace-nowrap text-[clamp(1.15rem,5.8vw,1.5rem)] font-bold text-gray-900">
                {companyName}
              </h1>
              <p className="mt-2 text-sm text-gray-500">
                Strip &middot; Pipe &middot; Profile Steel &middot; Galvanized Products
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-1.5 sm:mt-4 sm:gap-2 sm:justify-start">
                {["Product Sourcing", "RFQ Support", "Packing Details", "Spec Matching"].map((item) => (
                  <span
                    key={item}
                    className="rounded-full border border-green-100 bg-green-50 px-3 py-1 text-xs font-medium text-green-700"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ======= Service commitment banner ======= */}
      <section className="w-full max-w-4xl mx-auto px-4 mt-4 sm:mt-6">
        <div className="rounded-xl border border-green-200 bg-green-50 text-green-700 px-4 py-3 flex items-start gap-2 sm:px-6 sm:py-4 sm:items-center">
          <Sparkles size={18} className="mt-0.5 shrink-0 sm:mt-0" />
          <span className="text-xs leading-6 sm:text-sm">
            Specification Review &middot; Quote on Request &middot; Packing &middot; Delivery Coordination
          </span>
        </div>
      </section>

      {/* ======= Contact methods ======= */}
      <section className="w-full max-w-4xl mx-auto px-4 mt-6 space-y-5 sm:mt-8 sm:space-y-6">
        <ContactItem
          icon={<MessageCircle size={22} />}
          title="WhatsApp"
          desc="Message +44 7761 220242 with your product, specification, quantity, and destination."
          actionText="Start Chat"
          href={WHATSAPP_HREF}
          external
        />

        <ContactItem
          icon={<Mail size={22} />}
          title="Email"
          desc={CONTACT_EMAIL}
          actionText="Send Email"
          href={`mailto:${CONTACT_EMAIL}`}
        />

        <AddressContactItem
          icon={<MapPin size={22} />}
          title="Office Address"
          desc={officeAddress}
          note={officeAddressNote}
        />

      </section>

      {/* ======= RFQ form ======= */}
      <RfqForm companyName={companyName} />

      <footer className="mt-16 text-center text-xs text-gray-400">
        &copy; {new Date().getFullYear()} {companyName}
      </footer>
    </main>
  );
}

/* =============================
   Reusable contact item components
============================= */
function ContactItem({
  icon,
  title,
  desc,
  actionText,
  href,
  external = false,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  actionText: string;
  href: string;
  external?: boolean;
}) {
  return (
    <a
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      className="w-full bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex flex-col gap-3 hover:border-green-400 hover:shadow-md transition sm:flex-row sm:items-center sm:justify-between sm:p-6"
    >
      <div className="flex min-w-0 items-start gap-4">
        <div className="w-11 h-11 shrink-0 rounded-full bg-green-50 flex items-center justify-center text-green-600 sm:h-12 sm:w-12">
          {icon}
        </div>
        <div className="min-w-0 text-left">
          <p className="font-semibold text-gray-800">{title}</p>
          <p className="text-sm text-gray-500 leading-6">{desc}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center self-end text-green-600 font-medium text-sm sm:ml-4 sm:self-auto">
        {actionText}
        <ChevronRight size={18} className="ml-1" />
      </div>
    </a>
  );
}

function AddressContactItem({
  icon,
  title,
  desc,
  note,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  note?: string;
}) {
  return (
    <div className="w-full bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-full bg-green-50 flex items-center justify-center text-green-600">
          {icon}
        </div>
        <div className="text-left">
          <p className="font-semibold text-gray-800">{title}</p>
          <p className="text-sm font-medium text-gray-700 leading-6">
            <span>{desc}</span>
            {note ? (
              <>
                <span className="ml-2 hidden text-gray-500 sm:inline">{note}</span>
                <span className="block text-gray-500 sm:hidden">{note}</span>
              </>
            ) : null}
          </p>
        </div>
      </div>
    </div>
  );
}
