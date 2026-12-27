/** Скелетон загрузки для лендинга. */
export default function RootLoading() {
  return (
    <div className="container-page pt-5 sm:pt-8" aria-busy="true" aria-live="polite">
      <span className="sr-only">Загружаем страницу…</span>
      <div className="hero-panel grid gap-10 px-5 py-8 sm:px-8 sm:py-11 lg:grid-cols-2 lg:px-12 lg:py-16">
        <div className="space-y-5">
          <div className="skeleton h-7 w-56 rounded-full" />
          <div className="skeleton h-14 w-full max-w-lg" />
          <div className="skeleton h-14 w-2/3 max-w-sm" />
          <div className="skeleton h-5 w-full max-w-xl" />
          <div className="flex flex-wrap gap-3">
            <div className="skeleton h-[52px] w-56 rounded-full" />
            <div className="skeleton h-[52px] w-44 rounded-full" />
          </div>
          <div className="flex gap-8 pt-2">
            <div className="skeleton h-12 w-24" />
            <div className="skeleton h-12 w-24" />
            <div className="skeleton h-12 w-28" />
          </div>
        </div>
        <div className="skeleton mx-auto h-[340px] w-full max-w-[420px] rounded-[24px]" />
      </div>
    </div>
  );
}
