"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Code2,
  Cpu,
  Database,
  FileSpreadsheet,
  Flame,
  Layers,
  Moon,
  Sun,
  Terminal,
  User,
} from "lucide-react";
import { useProgress } from "@/context/ProgressContext";
import { useTheme } from "@/context/ThemeContext";
import { TASKS } from "@/data/course";

const NAV_ITEMS = [
  { href: "/", label: "Курсы", icon: Layers },
  { href: "/tasks", label: "Задания", icon: Code2 },
  { href: "/sandbox", label: "Песочница", icon: Terminal },
  { href: "/cheatsheet", label: "Шпаргалки", icon: FileSpreadsheet },
  { href: "/profile", label: "Профиль", icon: User },
];

export function Navbar() {
  const pathname = usePathname();
  const { completedTasks, xp, profile, streakDays, hydrated, dbConnected } = useProgress();
  const { theme, setTheme } = useTheme();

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
                Go · SQL · Next.js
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

        <div className="flex items-center gap-2">
          {hydrated && (
            <>
              <div
                title={dbConnected ? "Прогресс сохраняется в SQLite (data/goforge.db)" : "Локальный режим"}
                className="hidden items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] text-[var(--text-muted)] xl:flex"
              >
                <Database className="h-3 w-3 text-[var(--accent-success)]" />
                <span>SQLite</span>
              </div>

              {streakDays > 0 && (
                <div className="hidden items-center gap-1 rounded-full border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--accent-primary)] sm:flex">
                  <Flame className="h-3.5 w-3.5" />
                  {streakDays}д
                </div>
              )}

              <Link
                href="/profile"
                className="hidden items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] py-1 pr-3 pl-1.5 text-xs transition-colors hover:border-[var(--accent-primary-border)] sm:flex"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--bg-elevated)] text-sm">
                  {profile.avatarEmoji}
                </span>
                <span className="max-w-[110px] truncate font-semibold text-[var(--text-primary)]">
                  {profile.name}
                </span>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  {completedTasks.size}/{TASKS.length} · {xp} XP
                </span>
              </Link>
            </>
          )}

          <div
            className="flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-[11px]"
            title="Переключение цветовой темы"
          >
            <button
              type="button"
              onClick={() => setTheme("dark")}
              title="Тёплый графит"
              className={`flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors ${
                theme === "dark"
                  ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Moon className="h-3 w-3" />
              <span className="hidden xl:inline">Графит</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme("crimson")}
              title="Мягкий бордо (тема Next.js)"
              className={`flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors ${
                theme === "crimson"
                  ? "bg-[var(--accent-crimson-soft)] text-[var(--accent-crimson)]"
                  : "text-[var(--text-muted)] hover:text-[var(--accent-crimson)]"
              }`}
            >
              <span className="h-2.5 w-2.5 rounded-full bg-[#cf7d7f]" />
              <span className="hidden xl:inline">Бордо</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme("light")}
              title="Бумажная светлая"
              className={`flex items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors ${
                theme === "light"
                  ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Sun className="h-3 w-3" />
              <span className="hidden xl:inline">Бумага</span>
            </button>
          </div>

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
