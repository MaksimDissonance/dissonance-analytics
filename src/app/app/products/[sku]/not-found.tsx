import Link from "next/link";
import { ArrowLeft, PackageX } from "lucide-react";

/** 404 внутри каталога: артикул не найден в активном расчёте. */
export default function SkuNotFound() {
  return (
    <div className="container-page py-6 sm:py-10">
      <div className="card mx-auto max-w-2xl px-5 py-12 text-center sm:px-10 sm:py-14">
        <span
          className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-accent-soft text-accent-soft-ink"
          aria-hidden="true"
        >
          <PackageX size={28} />
        </span>
        <p className="eyebrow mt-5">Карточка товара</p>
        <h1 className="mt-2 text-[1.9rem] leading-[1.06] text-ink sm:text-4xl">
          Такого товара нет в расчёте
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted sm:text-base">
          Возможно, артикул изменился или товар выведен из ассортимента. Все доступные товары — в
          каталоге.
        </p>
        <Link href="/app/products" className="btn btn-primary mt-6">
          <ArrowLeft size={16} aria-hidden="true" />
          Ко всем товарам
        </Link>
      </div>
    </div>
  );
}
