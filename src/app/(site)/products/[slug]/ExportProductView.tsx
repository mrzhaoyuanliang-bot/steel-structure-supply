"use client";

import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, Mail, MessageCircle } from "lucide-react";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import { getProductEnglishName } from "@/lib/productCatalog";

export type ExportProduct = {
  id: number;
  name: string;
  slug: string | null;
  spec: string | null;
  material: string | null;
  standard: string | null;
  origin: string | null;
  main_image: string | null;
  main_image_thumb: string | null;
  gallery: string[];
};

const WHATSAPP_HREF =
  "https://wa.me/447761220242?text=Hello%2C%20I%20would%20like%20to%20request%20a%20quote%20for%20your%20steel%20products.";

export default function ExportProductView({ product }: { product: ExportProduct }) {
  const { settings } = useSiteSettings();
  const companyName =
    settings?.company_name_en ||
    settings?.site_name_en ||
    settings?.company_name ||
    settings?.site_name ||
    "GXT Steel Hub";
  const productName = getProductEnglishName(product.name) || product.name;
  const image = product.main_image || product.main_image_thumb || product.gallery[0] || null;
  const supplySource =
    product.origin && !/[\u3400-\u9fff]/.test(product.origin)
      ? product.origin
      : "Confirmed with each quotation";

  const details = [
    { label: "Specification", value: product.spec || "Available on request" },
    { label: "Material", value: product.material || "Please specify your required grade" },
    { label: "Standard", value: product.standard || "Available to project requirements" },
    { label: "Supply Source", value: supplySource },
  ];

  return (
    <main className="bg-white">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:py-12">
        <nav className="mb-6 text-sm text-gray-500" aria-label="Breadcrumb">
          <Link href="/products" className="transition hover:text-gray-900">
            Products
          </Link>
          <span className="mx-2">/</span>
          <span className="text-gray-900">{productName}</span>
        </nav>

        <div className="grid gap-8 lg:grid-cols-[1.08fr_0.92fr] lg:items-start">
          <div className="relative aspect-[4/3] overflow-hidden rounded-lg border border-gray-200 bg-gray-100">
            {image ? (
              <Image
                src={image}
                alt={productName}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 55vw"
                className="object-cover"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-sm text-gray-500">
                Product image available on request
              </div>
            )}
          </div>

          <section>
            <p className="text-sm font-semibold uppercase text-green-700">{companyName}</p>
            <h1 className="mt-2 text-3xl font-bold text-gray-950 sm:text-4xl">{productName}</h1>
            <p className="mt-4 text-base leading-7 text-gray-600">
              Share your required grade, specification, quantity, destination, and packing needs.
              We will review availability and prepare a tailored quotation.
            </p>

            <div className="mt-6 border-y border-gray-200">
              {details.map((detail) => (
                <div
                  key={detail.label}
                  className="grid gap-1 border-b border-gray-100 py-3 last:border-b-0 sm:grid-cols-[150px_1fr]"
                >
                  <div className="text-sm font-medium text-gray-500">{detail.label}</div>
                  <div className="text-sm font-semibold text-gray-900">{detail.value}</div>
                </div>
              ))}
            </div>

            <div className="mt-6 rounded-lg border border-green-200 bg-green-50 p-5">
              <div className="text-sm font-medium text-green-800">Commercial Terms</div>
              <div className="mt-1 text-2xl font-bold text-gray-950">Price on Request</div>
              <p className="mt-2 text-sm leading-6 text-gray-600">
                Pricing is prepared for each inquiry based on specification, quantity, packing,
                destination, and delivery terms.
              </p>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <a
                href={WHATSAPP_HREF}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-green-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-green-700"
              >
                <MessageCircle className="h-5 w-5" />
                Request via WhatsApp
              </a>
              <Link
                href="/contact"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-gray-300 bg-white px-5 py-3 text-sm font-semibold text-gray-900 transition hover:bg-gray-50"
              >
                <Mail className="h-5 w-5" />
                Send RFQ
              </Link>
            </div>
          </section>
        </div>

        <section className="mt-12 border-t border-gray-200 pt-10">
          <h2 className="text-2xl font-bold text-gray-950">Inquiry Checklist</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {["Product specification", "Material or standard", "Order quantity", "Destination and packing"].map(
              (item) => (
                <div key={item} className="flex items-start gap-3 text-sm text-gray-700">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />
                  <span>{item}</span>
                </div>
              )
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
