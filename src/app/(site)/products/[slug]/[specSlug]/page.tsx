import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";

type Props = {
  params: Promise<{ slug: string; specSlug: string }>;
};

export const metadata: Metadata = {
  title: "Product Specification | GXT Steel Hub",
  description: "Request a specification-based quotation from GXT Steel Hub.",
  robots: { index: false, follow: true },
};

export default async function ProductSpecRedirectPage({ params }: Props) {
  const { slug } = await params;
  permanentRedirect(`/products/${encodeURIComponent(slug)}`);
}
