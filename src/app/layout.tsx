import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/onest";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Маржа — где деньги в ассортименте",
    template: "%s — Маржа",
  },
  description:
    "Аудит прибыльности SKU: полная прибыль после аренды, сборки, доставки и возвратов. Управленческая оценка, а не бухгалтерская отчётность.",
  applicationName: "Маржа",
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
