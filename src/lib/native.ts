// Bridge to the Blue Tips store app (Capacitor shell in bct-mobile). When the
// page runs inside the app, Capacitor injects window.Capacitor and native
// plugins are reachable without bundling any Capacitor packages here. In a
// normal browser every helper falls back to a web equivalent.

type AnyPlugin = Record<string, (...args: any[]) => Promise<any>>;

function cap(): any {
  return typeof window !== "undefined" ? (window as any).Capacitor : undefined;
}

export function isNativeApp(): boolean {
  if (typeof window === "undefined") return false;
  return !!cap()?.isNativePlatform?.() || /BCTApp\//.test(navigator.userAgent);
}

function plugin(name: string): AnyPlugin | null {
  const c = cap();
  if (!c?.isNativePlatform?.()) return null;
  if (c.isPluginAvailable && !c.isPluginAvailable(name)) return null;
  return (c.Plugins?.[name] as AnyPlugin) ?? null;
}

export async function haptic(style: "LIGHT" | "MEDIUM" | "HEAVY" = "LIGHT") {
  try {
    await plugin("Haptics")?.impact({ style });
  } catch {
    /* not available */
  }
}

/** Opens the phone's share sheet (text, email, WhatsApp…). Returns how it was shared. */
export async function shareLink(opts: {
  title: string;
  text: string;
  url: string;
}): Promise<"shared" | "copied" | "cancelled"> {
  const native = plugin("Share");
  try {
    if (native) {
      await native.share({
        title: opts.title,
        text: opts.text,
        url: opts.url,
        dialogTitle: opts.title,
      });
      return "shared";
    }
    if (typeof navigator !== "undefined" && navigator.share) {
      await navigator.share({ title: opts.title, text: opts.text, url: opts.url });
      return "shared";
    }
  } catch {
    return "cancelled";
  }
  await copyText(opts.url);
  return "copied";
}

export async function copyText(text: string) {
  const native = plugin("Clipboard");
  if (native) {
    await native.write({ string: text });
    return;
  }
  await navigator.clipboard?.writeText(text);
}

/** Saves or shares a PNG (data URL). In the app it opens the share sheet so the
 *  driver can "Save Image" to their photos or send it. */
export async function sharePng(dataUrl: string, fileName: string, title: string) {
  const fs = plugin("Filesystem");
  const share = plugin("Share");
  if (fs && share) {
    try {
      const base64 = dataUrl.split(",")[1];
      const written = await fs.writeFile({ path: fileName, data: base64, directory: "CACHE" });
      await share.share({ title, files: [written.uri], dialogTitle: title });
      return;
    } catch {
      /* fall through to download */
    }
  }
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = fileName;
  a.click();
}

/** Full-brightness, screen-stays-on mode while a customer scans the QR. */
export async function presentMode(on: boolean) {
  const awake = plugin("KeepAwake");
  const bright = plugin("ScreenBrightness");
  try {
    if (on) {
      await awake?.keepAwake();
      await bright?.setBrightness({ brightness: 1 });
    } else {
      await awake?.allowSleep();
      await bright?.setBrightness({ brightness: -1 });
    }
  } catch {
    /* plugin missing on this build */
  }
  // Web fallback: Screen Wake Lock API keeps the screen on in Chrome/Safari.
  if (!awake && typeof navigator !== "undefined" && "wakeLock" in navigator) {
    try {
      if (on) (window as any).__bctWake = await (navigator as any).wakeLock.request("screen");
      else await (window as any).__bctWake?.release?.();
    } catch {
      /* user denied or unsupported */
    }
  }
}

/** Open a URL outside the app (system browser). */
export async function openExternal(url: string) {
  const browser = plugin("Browser");
  if (browser) {
    await browser.open({ url });
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}
