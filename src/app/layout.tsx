import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/onest";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Диссонанс Analytics — где деньги в ассортименте",
    template: "%s — Диссонанс Analytics",
  },
  description:
    "Прибыль по каждому товару: что остаётся после закупки, аренды, сборки, доставки и возвратов. Управленческая оценка, а не бухгалтерская отчётность.",
  applicationName: "Диссонанс Analytics",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f7f8fa",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
