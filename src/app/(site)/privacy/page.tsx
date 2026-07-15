import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy | GXT Steel Hub",
  description: "How GXT Steel Hub collects and uses information submitted through this website.",
  alternates: { canonical: "https://mysteelhub.com/privacy" },
};

const sections = [
  {
    title: "Information We Collect",
    body: "When you request a quote or contact us, we may collect your name, company, email address, phone number, product requirements, destination, messages, and files you choose to provide. We may also process basic technical information needed for security and website operation, such as IP address and browser data.",
  },
  {
    title: "How We Use Information",
    body: "We use this information to review your requirements, prepare and discuss quotations, respond to questions, coordinate potential orders and delivery, protect the website from abuse, and maintain business records related to your inquiry.",
  },
  {
    title: "Sharing and International Processing",
    body: "We do not sell your personal information. We may share information with service providers or business partners only when reasonably necessary to respond to your request, operate the website, arrange sourcing or delivery, comply with law, or protect our rights. Your information may be processed in China and other locations involved in the requested transaction.",
  },
  {
    title: "Retention and Security",
    body: "We retain inquiry information only for as long as reasonably needed for quotation, transaction, legal, security, and record-keeping purposes. We use reasonable technical and organizational safeguards, but no internet transmission or storage system can be guaranteed completely secure.",
  },
  {
    title: "Your Choices and Rights",
    body: "You may ask us to access, correct, or delete personal information connected with your inquiry, subject to applicable legal and business-record requirements. You may also choose not to submit optional information or attachments.",
  },
  {
    title: "Cookies and Website Data",
    body: "The website may use essential storage and limited analytics data to operate features, remember preferences, measure performance, and prevent abuse. Browser settings can be used to control cookies, although disabling essential storage may affect functionality.",
  },
];

export default function PrivacyPage() {
  return (
    <main className="bg-white py-12 sm:py-16">
      <article className="mx-auto w-full max-w-3xl px-5 sm:px-8">
        <p className="text-sm font-semibold text-green-700">Legal</p>
        <h1 className="mt-2 text-3xl font-bold text-gray-950 sm:text-4xl">Privacy Policy</h1>
        <p className="mt-3 text-sm text-gray-500">Last updated: July 15, 2026</p>

        <div className="mt-8 space-y-8 text-[15px] leading-7 text-gray-700">
          <p>
            This Privacy Policy explains how Tianjin Steel Xintong Trading Co., Ltd., operating the
            GXT Steel Hub website, handles information submitted by website visitors and prospective
            customers.
          </p>

          {sections.map((section) => (
            <section key={section.title}>
              <h2 className="text-xl font-semibold text-gray-950">{section.title}</h2>
              <p className="mt-2">{section.body}</p>
            </section>
          ))}

          <section>
            <h2 className="text-xl font-semibold text-gray-950">Contact Us</h2>
            <p className="mt-2">
              For privacy questions or requests, email{" "}
              <a
                className="font-medium text-green-700 underline"
                href="mailto:wangnazhao@gmail.com"
              >
                wangnazhao@gmail.com
              </a>{" "}
              or contact us through the details on our{" "}
              <Link className="font-medium text-green-700 underline" href="/contact">
                Contact / RFQ page
              </Link>
              .
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-gray-950">Policy Updates</h2>
            <p className="mt-2">
              We may update this policy when our website or business practices change. The date at
              the top of this page shows the latest revision.
            </p>
          </section>
        </div>
      </article>
    </main>
  );
}
