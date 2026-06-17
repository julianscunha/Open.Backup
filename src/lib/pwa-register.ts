// Guarded service worker registration. Follows the Lovable PWA skill:
// never register in dev, inside the Lovable editor iframe, on any Lovable
// preview/host, or when `?sw=off` is set. In any of those cases, unregister
// any existing /sw.js so stale SWs don't keep serving the app.

const SW_URL = "/sw.js";

function isLovableHost(hostname: string): boolean {
  if (hostname.startsWith("id-preview--") || hostname.startsWith("preview--")) return true;
  if (hostname === "lovableproject.com" || hostname.endsWith(".lovableproject.com")) return true;
  if (hostname === "lovableproject-dev.com" || hostname.endsWith(".lovableproject-dev.com")) return true;
  if (hostname === "beta.lovable.dev" || hostname.endsWith(".beta.lovable.dev")) return true;
  return false;
}

function isRefused(): boolean {
  if (typeof window === "undefined") return true;
  if (!("serviceWorker" in navigator)) return true;
  if (!import.meta.env.PROD) return true;
  try {
    if (window.top !== window.self) return true;
  } catch {
    return true;
  }
  if (isLovableHost(window.location.hostname)) return true;
  if (new URLSearchParams(window.location.search).has("sw") &&
      new URLSearchParams(window.location.search).get("sw") === "off") return true;
  return false;
}

async function unregisterMatching(): Promise<void> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    for (const reg of regs) {
      const scriptURL = reg.active?.scriptURL ?? reg.installing?.scriptURL ?? reg.waiting?.scriptURL ?? "";
      if (scriptURL.endsWith(SW_URL)) {
        await reg.unregister();
      }
    }
  } catch {
    // ignore
  }
}

export async function registerPWA(): Promise<void> {
  if (isRefused()) {
    await unregisterMatching();
    return;
  }
  try {
    await navigator.serviceWorker.register(SW_URL, { scope: "/" });
  } catch (err) {
    // SW registration failures are non-fatal
    console.warn("[pwa] registration failed", err);
  }
}