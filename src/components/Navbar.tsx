"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Code2,
  Cpu,
  FileSpreadsheet,
  Layers,
  Moon,
  Sun,
  Terminal,
  Trophy,
} from "lucide-react";
import { useProgress } from "@/context/ProgressContext";
import { useTheme } from "@/context/ThemeContext";
import { TASKS } from "@/data/course";

const NAV_ITEMS = [
  { href: "/", label: "Курс", icon: Layers },
  { href: "/tasks", label: "Все задания", icon: Code2 },
  { href: "/sandbox", label: "Песочница Go", icon: Terminal },
  { href: "/cheatsheet", label: "Шпаргалки", icon: FileSpreadsheet },
];

export function Navbar() {
  const pathname = usePathname();
  const { completedTasks, xp, totalXp, rank, hydrated } = useProgress();
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between px-4 lg:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="group flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] transition-colors group-hover:bg-[var(--accent-primary)] group-hover:text-[var(--bg-canvas)]">
              <Cpu className="h-4 w-4 stroke-[2.2]" />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-bold tracking-tight text-[var(--text-primary)]">
                Go<span className="text-[var(--accent-primary)]">Forge</span>
              </span>
              <span className="text-[10px] font-medium tracking-wider text-[var(--text-muted)] uppercase">
                Backend Study · Go 1.26
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/"
                  ? pathname === "/" || pathname.startsWith("/modules")
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {hydrated && (
            <>
              <div className="hidden items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1 text-xs sm:flex">
                <BookOpen className="h-3.5 w-3.5 text-[var(--accent-go)]" />
                <span className="font-mono font-medium text-[var(--text-primary)]">
                  {completedTasks.size}/{TASKS.length}
                </span>
                <span className="text-[var(--text-muted)]">задач</span>
              </div>

              <div
                className={`hidden items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium lg:flex ${rank.badgeColor}`}
              >
                <Trophy className="h-3.5 w-3.5" />
                <span>{rank.title}</span>
                <span className="font-mono opacity-85">· {xp}/{totalXp} XP</span>
              </div>
            </>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            title={theme === "dark" ? "Включить бумажную светлую тему" : "Включить тёплую тёмную тему"}
            className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            {theme === "dark" ? (
              <>
                <Sun className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span className="hidden xl:inline">Бумага</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-[var(--accent-go)]" />
                <span className="hidden xl:inline">Графит</span>
              </>
            )}
          </button>

          {/* Mobile quick links */}
          <div className="flex items-center gap-1 md:hidden">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  className="rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                >
                  <Icon className="h-4 w-4" />
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </header>
  );
}
