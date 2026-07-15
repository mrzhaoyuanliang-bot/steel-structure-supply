// src/components/Footer.tsx
"use client";

import Link from "next/link";
import { Mail, MessageCircle } from "lucide-react";
import { useSiteSettings } from "@/hooks/useSiteSettings";

export default function Footer() {
  const currentYear = new Date().getFullYear();
  const { settings } = useSiteSettings();

  const companyName =
    settings?.company_name_en ||
    settings?.site_name_en ||
    settings?.company_name ||
    settings?.site_name ||
    "GXT Steel Hub";
  const email = "wangnazhao@gmail.com";
  const whatsappDisplay = "+44 7761 220242";
  const whatsappHref =
    "https://wa.me/447761220242?text=Hello%2C%20I%20would%20like%20to%20request%20a%20quote%20for%20your%20steel%20products.";

  return (
    <footer className="bg-gray-900 text-gray-300 pt-10 pb-6">
      <div className="mx-auto max-w-7xl px-4">
        {/* ========== Mobile Footer ========== */}
        <div className="sm:hidden space-y-5 text-left">
          {/* Brand */}
          <div>
            <div className="text-lg font-semibold text-white">{companyName}</div>
            <div className="mt-1 text-xs text-gray-400">Steel Supply & Fabrication</div>
          </div>

          {/* Contact */}
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.22em] text-gray-500">
              Contact
            </div>
            <div className="mt-2 space-y-2 text-[13px]">
              <div className="flex items-center gap-2">
                <MessageCircle className="h-3.5 w-3.5 shrink-0 text-green-400" />
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-green-400 transition hover:text-green-300"
                >
                  WhatsApp {whatsappDisplay}
                </a>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 shrink-0 text-gray-500" />
                <a href={`mailto:${email}`} className="hover:text-yellow-400 transition">
                  {email}
                </a>
              </div>
            </div>
          </div>

          {/* Site Links */}
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.22em] text-gray-500">
              Quick Links
            </div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]">
              <Link href="/products" className="text-gray-300 hover:text-yellow-400 transition">
                Products
              </Link>
              <Link href="/projects" className="text-gray-300 hover:text-yellow-400 transition">
                Projects
              </Link>
              <Link href="/contact" className="text-gray-300 hover:text-yellow-400 transition">
                Contact / RFQ
              </Link>
              <Link href="/privacy" className="text-gray-300 hover:text-yellow-400 transition">
                Privacy
              </Link>
            </div>
          </div>

          {/* Legal */}
          <div className="pt-2 text-[11px] text-gray-500 border-t border-gray-800">
            <p>
              &copy; {currentYear} {companyName}. All rights reserved.
            </p>
          </div>
        </div>

        {/* ========== Desktop Footer ========== */}
        <div className="hidden sm:block">
          <div className="grid grid-cols-3 gap-8">
            {/* Brand */}
            <div>
              <div className="text-base font-semibold text-white">{companyName}</div>
              <div className="mt-1 text-sm text-gray-400">Steel Supply & Fabrication</div>
              <p className="mt-3 text-sm text-gray-400">
                Steel structure and steel products supplier. Send us your specs for a tailored
                quote.
              </p>
            </div>

            {/* Quick Links */}
            <div>
              <div className="text-sm font-medium uppercase tracking-wider text-gray-500">
                Quick Links
              </div>
              <div className="mt-3 space-y-2 text-sm">
                <Link
                  href="/products"
                  className="block text-gray-300 hover:text-yellow-400 transition"
                >
                  Products
                </Link>
                <Link
                  href="/projects"
                  className="block text-gray-300 hover:text-yellow-400 transition"
                >
                  Projects
                </Link>
                <Link
                  href="/contact"
                  className="block text-gray-300 hover:text-yellow-400 transition"
                >
                  Contact / RFQ
                </Link>
                <Link
                  href="/privacy"
                  className="block text-gray-300 hover:text-yellow-400 transition"
                >
                  Privacy Policy
                </Link>
              </div>
            </div>

            {/* Contact */}
            <div>
              <div className="text-sm font-medium uppercase tracking-wider text-gray-500">
                Contact
              </div>
              <div className="mt-3 space-y-2 text-sm">
                <div className="flex items-center gap-2">
                  <MessageCircle className="h-4 w-4 shrink-0 text-green-400" />
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-green-400 transition hover:text-green-300"
                  >
                    WhatsApp {whatsappDisplay}
                  </a>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 shrink-0 text-gray-500" />
                  <a
                    href={`mailto:${email}`}
                    className="text-gray-300 hover:text-yellow-400 transition"
                  >
                    {email}
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Legal / Copyright */}
          <div className="mt-8 pt-6 border-t border-gray-800 text-center text-xs text-gray-500">
            <p>
              &copy; {currentYear} {companyName}. All rights reserved.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
