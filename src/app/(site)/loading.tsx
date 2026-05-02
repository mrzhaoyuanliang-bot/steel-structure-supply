export default function SiteLoading() {
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="fixed top-0 left-0 w-full h-[68px] bg-white shadow-sm z-50 flex items-center px-4">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded-lg bg-gray-200 animate-pulse" />
          <div className="space-y-1.5">
            <div className="w-32 h-4 rounded bg-gray-200 animate-pulse" />
            <div className="w-24 h-3 rounded bg-gray-100 animate-pulse" />
          </div>
        </div>
      </div>

      <div className="pt-[68px]">
        <div className="w-full h-[420px] bg-gray-200 animate-pulse" />
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
        <div className="w-48 h-6 rounded bg-gray-200 animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-lg bg-gray-100 animate-pulse" />
          ))}
        </div>
        <div className="w-48 h-6 rounded bg-gray-200 animate-pulse mt-8" />
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-16 rounded-lg bg-gray-100 animate-pulse" />
          ))}
        </div>
      </div>
    </div>
  );
}
