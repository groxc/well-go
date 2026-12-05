import type { Metadata } from "next";
import { Suspense } from "react";
import { Inter, JetBrains_Mono } from "next/font/google";
import { Navbar } from "@/components/Navbar";
import { ProgressProvider } from "@/context/ProgressContext";
import { ThemeProvider } from "@/context/ThemeContext";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "cyrillic"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin", "cyrillic"],
});

export const metadata: Metadata = {
  title: "GoForge — Интерактивный курс Go Backend (PG L1–L4, HTTP, Protobuf, gRPC)",
  description:
    "Плотный практический курс Golang для разработчиков: internals map/for/if, PostgreSQL уровни 1–4 (database/sql, pgx/v5, sqlc, PgBouncer), net/http 1.22+, Protobuf и gRPC со встроенным VS Code редактором и реальным компилятором Go.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ru"
      data-theme="dark"
      className={`${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[var(--bg-canvas)] font-sans text-[var(--text-primary)] selection:bg-[var(--accent-primary-soft)] selection:text-[var(--text-primary)]">
        <ThemeProvider>
          <ProgressProvider>
            <div className="flex min-h-screen flex-col">
              <Suspense
                fallback={
                  <header className="sticky top-0 z-40 h-14 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95" />
                }
              >
                <Navbar />
              </Suspense>
              <main className="flex-1">{children}</main>
            </div>
          </ProgressProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
