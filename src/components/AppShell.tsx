"use client";

import { usePathname } from "next/navigation";

export function AppShell({
  initialPathname,
  children,
  footer,
}: {
  initialPathname: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  const pathname = usePathname() || initialPathname;
  const isPureGateway = pathname === "/";

  if (isPureGateway) {
    return (
      <main className="flex-1 w-full min-h-0 flex flex-col">
        {children}
      </main>
    );
  }

  return (
    <>
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {children}
      </main>
      {footer}
    </>
  );
}
