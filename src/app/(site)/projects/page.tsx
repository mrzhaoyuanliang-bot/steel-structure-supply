// src/app/(site)/projects/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { prisma } from "@/lib/prisma";
import { getProjectDisplay } from "@/data/projectDisplayData";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getSiteBaseUrl() {
  return new URL("https://mysteelhub.com");
}

export function generateMetadata(): Metadata {
  const baseUrl = getSiteBaseUrl();
  return {
    title: "Projects & Fabrication Cases | GXT Steel Hub",
    description:
      "Steel fabrication projects: slitting & leveling, strip pickling, greenhouse framing, PV carport structures, and more. Tailored solutions with clear specs, lead times, and pricing.",
    metadataBase: baseUrl,
    alternates: { canonical: "/projects" },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      url: `${baseUrl.toString().replace(/\/$/, "")}/projects`,
      title: "Projects & Fabrication Cases | GXT Steel Hub",
      description:
        "Steel fabrication projects: slitting & leveling, strip pickling, greenhouse framing, PV carport structures, and more. Tailored solutions with clear specs, lead times, and pricing.",
      siteName: "GXT Steel Hub",
    },
    twitter: {
      card: "summary_large_image",
      title: "Projects & Fabrication Cases | GXT Steel Hub",
      description:
        "Steel fabrication projects: slitting & leveling, strip pickling, greenhouse framing, PV carport structures, and more. Tailored solutions with clear specs, lead times, and pricing.",
    },
  };
}

export default async function ProjectsIndexPage() {
  const rows = await prisma.project.findMany({
    select: {
      id: true,
      code: true,
      title: true,
      summary: true,
      heroImage: true,
      heroImageThumb: true,
      isPublished: true,
      sort: true,
      updatedAt: true,
    },
    where: { isPublished: true },
    orderBy: [{ sort: "asc" }, { updatedAt: "desc" }],
  });

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
      <h1 className="text-center text-2xl font-semibold tracking-tight text-slate-900 sm:text-left sm:text-3xl">
        Projects & Fabrication Cases
      </h1>
      <p className="mt-3 text-center leading-relaxed text-slate-700 sm:text-left">
        Custom steel fabrication solutions: slitting & leveling, strip pickling, greenhouse structures,
        PV carports, and more. Browse our cases for process details, delivery standards, and quality
        assurance.
      </p>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        {rows.map((p) => (
          <Link
            key={p.code}
            href={`/projects/${encodeURIComponent(p.code)}`}
            className="group rounded-3xl border border-slate-200 bg-white shadow-sm hover:shadow-md transition overflow-hidden"
          >
            <div className="relative aspect-[16/9] bg-slate-50">
              {p.heroImageThumb || p.heroImage ? (
                <Image
                  src={p.heroImageThumb || p.heroImage}
                  alt={p.title}
                  fill
                  className="object-cover"
                  loading="lazy"
                  sizes="(max-width: 1024px) 100vw, 50vw"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-400">
                  No cover
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-tr from-black/25 via-transparent to-transparent" />
            </div>

            <div className="p-5 sm:p-6">
              <div className="text-lg font-semibold text-slate-900 group-hover:text-slate-700 transition">
                {getProjectDisplay(p.code)?.title ?? p.title}
              </div>
              <div className="mt-2 text-sm text-slate-600 line-clamp-2">
                {getProjectDisplay(p.code)?.summary ?? p.summary ?? "Click to view details, delivery & pricing"}
              </div>
              <div className="mt-4 text-sm text-slate-700">View Details →</div>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
