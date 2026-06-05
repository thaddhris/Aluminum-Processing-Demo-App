import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet, Link, createRootRouteWithContext, useRouter, HeadContent, Scripts,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import appCss from "../styles.css?url";
import "@faclon-labs/design-sdk/styles.css";
import { ThemeProvider } from "@/lib/theme";
import { PersonaProvider } from "@/lib/persona";
import { ShiftProvider } from "@/lib/shift";
import { AppSidebar } from "@/components/AppSidebar";
import { Breadcrumb } from "@/components/Breadcrumb";
import { PersonaLandingRedirect } from "@/components/PersonaLandingRedirect";
import { ShiftSelector } from "@/components/ShiftSelector";
import { LastUpdated } from "@/components/LastUpdated";
import { Toaster } from "@/components/ui/sonner";
// import { ProfileSwitcher } from "@/components/ProfileSwitcher";
import { ThemeToggle } from "@/components/ThemeToggle";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold">Page not found</h2>
        <div className="mt-6">
          <Link to="/" className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Go home</Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">This page didn't load</h1>
        <p className="mt-2 text-sm text-muted-foreground">{error.message}</p>
        <div className="mt-6 flex justify-center gap-2">
          <button onClick={() => { router.invalidate(); reset(); }} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Try again</button>
          <a href="/" className="rounded-md border px-4 py-2 text-sm">Home</a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "FMCG MES — Operations Console" },
      { name: "description", content: "Manufacturing Execution System for FMCG: BPR, OEE, downtime, rejection and live shop-floor visibility." },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head><HeadContent /></head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const [collapsed, setCollapsed] = useState(true);

  // Hydrate from localStorage after mount (SSR-safe). Default = collapsed.
  useEffect(() => {
    const saved = typeof window !== "undefined" ? window.localStorage.getItem("sidebar-collapsed") : null;
    if (saved === "0") setCollapsed(false);
    else if (saved === "1") setCollapsed(true);
  }, []);

  const toggle = () => {
    setCollapsed((c) => {
      const next = !c;
      try { window.localStorage.setItem("sidebar-collapsed", next ? "1" : "0"); } catch {}
      return next;
    });
  };

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <PersonaProvider>
          <ShiftProvider>
            <PersonaLandingRedirect />
            {/* h-full (= 100% of body, which is 100% of html, which is iframe
                viewport height) — works identically standalone and inside an
                iframe, where 100vh would create a feedback loop if the iframe
                is auto-sized to content. overflow-hidden + min-h-0 below
                terminate the flex chain so ResizeObserver can't ratchet. */}
            <div className="flex h-full w-full bg-background text-foreground overflow-hidden">
              <AppSidebar collapsed={collapsed} />
              <div className="flex-1 flex flex-col min-w-0 min-h-0">
                <Header collapsed={collapsed} onToggle={toggle} />
                <Breadcrumb />
                <main className="flex-1 min-w-0 min-h-0 overflow-y-auto">
                  <Outlet />
                </main>
              </div>
            </div>
            <Toaster richColors position="top-right" />
          </ShiftProvider>
        </PersonaProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

function Header({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  return (
    <header className="h-14 border-b border-border bg-surface/80 backdrop-blur sticky top-0 z-30 flex items-center px-4 gap-3">
      <button
        onClick={onToggle}
        className="hidden md:inline-flex size-8 items-center justify-center rounded-md hover:bg-accent hover:text-accent-foreground transition"
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      >
        {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
      </button>
      <ShiftSelector />
      <div className="ml-auto flex items-center gap-3">
        <LastUpdated />
        <ThemeToggle />
      </div>
    </header>
  );
}
