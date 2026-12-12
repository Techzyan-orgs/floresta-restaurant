"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id: string) => void;
      remove: (id: string) => void;
    };
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** True when the bot check is shown (the server requires it in production). */
export const TURNSTILE_ENABLED = !!SITE_KEY;

export interface TurnstileHandle {
  /** Turnstile tokens are single-use: call after every submission that didn't succeed. */
  reset: () => void;
}

/**
 * Cloudflare Turnstile bot check for the public forms. Renders nothing unless
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY is set. `action` must match what the API
 * route verifies ("checkout", "booking", "optin"), so a token solved for one
 * form can't be used on another.
 */
export function TurnstileWidget({
  action,
  onToken,
  ref,
}: {
  action: "checkout" | "booking" | "optin" | "login";
  onToken: (token: string | null) => void;
  ref?: Ref<TurnstileHandle>;
}) {
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useImperativeHandle(
    ref,
    () => ({
      reset: () => {
        onTokenRef.current(null);
        if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current);
      },
    }),
    []
  );

  useEffect(() => {
    if (!SITE_KEY || !container.current) return;
    let cancelled = false;

    const render = () => {
      if (cancelled || !container.current || !window.turnstile || widgetId.current) return;
      widgetId.current = window.turnstile.render(container.current, {
        sitekey: SITE_KEY,
        action,
        theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
        "refresh-expired": "auto",
        callback: (token: string) => onTokenRef.current(token),
        "expired-callback": () => onTokenRef.current(null),
        "error-callback": () => onTokenRef.current(null),
      });
    };

    if (window.turnstile) {
      render();
    } else {
      let script = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
      if (!script) {
        script = document.createElement("script");
        script.src = SCRIPT_SRC;
        script.async = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", render, { once: true });
    }

    return () => {
      cancelled = true;
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [action]);

  if (!SITE_KEY) return null;
  return <div ref={container} className="flex min-h-[65px] justify-center" />;
}
