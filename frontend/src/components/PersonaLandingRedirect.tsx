import { useEffect, useRef } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { usePersona, PERSONAS } from "@/lib/persona";

/**
 * One-shot: after the persona is hydrated from localStorage, if the user
 * landed on "/" (the default URL) and the persona's default route is
 * something else, send them there. Fires once per app load — afterwards
 * the user can navigate back to "/" freely without being bounced.
 */
export function PersonaLandingRedirect() {
  const { persona, hydrated } = usePersona();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const done = useRef(false);

  useEffect(() => {
    if (!hydrated || done.current) return;
    done.current = true;
    if (pathname !== "/") return;
    const target = PERSONAS[persona].defaultRoute;
    if (target !== "/") navigate({ to: target, replace: true });
  }, [hydrated, persona, pathname, navigate]);

  return null;
}
