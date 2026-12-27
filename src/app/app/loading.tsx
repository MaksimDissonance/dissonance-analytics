/** Скелетон загрузки для экрана «Обзор». */
export default function AppLoading() {
  return (
    <div className="container-page py-5 sm:py-8" aria-busy="true" aria-live="polite">
      <span className="sr-only">Загружаем обзор…</span>

      <div className="hero-panel grid gap-8 px-5 py-7 sm:px-8 sm:py-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-10 lg:px-12 lg:py-14">
        <div className="space-y-4">
          <div className="skeleton h-7 w-48 rounded-full" />
          <div className="skeleton h-12 w-full max-w-md" />
          <div className="skeleton h-12 w-3/4 max-w-sm" />
          <div className="skeleton h-5 w-full max-w-lg" />
          <div className="skeleton h-5 w-2/3 max-w-md" />
          <div className="flex flex-wrap gap-3 pt-2">
            <div className="skeleton h-[52px] w-60 rounded-full" />
            <div className="skeleton h-[52px] w-44 rounded-full" />
          </div>
          <div className="flex gap-7 pt-2">
            <div className="skeleton h-12 w-28" />
            <div className="skeleton h-12 w-28" />
            <div className="skeleton h-12 w-28" />
          </div>
        </div>
        <div className="skeleton mx-auto h-[330px] w-full max-w-[430px] rounded-[24px] lg:mx-0 lg:justify-self-end" />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:mt-6 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="card p-5">
            <div className="skeleton h-9 w-9 rounded-[12px]" />
            <div className="skeleton mt-4 h-3 w-24" />
            <div className="skeleton mt-3 h-6 w-32" />
            <div className="skeleton mt-3 h-3 w-full" />
          </div>
        ))}
      </div>

      <div className="mt-12 sm:mt-16">
        <div className="skeleton h-4 w-28" />
        <div className="skeleton mt-3 h-9 w-72 max-w-full" />
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div key={index} className="card h-[260px] p-6">
              <div className="flex items-center justify-between">
                <div className="skeleton h-8 w-12 rounded-full" />
                <div className="skeleton h-11 w-11 rounded-2xl" />
              </div>
              <div className="skeleton mt-5 h-5 w-4/5" />
              <div className="skeleton mt-3 h-4 w-full" />
              <div className="skeleton mt-2 h-4 w-2/3" />
              <div className="skeleton mt-6 h-16 w-full rounded-2xl" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
