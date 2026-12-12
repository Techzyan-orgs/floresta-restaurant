const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The "no active subscription" page both apps show when the platform switches a cafe off (migration 0009). */
export function inactivePage(name: string): string {
  const n = escape(name);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${n} · Website unavailable</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 24px; box-sizing: border-box;
    font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: #f4f5f4; color: #1f2a22; }
  main { max-width: 440px; text-align: center; background: #fff; border: 1px solid #e2e6e3; border-radius: 20px; padding: 36px 28px;
    box-shadow: 0 10px 30px -12px rgba(0,0,0,.15); }
  .icon { width: 52px; height: 52px; margin: 0 auto 16px; border-radius: 14px; display: grid; place-items: center; background: #fdecec; color: #b42318; }
  h1 { font-size: 1.35rem; margin: 0 0 8px; }
  p { margin: 0; line-height: 1.55; color: #55615a; font-size: .95rem; }
  .name { font-weight: 600; color: #1f2a22; }
  @media (prefers-color-scheme: dark) {
    body { background: #101412; color: #e8ece9; }
    main { background: #171d1a; border-color: #2a332e; }
    .icon { background: #3a1a1a; color: #f5a3a3; }
    p { color: #a9b3ad; } .name { color: #e8ece9; }
  }
</style>
</head>
<body>
<main>
  <div class="icon" aria-hidden="true">
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/></svg>
  </div>
  <h1>No active subscription</h1>
  <p>The website for <span class="name">${n}</span> is unavailable because its subscription is not active.</p>
</main>
</body>
</html>`;
}
