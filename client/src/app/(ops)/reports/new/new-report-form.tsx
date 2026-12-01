"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertOctagon,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  CloudOff,
  Eye,
  ImagePlus,
  NotebookPen,
  Send,
  ShieldAlert,
  Trash2,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { PageContainer } from "@/components/shell/app-shell";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { api } from "@/lib/api";
import { drafts, queue } from "@/lib/offline-queue";
import { useAssets, useCreateReport, useFacility } from "@/lib/queries";
import { cn, fmt, titleCase, uid } from "@/lib/utils";
import { useUser } from "@/stores/session";
import type { Report, ReportSeverity, ReportType } from "@/types/api";

const TYPES: Array<{ value: ReportType; label: string; hint: string; icon: LucideIcon }> = [
  { value: "observation", label: "Observation", hint: "Something you noticed", icon: Eye },
  { value: "fault", label: "Fault", hint: "Suspected equipment problem", icon: AlertOctagon },
  { value: "inspection", label: "Inspection", hint: "Checklist & condition rating", icon: ClipboardCheck },
  { value: "incident", label: "Incident", hint: "Safety / environmental event", icon: ShieldAlert },
  { value: "maintenance", label: "Maintenance", hint: "Work performed", icon: Wrench },
  { value: "handover", label: "Shift log", hint: "Handover notes", icon: NotebookPen },
];

const SEVERITIES: ReportSeverity[] = ["low", "medium", "high", "critical"];
const CHECKLIST = ["Visual condition acceptable", "No abnormal noise", "No abnormal heat / smell", "Labels & guards intact", "Area clean and safe"];

