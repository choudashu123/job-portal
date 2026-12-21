"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BriefcaseBusiness, LogIn, LogOut, Menu, Plus, Search, X } from "lucide-react";
import { applyClientInstance } from "@/components/CartoonMascots";
import {
  type AppInstance,
  INSTANCE_COOKIE,
  getInstanceChromeMeta,
  resolveAppInstance,
} from "@/lib/instance";

const BASE_LINKS = [
  { href: "/jobs", label: "Jobs" },
  { href: "/seeker", label: "Seeker" },
  { href: "/employer", label: "Employer" },
] as const;

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export function Header({
  appName,
  userEmail,
  isAdmin,
  isDemoMode,
  initialInstance,
}: {
  appName: string;
  userEmail: string | null;
  isAdmin: boolean;
  isDemoMode: boolean;
  initialInstance: AppInstance;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const menuRef = useRef<HTMLUListElement>(null);
  const [instance, setInstance] = useState<AppInstance>(initialInstance);
  const [legacyMenuOpen, setLegacyMenuOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const resolved = resolveAppInstance({
      pathname,
      modeParam: params.get("mode"),
      nextParam: params.get("next"),
      cookieValue: readCookie(INSTANCE_COOKIE),
    });
    setInstance(resolved);
    applyClientInstance(resolved);
    setLegacyMenuOpen(false);
    const menuEl = menuRef.current as (HTMLUListElement & { hidePopover?: () => void }) | null;
    try {
      menuEl?.hidePopover?.();
    } catch {
      // Ignore if popover is not open
    }
  }, [pathname]);

  const meta = getInstanceChromeMeta(instance);
  const links: Array<{ href: string; label: string }> = [
    ...BASE_LINKS,
    ...(isAdmin || isDemoMode ? [{ href: "/admin", label: "Admin" }] : []),
    ...(userEmail || isDemoMode ? [{ href: "/account", label: "Account" }] : []),
  ];

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  function switchInstance(target: "seeker" | "employer") {
    applyClientInstance(target);
    setInstance(target);
    router.push(target === "seeker" ? "/jobs" : "/employer");
  }

  function handleMenuButtonClick() {
    if (typeof HTMLElement !== "undefined" && !("popover" in HTMLElement.prototype)) {
      setLegacyMenuOpen((prev) => !prev);
    }
  }

  return (
    <header className="bg-white/95 backdrop-blur-md border-b-2 border-[#0b1220] sticky top-0 z-30">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
        <Link
          href="/"
          onClick={() => applyClientInstance("portal")}
          className="flex items-center gap-2 font-black text-[#0b1220] text-sm sm:text-lg tracking-tight shrink-0 group"
        >
          <span
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl border-2 border-[#0b1220] shadow-[2px_2px_0_#0b1220] flex items-center justify-center transition-transform group-hover:-translate-y-0.5"
            style={{ background: "var(--accent-fill)", color: "var(--accent-fill-ink)" }}
          >
            <BriefcaseBusiness className="w-4 h-4 sm:w-4.5 sm:h-4.5" aria-hidden="true" />
          </span>
          <span className="flex items-center gap-1.5">
            <span>{appName}</span>
            <span
              className="text-[11px] font-extrabold uppercase tracking-wider border border-[#0b1220] rounded-full px-2 py-0.5 hidden sm:inline-block"
              style={{ background: "var(--accent-soft)", color: "#0b1220" }}
            >
              {meta.badge}
            </span>
          </span>
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-1.5 sm:gap-2 text-sm">
          {/* Desktop Navigation Links */}
          <div className="hidden lg:flex items-center gap-1">
            {links.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`px-3 py-1.5 rounded-xl whitespace-nowrap font-bold transition ${
                    active
                      ? "border-2 border-[#0b1220] text-[#0b1220] shadow-[2px_2px_0_#0b1220]"
                      : "text-slate-700 hover:text-[#0b1220] hover:bg-slate-100"
                  }`}
                  style={active ? { background: "var(--accent-soft)" } : undefined}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          {/* Instant Seeker ↔ Employer Instance Pill */}
          <div
            role="group"
            aria-label="Switch portal mode"
            className="inline-flex items-center rounded-xl border-2 border-[#0b1220] bg-slate-100 p-0.5 text-[11px] sm:text-xs font-extrabold shrink-0"
          >
            <button
              type="button"
              onClick={() => switchInstance("seeker")}
              aria-pressed={instance === "seeker"}
              className={`px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer ${
                instance === "seeker"
                  ? "bg-[#38bdf8] text-[#06213e] shadow-[1.5px_1.5px_0_#0b1220] border border-[#0b1220]"
                  : "text-slate-700 hover:text-[#0b1220]"
              }`}
            >
              Seeker
            </button>
            <button
              type="button"
              onClick={() => switchInstance("employer")}
              aria-pressed={instance === "employer"}
              className={`px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer ${
                instance === "employer"
                  ? "bg-[#db2777] text-white shadow-[1.5px_1.5px_0_#0b1220] border border-[#0b1220]"
                  : "text-slate-700 hover:text-[#0b1220]"
              }`}
            >
              Employer
            </button>
          </div>

          {/* Desktop Auth Link */}
          {!isDemoMode &&
            (userEmail ? (
              <form action="/auth/signout" method="POST" className="hidden lg:block">
                <button
                  type="submit"
                  title={`Signed in as ${userEmail}`}
                  className="px-2.5 py-1.5 rounded-xl text-slate-700 hover:text-[#0b1220] hover:bg-slate-100 inline-flex items-center gap-1 whitespace-nowrap font-semibold cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden xl:inline">Sign out</span>
                </button>
              </form>
            ) : (
              <Link
                href={instance === "employer" ? "/login?next=/employer" : "/login"}
                className="hidden lg:inline-flex px-2.5 py-1.5 rounded-xl text-slate-700 hover:text-[#0b1220] hover:bg-slate-100 items-center gap-1 whitespace-nowrap font-bold"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign in</span>
              </Link>
            ))}

          {/* Context-Tuned Primary CTA (desktop inline; mobile/tablet sits inside Menu popover) */}
          <Link
            href={meta.ctaHref}
            className="btn-primary hidden lg:inline-flex !py-1.5 !px-3.5 whitespace-nowrap"
          >
            {instance === "seeker" ? (
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Plus className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{meta.ctaLabel}</span>
          </Link>

          {/* Mobile & Tablet Popover Menu Trigger */}
          <button
            type="button"
            popoverTarget="mobile-site-menu"
            popoverTargetAction="toggle"
            aria-controls="mobile-site-menu"
            onClick={handleMenuButtonClick}
            className="site-menu-btn lg:hidden inline-flex items-center gap-1 rounded-xl border-2 border-[#0b1220] bg-white px-2.5 py-1.5 text-xs font-extrabold text-[#0b1220] shadow-[2px_2px_0_#0b1220] cursor-pointer"
          >
            <Menu className="w-4 h-4" aria-hidden="true" />
            <span>Menu</span>
          </button>

          <ul
            id="mobile-site-menu"
            ref={menuRef}
            popover="auto"
            className={`site-menu-popover space-y-1.5 ${legacyMenuOpen ? ":popover-open" : ""}`}
          >
            <li className="flex items-center justify-between px-2 pb-1.5 border-b border-slate-200">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                {meta.badge}
              </span>
              <button
                type="button"
                popoverTarget="mobile-site-menu"
                popoverTargetAction="hide"
                onClick={() => setLegacyMenuOpen(false)}
                aria-label="Close menu"
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </li>
            {links.map((item) => {
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`block px-3 py-2 rounded-xl font-bold text-sm ${
                      active
                        ? "border-2 border-[#0b1220] text-[#0b1220]"
                        : "text-slate-800 hover:bg-slate-100"
                    }`}
                    style={active ? { background: "var(--accent-soft)" } : undefined}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
            {!isDemoMode && (
              <li>
                {userEmail ? (
                  <form action="/auth/signout" method="POST">
                    <button
                      type="submit"
                      className="w-full text-left px-3 py-2 rounded-xl font-bold text-sm text-slate-800 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                      Sign out ({userEmail})
                    </button>
                  </form>
                ) : (
                  <Link
                    href={instance === "employer" ? "/login?next=/employer" : "/login"}
                    className="block px-3 py-2 rounded-xl font-bold text-sm text-slate-800 hover:bg-slate-100"
                  >
                    Sign in
                  </Link>
                )}
              </li>
            )}
            <li className="pt-1">
              <Link href={meta.ctaHref} className="btn-primary w-full">
                {meta.ctaLabel}
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
