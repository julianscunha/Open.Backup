# Install Open Backup on Mobile

Open Backup is an installable PWA (Progressive Web App). No Play Store or App Store needed — just open the URL in your mobile browser.

## Android (Chrome, Edge, Brave, Samsung Internet)

1. Open the published app in your browser (e.g., `https://your-domain.com`).
2. Log in normally.
3. Tap the menu ⋮ (three dots) in the top-right corner.
4. Tap **"Install app"** or **"Add to home screen"**.
5. Confirm. Open Backup's icon now appears like any other app.

Some devices show Chrome's automatic banner "Add Open Backup to your home screen" — just tap **Install**.

When opened from the icon, the app runs full-screen (no address bar), identical to a native app.

## iOS (iPhone / iPad — Safari)

iOS **doesn't** show an automatic prompt. You must add it manually:

1. Open the app in **Safari** (Chrome on iOS doesn't allow PWA installation).
2. Tap the **Share** button (square with upward arrow).
3. Scroll down and tap **"Add to Home Screen"**.
4. Confirm the name ("Open Backup") and tap **Add**.

## Uninstall

- **Android**: press the icon → **Uninstall**.
- **iOS**: press the icon → **Remove App** → **Delete App**.

## Updates

UI updates arrive automatically on next open — the app reloads HTML from the server. Changes to `start_url`, `scope`, or `id` in the manifest require reinstalling.

## Known limitations

- **Partial offline mode**: the app shell (screens and lists already loaded) opens without network thanks to the service worker. File uploads/downloads still require a connection — they queue and auto-resume when network returns.
- **No native biometrics**: device-level unlock uses this device's `IndexedDB` (auto-unlock). The key never leaves the browser.
- **Large uploads**: files above ~1 GiB may hit WebView memory limits on older Android devices. Behavior is the same as Chrome desktop/mobile.
- **No push notifications**: not implemented yet.

## Validation checklist for Android

Steps to validate your installation after publishing:

1. **First**: service worker only registers in published production (`bun build` + deploy) — it's intentionally blocked in dev (`bun dev`). Always test on the published domain.
2. **Lighthouse PWA**: Chrome desktop → DevTools → Lighthouse → "Progressive Web App" → "Analyze page load". Score should show "Installable" with no manifest or icon errors.
3. **Installation**: on mobile, open the published URL and install via ⋮ → "Install app". Open Backup's icon appears in your app drawer.
4. **Open from icon — logged-in flow**: while logged in, tap the icon. Should go directly to `/dashboard` full-screen with no address bar.
5. **Open from icon — expired session**: if session expires, should go to `/auth?redirect=/dashboard` and after login, return to `/dashboard`.
6. **Deep link**: open `https://your-domain.com/files` on Chrome with the app already installed. Android asks if you want to open in the app; tapping it takes you directly to `/files` (or prompts login, then redirects to `/files`).
7. **Offline shell**: with the app open, enable airplane mode and navigate between previously-visited screens. They should load from cache. Trying to upload should show a "No connection" alert.
8. **Upload during network drop**: start an upload over Wi-Fi, disconnect network mid-upload, reconnect. The upload should auto-resume. Failed items show a "Retry" button.
9. **App killed in background**: start an upload, force-close the app (Settings → Apps → Open Backup → Force Stop), reopen. Queued items appear as "pending" after you unlock the encryption key.

## What about the Play Store?

Publishing to the Play Store requires a wrapper (TWA via Bubblewrap/PWABuilder + Digital Asset Links + $25 Google Play Console account) or a hybrid app with Capacitor. That's not the current path — open an issue if you're interested.