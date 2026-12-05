export default function Loading() {
  return (
    <div className="shell py-10">
      <div className="space-y-4">
        <div className="skeleton h-4 w-32" />
        <div className="skeleton h-10 w-2/3 max-w-xl" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="skeleton h-28" />
          ))}
        </div>
        <div className="skeleton h-10 w-72" />
        <div className="grid gap-4 xl:grid-cols-5">
          <div className="skeleton h-[420px] xl:col-span-3" />
          <div className="skeleton h-[420px] xl:col-span-2" />
        </div>
        <div className="skeleton h-[420px]" />
      </div>
    </div>
  );
}