function localInput(d: Date) {
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

export function NewReportForm() {
  const params = useSearchParams();
  const router = useRouter();
  const user = useUser();
  const { data: assets = [] } = useAssets();
  const { data: facility } = useFacility();
  const create = useCreateReport();

  // Assigned after hydration (random IDs would differ between server and client render).
  const [clientId, setClientId] = useState("");
  const [assetId, setAssetId] = useState(params.get("asset") ?? "");
  const [zoneId, setZoneId] = useState("");
  const [type, setType] = useState<ReportType>("observation");
  const [severity, setSeverity] = useState<ReportSeverity>("medium");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [observedAt, setObservedAt] = useState("");
  const [rating, setRating] = useState(3);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [files, setFiles] = useState<Array<{ file: File; preview: string }>>([]);
  const [restored, setRestored] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ report?: Report; queued?: boolean } | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  // Restore an unsent draft, otherwise default the observation time to now.
  // localStorage and the clock are only readable after hydration, so this must be an effect.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const d = drafts.load();
    setClientId(d?.client_report_id ?? uid("cr"));
    if (d && (d.title || d.description)) {
      if (!params.get("asset") && d.asset_id) setAssetId(d.asset_id);
      if (d.zone_id) setZoneId(d.zone_id);
      if (d.type) setType(d.type);
      if (d.severity) setSeverity(d.severity);
      setTitle(d.title ?? "");
      setDescription(d.description ?? "");
      setObservedAt(d.observed_at ? localInput(new Date(d.observed_at)) : localInput(new Date()));
      setRestored(true);
    } else {
      setObservedAt(localInput(new Date()));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  // autosave
  useEffect(() => {
    if (!observedAt || done) return;
    const t = setTimeout(
      () =>
        drafts.save({
          client_report_id: clientId,
          asset_id: assetId || null,
          zone_id: zoneId || undefined,
          type,
          severity,
          title,
          description,
          observed_at: new Date(observedAt).toISOString(),
        }),
      400,
    );
    return () => clearTimeout(t);
  }, [clientId, assetId, zoneId, type, severity, title, description, observedAt, done]);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    setFiles((f) => [...f, ...Array.from(list).map((file) => ({ file, preview: URL.createObjectURL(file) }))].slice(0, 6));
  };

  const valid = clientId && (assetId || zoneId) && title.trim().length > 2 && observedAt;

  const submit = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      let body = description.trim();
      if (type === "inspection") {
        const list = CHECKLIST.map((c) => `${checks[c] ? "☑" : "☐"} ${c}`).join("\n");
        body = `Condition rating: ${rating}/5\n${list}${body ? `\n\n${body}` : ""}`;
      }
      const attachments = await Promise.all(files.map((f) => api().uploadAttachment(f.file)));
      const payload = {
        client_report_id: clientId,
        asset_id: assetId || null,
        zone_id: zoneId || assets.find((a) => a.asset_id === assetId)?.zone_id,
        type,
        severity,
        title: title.trim(),
        description: body,
        observed_at: new Date(observedAt).toISOString(),
        attachments,
      };
      if (!navigator.onLine) {
        queue.add(payload);
        drafts.clear();
        setDone({ queued: true });
        return;
      }
      const report = await create.mutateAsync(payload);
      drafts.clear();
      setDone({ report });
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    drafts.clear();
    setClientId(uid("cr"));
    setTitle("");
    setDescription("");
    setFiles([]);
    setChecks({});
    setRating(3);
    setObservedAt(localInput(new Date()));
    setRestored(false);
    setDone(null);
  };

  if (done) {
    return (
      <PageContainer className="max-w-xl">
        <Card className="p-6 text-center sm:p-8">
          <span
            className={cn(
              "mx-auto grid h-14 w-14 place-items-center rounded-2xl",
              done.queued ? "bg-warn-soft text-warn" : "bg-ok-soft text-ok",
            )}
          >
            {done.queued ? <CloudOff className="h-7 w-7" /> : <CheckCircle2 className="h-7 w-7" />}
          </span>
          <h2 className="mt-4 text-lg font-semibold text-ink">
            {done.queued ? "Saved offline" : `Report ${done.report?.report_id} submitted`}
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">
            {done.queued
              ? "It will sync automatically when the connection returns, keeping your original observation time."
              : "Status: submitted · unverified. A supervisor will review it — your original submission is preserved as-is."}
          </p>
          {done.report && (
            <p className="mt-3 text-xs text-subtle">
              Observed {fmt.dateTime(done.report.observed_at)} · received {fmt.time(done.report.received_at)}
            </p>
          )}
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            {done.report && (
              <ButtonLink href={`/reports?open=${done.report.report_id}`} variant="primary">
                View report
              </ButtonLink>
            )}
            {done.report?.asset_id && <ButtonLink href={`/assets/${done.report.asset_id}`}>Asset timeline</ButtonLink>}
            <Button variant="ghost" onClick={reset}>
              New report
            </Button>
          </div>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="max-w-3xl">
      <div className="mb-6">
        <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">Submit a field report</h1>
        <p className="mt-1 text-sm text-muted">
          Reported as <span className="font-medium text-ink">{user.name}</span> · {titleCase(user.role)}. Reports are recorded as
          unverified until a supervisor reviews them.
        </p>
      </div>

      {restored && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-info/30 bg-info-soft px-4 py-3 text-xs text-info">
          <span>Unsent draft restored.</span>
          <button onClick={reset} className="font-semibold hover:underline">
            Discard
          </button>
        </div>
      )}

      <div className="space-y-5">
        <Card className="p-5 sm:p-6">
          <p className="mb-3 text-xs font-medium text-muted">Report type</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {TYPES.map((t) => {
              const Icon = t.icon;
              const active = type === t.value;
              return (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setType(t.value)}
                  className={cn(
                    "flex items-start gap-3 rounded-xl border p-3 text-left transition-colors",
                    active ? "border-brand bg-brand-soft/60 ring-4 ring-brand/10" : "border-line hover:border-line-strong hover:bg-surface-2",
                  )}
                >
                  <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", active ? "text-brand" : "text-subtle")} />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-ink">{t.label}</span>
                    <span className="block text-[11px] leading-snug text-muted">{t.hint}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </Card>

        <Card className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
          <Field label="Asset" required={!zoneId} hint="Or pick the element in the digital twin and press Report.">
            <Select value={assetId} onChange={(e) => setAssetId(e.target.value)}>
              <option value="">No specific asset</option>
              {assets.map((a) => (
                <option key={a.asset_id} value={a.asset_id}>
                  {a.tag} — {a.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Zone" hint={assetId ? "Taken from the asset." : "Use when no asset is known."}>
            <Select value={zoneId} onChange={(e) => setZoneId(e.target.value)} disabled={!!assetId}>
              <option value="">{assetId ? "From asset" : "Select zone…"}</option>
              {facility?.zones.map((z) => (
                <option key={z.zone_id} value={z.zone_id}>
                  {z.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Observed at" required hint="When you saw it — the server records receipt time separately.">
            <Input type="datetime-local" value={observedAt} onChange={(e) => setObservedAt(e.target.value)} />
          </Field>
          <div>
            <p className="mb-1.5 text-xs font-medium text-muted">Severity</p>
            <div className="grid grid-cols-4 gap-1.5">
              {SEVERITIES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSeverity(s)}
                  className={cn(
                    "h-11 rounded-xl border text-xs font-semibold capitalize transition-colors",
                    severity === s
                      ? {
                          low: "border-stale bg-stale-soft text-ink",
                          medium: "border-warn bg-warn-soft text-warn",
                          high: "border-alarm bg-alarm-soft text-alarm",
                          critical: "border-alarm bg-alarm text-white",
                        }[s]
                      : "border-line text-muted hover:bg-surface-2",
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <Field label="Title" required className="sm:col-span-2">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Unusual fan noise and hot exhaust on inverter 1" />
          </Field>

          {type === "inspection" && (
            <div className="rounded-xl border border-line bg-surface-2 p-4 sm:col-span-2">
              <p className="text-xs font-medium text-muted">Condition rating</p>
              <div className="mt-2 grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    className={cn(
                      "h-10 rounded-lg border text-sm font-semibold",
                      rating === n ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface text-muted",
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 flex justify-between text-[10.5px] text-subtle">
                <span>1 · poor</span>
                <span>5 · as new</span>
              </p>
              <div className="mt-4 space-y-2">
                {CHECKLIST.map((c) => (
                  <label key={c} className="flex items-center gap-3 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={!!checks[c]}
                      onChange={(e) => setChecks((s) => ({ ...s, [c]: e.target.checked }))}
                      className="h-5 w-5 rounded accent-[var(--brand)]"
                    />
                    {c}
                  </label>
                ))}
              </div>
            </div>
          )}

          <Field label="Description" className="sm:col-span-2">
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              placeholder="What did you observe? Location on the equipment, readings taken, what you did."
            />
          </Field>
        </Card>

        <Card className="p-5 sm:p-6">
          <p className="text-xs font-medium text-muted">Evidence</p>
          <p className="mt-0.5 text-[11px] text-subtle">Photos are linked to this report and the asset. Up to 6 files.</p>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {files.map((f, i) => (
              <div key={f.preview} className="group relative aspect-square overflow-hidden rounded-xl border border-line bg-surface-3">
                {f.file.type.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={f.preview} alt={f.file.name} className="h-full w-full object-cover" />
                ) : (
                  <span className="grid h-full place-items-center p-2 text-center text-[10px] text-muted">{f.file.name}</span>
                )}
                <button
                  type="button"
                  onClick={() => setFiles((s) => s.filter((_, j) => j !== i))}
                  className="absolute top-1 right-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white"
                  aria-label="Remove"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" onClick={() => cameraRef.current?.click()}>
              <Camera className="h-4 w-4" /> Take photo
            </Button>
            <Button type="button" variant="ghost" onClick={() => uploadRef.current?.click()}>
              <ImagePlus className="h-4 w-4" /> Upload files
            </Button>
          </div>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => addFiles(e.target.files)} />
          <input ref={uploadRef} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => addFiles(e.target.files)} />
        </Card>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-subtle">
            Draft saves automatically · ID <span className="font-mono">{clientId.slice(0, 16)}</span>
          </p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => router.back()}>
              <Trash2 className="h-4 w-4" /> Cancel
            </Button>
            <Button variant="primary" size="lg" disabled={!valid} loading={busy} onClick={submit} className="flex-1 sm:flex-none">
              <Send className="h-4 w-4" /> Submit report
            </Button>
          </div>
        </div>
        <p className="text-center text-[11px] text-subtle sm:text-right">
          Need to log an existing issue? See{" "}
          <Link href="/reports" className="text-brand hover:underline">
            all reports
          </Link>
          .
        </p>
      </div>
    </PageContainer>
  );
}
