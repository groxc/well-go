import Link from "next/link";
import { ArrowRight, FileSpreadsheet } from "lucide-react";
import { CHEATSHEET_SECTIONS } from "@/data/cheatsheets";

export default function CheatSheetPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 lg:px-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-extrabold text-[var(--text-primary)] lg:text-3xl">
            <FileSpreadsheet className="h-7 w-7 text-[var(--accent-primary)]" />
            Шпаргалка Go Backend Архитектора
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            Выжимка продакшн-паттернов: уровни PostgreSQL, таблица SQLSTATE → HTTP/gRPC, грабли map/for/if и чек-лист запуска серверов.
          </p>
        </div>
        <Link
          href="/tasks"
          className="flex items-center gap-1.5 rounded-xl border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-4 py-2 text-xs font-semibold text-[var(--accent-primary)] hover:brightness-105"
        >
          К заданиям
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="space-y-8">
        {CHEATSHEET_SECTIONS.map((sec) => (
          <section
            key={sec.id}
            className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          >
            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <span className="rounded-md border border-[var(--accent-go-border)] bg-[var(--accent-go-soft)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--accent-go)]">
                  {sec.badge}
                </span>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">{sec.title}</h2>
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{sec.description}</p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                  <tr>
                    {sec.headers.map((h) => (
                      <th key={h} className="border-b border-[var(--border-subtle)] px-5 py-3 font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {sec.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-[var(--bg-subtle)]">
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className={`px-5 py-3.5 ${
                            cIdx === 0
                              ? "font-mono text-xs font-semibold text-[var(--accent-go)]"
                              : "text-[var(--text-secondary)]"
                          }`}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
