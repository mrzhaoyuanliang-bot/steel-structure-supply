"use client";

import { useEffect } from "react";

type ErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function RootError({ error, reset }: ErrorProps) {
  useEffect(() => {
    console.error("App route error:", error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[50vh] w-full max-w-3xl flex-col items-center justify-center px-6 py-16 text-center">
      <p className="text-sm font-medium text-green-700">Something went wrong</p>
      <h2 className="mt-3 text-2xl font-bold text-gray-900">We could not complete this request</h2>
      <p className="mt-3 max-w-xl text-sm leading-6 text-gray-600">
        Please try again. If the problem continues, return to the home page or contact our team.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-full bg-green-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-green-700"
        >
          Try Again
        </button>
        <button
          type="button"
          onClick={() => window.location.assign("/")}
          className="rounded-full border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 transition hover:border-gray-400 hover:text-gray-900"
        >
          Back to Home
        </button>
      </div>
    </div>
  );
}
