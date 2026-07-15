import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Page Not Found | GXT Steel Hub",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-3xl flex-col items-center justify-center px-6 py-16 text-center">
      <p className="text-sm font-semibold text-green-700">404</p>
      <h1 className="mt-3 text-3xl font-bold text-gray-950">Page Not Found</h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-gray-600">
        The page may have moved or the address may be incorrect. Browse our steel products or send
        us your requirements for a tailored quotation.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Link
          href="/products"
          className="rounded-md bg-green-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-800"
        >
          Browse Products
        </Link>
        <Link
          href="/"
          data-testid="back-to-home"
          className="rounded-md border border-gray-300 px-5 py-2.5 text-sm font-semibold text-gray-700 hover:border-gray-400"
        >
          Back to Home
        </Link>
      </div>
    </main>
  );
}
