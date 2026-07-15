"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import { Send, Paperclip, X, CheckCircle2, Loader2 } from "lucide-react";

export default function RfqForm({ companyName }: { companyName: string }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [company, setCompany] = useState("");
  const [productInterest, setProductInterest] = useState("");
  const [quantity, setQuantity] = useState("");
  const [destinationPort, setDestinationPort] = useState("");
  const [packing, setPacking] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!name.trim() || !email.trim()) {
      setError("Please enter your name and email.");
      return;
    }
    if (!phone.trim()) {
      setError("Please enter your phone number so we can reach you.");
      return;
    }
    if (!privacyAccepted) {
      setError("Please confirm that you have read and accept the Privacy Policy.");
      return;
    }

    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("name", name.trim());
      formData.append("email", email.trim());
      formData.append("phone", phone.trim());
      formData.append("company", company.trim());
      formData.append("productInterest", productInterest.trim());
      formData.append("quantity", quantity.trim());
      formData.append("destinationPort", destinationPort.trim());
      formData.append("packing", packing.trim());
      formData.append("message", message.trim());
      formData.append("website", website);
      formData.append("privacyConsent", "accepted");

      if (file) {
        formData.append("image", file);
      }

      const res = await fetch("/api/contact", {
        method: "POST",
        body: formData,
      });

      const json = await res.json();
      if (!json.ok) {
        setError(json.msg || "Submission failed. Please try again.");
        setSubmitting(false);
        return;
      }

      setSubmitted(true);
    } catch {
      setError("Network error. Please check your connection and try again.");
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setName("");
    setEmail("");
    setPhone("");
    setCompany("");
    setProductInterest("");
    setQuantity("");
    setDestinationPort("");
    setPacking("");
    setMessage("");
    setWebsite("");
    setPrivacyAccepted(false);
    setFile(null);
    setSubmitted(false);
    setError("");
  };

  if (submitted) {
    return (
      <section className="w-full max-w-4xl mx-auto px-4 mt-8">
        <div className="bg-white rounded-2xl border border-green-100 shadow-sm p-8 text-center">
          <CheckCircle2 size={48} className="mx-auto text-green-500" />
          <h2 className="mt-4 text-xl font-bold text-gray-900">Inquiry Submitted</h2>
          <p className="mt-2 text-sm text-gray-500 max-w-md mx-auto leading-6">
            Thank you for reaching out. Our team at {companyName} will review your inquiry and
            contact you as soon as the inquiry has been reviewed.
          </p>
          <button
            type="button"
            onClick={resetForm}
            className="mt-6 inline-flex items-center rounded-xl bg-green-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-green-700 transition"
          >
            Submit Another Inquiry
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="w-full max-w-4xl mx-auto px-4 mt-8">
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 sm:p-8">
        <h2 className="text-xl font-bold text-gray-900">Request a Quote</h2>
        <p className="mt-1 text-sm text-gray-500">
          Fill in your details and our sales team will respond with a competitive quote.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div className="hidden" aria-hidden="true">
            <label htmlFor="rfq-website">Website</label>
            <input
              id="rfq-website"
              type="text"
              name="website"
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
              tabIndex={-1}
              autoComplete="off"
            />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="rfq-name" className="block text-sm font-medium text-gray-700 mb-1">
                Name <span className="text-red-500">*</span>
              </label>
              <input
                id="rfq-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none transition focus:border-green-400 focus:ring-2 focus:ring-green-100"
              />
            </div>
            <div>
              <label htmlFor="rfq-email" className="block text-sm font-medium text-gray-700 mb-1">
                Email <span className="text-red-500">*</span>
              </label>
              <input
                id="rfq-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com"
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none transition focus:border-green-400 focus:ring-2 focus:ring-green-100"
              />
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="rfq-phone" className="block text-sm font-medium text-gray-700 mb-1">
                Phone <span className="text-red-500">*</span>
              </label>
              <input
                id="rfq-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+86 (or your country code)"
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none transition focus:border-green-400 focus:ring-2 focus:ring-green-100"
              />
            </div>
            <div>
              <label htmlFor="rfq-company" className="block text-sm font-medium text-gray-700 mb-1">
                Company
              </label>
              <input
                id="rfq-company"
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Your company name"
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none transition focus:border-green-400 focus:ring-2 focus:ring-green-100"
              />
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="rfq-product" className="block text-sm font-medium text-gray-700 mb-1">
                Product of Interest
              </label>
              <input
                id="rfq-product"
                type="text"
                value={productInterest}
                onChange={(e) => setProductInterest(e.target.value)}
                placeholder="e.g. Hot Rolled Strip, Pipe, H Beam"
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none transition focus:border-green-400 focus:ring-2 focus:ring-green-100"
              />
            </div>
            <div>
              <label
                htmlFor="rfq-quantity"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Estimated Quantity
              </label>
              <input
                id="rfq-quantity"
                type="text"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="e.g. 100 tons, 500 pieces"
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none transition focus:border-green-400 focus:ring-2 focus:ring-green-100"
              />
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="rfq-port" className="block text-sm font-medium text-gray-700 mb-1">
                Destination Port / City
              </label>
              <input
                id="rfq-port"
                type="text"
                value={destinationPort}
                onChange={(e) => setDestinationPort(e.target.value)}
                placeholder="e.g. Los Angeles, Hamburg, Singapore"
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none transition focus:border-green-400 focus:ring-2 focus:ring-green-100"
              />
            </div>
            <div>
              <label htmlFor="rfq-packing" className="block text-sm font-medium text-gray-700 mb-1">
                Packing Preference
              </label>
              <input
                id="rfq-packing"
                type="text"
                value={packing}
                onChange={(e) => setPacking(e.target.value)}
                placeholder="e.g. Standard export packing, bulk, bundled"
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none transition focus:border-green-400 focus:ring-2 focus:ring-green-100"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rfq-message" className="block text-sm font-medium text-gray-700 mb-1">
              Detailed Requirements
            </label>
            <textarea
              id="rfq-message"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Specs, material grade, dimensions, delivery timeline, destination port, packing, or any special requirements..."
              className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none transition focus:border-green-400 focus:ring-2 focus:ring-green-100 resize-y"
            />
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
            <input
              type="checkbox"
              checked={privacyAccepted}
              onChange={(event) => setPrivacyAccepted(event.target.checked)}
              required
              className="mt-0.5 h-4 w-4 shrink-0 accent-green-600"
            />
            <span className="leading-6">
              I agree that my contact details and inquiry may be used to respond to this request as
              described in the{" "}
              <Link
                href="/privacy"
                className="font-medium text-green-700 underline underline-offset-2"
              >
                Privacy Policy
              </Link>
              .
            </span>
          </label>

          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,.pdf"
              onChange={(e) => {
                const nextFile = e.target.files?.[0] || null;
                if (nextFile && nextFile.size > 10 * 1024 * 1024) {
                  setError("The attachment must be 10 MB or smaller.");
                  e.target.value = "";
                  setFile(null);
                  return;
                }
                setError("");
                setFile(nextFile);
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-4 py-2 text-sm text-gray-600 hover:border-gray-300 hover:bg-gray-100 transition"
            >
              <Paperclip size={16} />
              {file ? file.name : "Attach file (RFQ, drawing, or photo)"}
            </button>
            {file && (
              <button
                type="button"
                onClick={() => setFile(null)}
                className="ml-2 inline-flex items-center gap-1 text-xs text-red-500 hover:text-red-600"
              >
                <X size={14} /> Remove
              </button>
            )}
          </div>

          {error && <p className="text-sm text-red-500 bg-red-50 rounded-xl px-4 py-2">{error}</p>}

          <button
            type="submit"
            disabled={submitting || !privacyAccepted}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-green-600 px-6 py-3 text-sm font-bold text-white hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition shadow-lg shadow-green-200"
          >
            {submitting ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                Submitting...
              </>
            ) : (
              <>
                <Send size={18} />
                Send Inquiry
              </>
            )}
          </button>
        </form>
      </div>
    </section>
  );
}
