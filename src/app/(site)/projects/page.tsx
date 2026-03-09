// src/app/(site)/projects/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "项目与加工定制 | 天津市钢信通商贸有限公司",
  description:
    "纵剪开平、带钢酸洗、大棚加工、光伏车棚等加工与项目服务。按需给方案、给交期、给报价。",
};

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
        项目与加工定制
      </h1>
      <p className="mt-3 text-center leading-relaxed text-slate-700 sm:text-left">
        专业提供定制化加工解决方案，包括纵剪开平、带钢酸洗、光伏车棚等项目服务。点击查看各项目的详细流程、交付标准和质量保障。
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
                  无封面
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-tr from-black/25 via-transparent to-transparent" />
            </div>

            <div className="p-5 sm:p-6">
              <div className="text-lg font-semibold text-slate-900 group-hover:text-slate-700 transition">
                {p.title}
              </div>
              <div className="mt-2 text-sm text-slate-600 line-clamp-2">
                {p.summary || "点击查看详情与报价/交付方式"}
              </div>
              <div className="mt-4 text-sm text-slate-700">进入详情 →</div>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
