import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, Download, MessageSquareText, Share2, Sun, X } from "lucide-react";
import { BrandedQRCode } from "@/components/DashboardShell";
import { AdminViewBanner, Avatar, Card, Field, Skeleton, useApp } from "@/components/app/AppKit";
import { copyText, haptic, isNativeApp, presentMode, shareLink, sharePng } from "@/lib/native";
import { sendTipLinkSms } from "@/lib/sms.functions";

export const Route = createFileRoute("/app/qr")({ component: QrScreen });

function QrScreen() {
  const { home, loading } = useApp();
  const [copied, setCopied] = useState(false);
  const [smsOpen, setSmsOpen] = useState(false);
  const qrWrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(280);

  // Screen stays on and goes to full brightness while this tab is open.
  useEffect(() => {
    presentMode(true);
    setSize(Math.min(320, window.innerWidth - 96));
    return () => {
      presentMode(false);
    };
  }, []);

  if (loading || !home?.driver || !home.tipUrl) {
    return (
      <div className="pt-6">
        <Skeleton className="mx-auto h-[460px] rounded-3xl" />
      </div>
    );
  }
  const { driver, tipUrl } = home;
  const firstName = driver.display_name.split(/\s+/)[0];
  const company = driver.company?.name ?? "";

  const saveImage = () => {
    const canvas = qrWrap.current?.querySelector("canvas");
    if (!canvas) return;
    haptic();
    sharePng(
      canvas.toDataURL("image/png"),
      `${firstName.toLowerCase()}-tip-qr.png`,
      "My tip & review QR code",
    );
  };

  return (
    <div className="pt-2">
      <AdminViewBanner />
      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 bg-[#0b2545] px-5 py-4 text-white">
          <Avatar name={driver.display_name} url={driver.photo_url} size={44} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold leading-tight">{driver.display_name}</p>
            <p className="truncate text-[13px] text-white/70">{company}</p>
          </div>
          {isNativeApp() && (
            <span className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold">
              <Sun size={12} /> Bright
            </span>
          )}
        </div>
        <div className="flex flex-col items-center px-5 pb-6 pt-6">
          <p className="text-center text-[15px] font-semibold text-slate-900">
            Scan to rate &amp; tip {firstName}
          </p>
          <p className="mt-0.5 text-center text-[13px] text-slate-500">
            Point your phone camera at the code
          </p>
          <div ref={qrWrap} className="mt-4 rounded-2xl bg-white p-2 ring-1 ring-slate-100">
            <BrandedQRCode value={tipUrl} size={size} logoUrl={driver.company?.logo_url} />
          </div>
          <p className="mt-3 max-w-full truncate text-xs text-slate-400">
            {tipUrl.replace(/^https?:\/\//, "")}
          </p>
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-4 gap-2">
        <Action
          icon={<Share2 size={20} />}
          label="Share"
          onClick={() =>
            shareLink({
              title: `Rate & tip ${firstName}`,
              text: `Thanks for choosing ${company || "us"}! If I did a great job, you can leave a review or a tip here:`,
              url: tipUrl,
            })
          }
        />
        <Action
          icon={<MessageSquareText size={20} />}
          label="Text"
          onClick={() => setSmsOpen(true)}
        />
        <Action
          icon={copied ? <Check size={20} /> : <Copy size={20} />}
          label={copied ? "Copied" : "Copy link"}
          onClick={async () => {
            await copyText(tipUrl);
            haptic();
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
        />
        <Action icon={<Download size={20} />} label="Save image" onClick={saveImage} />
      </div>

      <p className="mt-5 px-2 text-center text-xs leading-relaxed text-slate-500">
        Customers can leave a review without tipping. Tips are paid securely by card and land in
        your earnings.
      </p>

      {smsOpen && <TextSheet driverId={driver.id} onClose={() => setSmsOpen(false)} />}
    </div>
  );
}

function Action({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 rounded-2xl bg-white px-1 py-3.5 text-[#0b2545] shadow-[0_1px_2px_rgba(11,37,69,0.06),0_4px_16px_rgba(11,37,69,0.06)] active:scale-[0.97]"
    >
      {icon}
      <span className="text-[12px] font-semibold text-slate-700">{label}</span>
    </button>
  );
}

function TextSheet({ driverId, onClose }: { driverId: string; onClose: () => void }) {
  const send = useServerFn(sendTipLinkSms);
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/40" onClick={onClose}>
      <div
        className="w-full rounded-t-3xl bg-white px-5 pt-3"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200" />
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Text my link to a customer</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1.5 text-slate-500"
          >
            <X size={20} />
          </button>
        </div>
        <form
          className="mt-4 space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setMsg(null);
            try {
              const r = await send({
                data: { driverId, toPhone: phone, customerName: name || null },
              });
              if (r.status === "sent" || r.status === "queued") {
                haptic("MEDIUM");
                setMsg({ ok: true, text: "Sent! They'll get your link by text." });
                setPhone("");
                setName("");
              } else {
                setMsg({ ok: false, text: r.error || `Not sent (${r.status})` });
              }
            } catch (err) {
              setMsg({ ok: false, text: err instanceof Error ? err.message : "Could not send" });
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field label="Customer's mobile number">
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
              inputMode="tel"
              autoComplete="tel"
              placeholder="(555) 555-0100"
              className="app-input"
            />
          </Field>
          <Field label="First name (optional)">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="off"
              placeholder="Jane"
              className="app-input"
            />
          </Field>
          {msg && (
            <p className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>
          )}
          <button
            disabled={busy}
            className="w-full rounded-2xl bg-[#0b2545] py-4 text-base font-bold text-white disabled:opacity-50"
          >
            {busy ? "Sending…" : "Send text"}
          </button>
        </form>
      </div>
    </div>
  );
}
