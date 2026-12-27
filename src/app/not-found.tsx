import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Logo } from "@/components/layout/Logo";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="site-header">
        <div className="container-page flex h-[68px] items-center">
          <Logo />
        </div>
      </header>

      <main className="container-page flex flex-1 items-center justify-center py-12">
        <div className="card relative w-full max-w-2xl overflow-hidden px-6 py-12 text-center sm:px-12 sm:py-16">
          <div
            className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full opacity-30 blur-3xl"
            style={{ background: "var(--accent-gradient)" }}
            aria-hidden="true"
          />
          <p className="relative text-[4.5rem] font-extrabold leading-none tracking-[-0.06em] text-accent num sm:text-[6rem]">
            404
          </p>
          <h1 className="relative mt-4 text-2xl text-ink sm:text-3xl">Такой страницы нет</h1>
          <p className="relative mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted sm:text-base">
            Возможно, ссылка устарела или раздел появится в следующем обновлении. Демо-расчёт и
            лендинг уже на месте.
          </p>
          <div className="relative mt-7 flex flex-col justify-center gap-3 min-[440px]:flex-row">
            <Link href="/" className="btn btn-outline">
              <ArrowLeft size={16} aria-hidden="true" />
              На главную
            </Link>
            <Link href="/app" className="btn btn-primary">
              Открыть демо-расчёт
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
