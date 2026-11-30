// Shown at once while a page fetches its data, so every tap feels instant.
export default function Loading() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="mb-2 h-8 w-48 rounded-lg bg-[#E6E2D9]" />
      <div className="mb-6 h-4 w-64 rounded bg-[#EEEBE3]" />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-24 rounded-[14px] bg-[#EAE6DC]" />)}
      </div>
      <div className="h-64 rounded-[14px] bg-[#EAE6DC]" />
    </div>
  );
}
