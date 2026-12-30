export function TabSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading view">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-[92px] rounded-lg border border-slate-200 bg-white p-5"
          >
            <div className="h-3 w-24 rounded bg-slate-100" />
            <div className="mt-4 h-7 w-16 rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="h-12 border-b border-slate-200 px-5" />
        {[0, 1, 2, 3, 4].map((row) => (
          <div
            key={row}
            className="flex h-11 items-center gap-4 border-b border-slate-100 px-5 last:border-b-0"
          >
            <div className="h-3.5 w-24 rounded bg-slate-100" />
            <div className="h-3.5 flex-1 rounded bg-slate-100" />
            <div className="h-3.5 w-20 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    </div>
  );
}
