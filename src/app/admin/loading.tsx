export default function AdminLoading() {
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
        <div className="flex items-center justify-between">
          <div className="w-48 h-6 rounded bg-gray-200 animate-pulse" />
          <div className="w-24 h-8 rounded bg-gray-200 animate-pulse" />
        </div>
        <div className="w-full h-64 rounded-xl bg-gray-100 animate-pulse" />
        <div className="w-48 h-6 rounded bg-gray-200 animate-pulse mt-8" />
        <div className="space-y-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="w-full h-16 rounded-lg bg-gray-100 animate-pulse" />
          ))}
        </div>
      </div>
    </div>
  );
}
