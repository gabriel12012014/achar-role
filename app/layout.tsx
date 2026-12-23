import type { Metadata } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/manrope";
import "./globals.css";

export const metadata: Metadata = {
  title: "Achar Rolê • São Paulo",
  description: "Compare o tempo de transporte público de dois pontos de partida e encontre um rolê no meio do caminho em São Paulo.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
