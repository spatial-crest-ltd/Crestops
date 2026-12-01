"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, Lock, ShieldCheck, ShieldX, Wrench } from "lucide-react";
import { NewWorkOrderDialog } from "@/components/maintenance/new-work-order-dialog";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/form";
import { Avatar, DefList } from "@/components/ui/misc";
import { ReportStatusBadge, SeverityBadge, WorkOrderStatusBadge } from "@/components/ui/status";
import { useAssetMap, useReviewReport, useWorkOrders, useZoneName } from "@/lib/queries";
import { cn, fmt, titleCase } from "@/lib/utils";
import { can, useUser } from "@/stores/session";
import type { Report, ReviewDecision } from "@/types/api";

const DECISIONS: Array<{ value: ReviewDecision; label: string; icon: React.ReactNode; tone: string }> = [
  { value: "verified", label: "Verify", icon: <ShieldCheck className="h-4 w-4" />, tone: "border-ok text-ok bg-ok-soft" },
  { value: "rejected", label: "Reject", icon: <ShieldX className="h-4 w-4" />, tone: "border-stale text-ink bg-stale-soft" },
  { value: "under_review", label: "Request inspection", icon: <Eye className="h-4 w-4" />, tone: "border-warn text-warn bg-warn-soft" },
  { value: "action_required", label: "Action required", icon: <Wrench className="h-4 w-4" />, tone: "border-alarm text-alarm bg-alarm-soft" },
];

export function ReportDrawer({ report, onClose }: { report: Report | null; onClose: () => void }) {
  const assets = useAssetMap();
  const zone = useZoneName();
  const user = useUser();
  const review = useReviewReport();
  const { data: wos = [] } = useWorkOrders();
  const [decision, setDecision] = useState<ReviewDecision | null>(null);
  const [comment, setComment] = useState("");
  const [woOpen, setWoOpen] = useState(false);

  if (!report) return null;
  const asset = report.asset_id ? assets.get(report.asset_id) : undefined;
  const linkedWos = wos.filter((w) => w.source_report_id === report.report_id);
  const canReview = can.review(user) && !["resolved", "rejected"].includes(report.status);

  return (
    <Dialog
      open
      side
      onClose={onClose}
      title={report.title}
      subtitle={
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono">{report.report_id}</span>·<span>{titleCase(report.type)}</span>
        </span>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <ReportStatusBadge status={report.status} />
        <SeverityBadge severity={report.severity} />
      </div>

      {/* original submission */}
      <section className="mt-5 rounded-2xl border border-line bg-surface-2 p-4">
        <div className="flex items-center justify-between gap-2">
          <SectionLabel>Original submission</SectionLabel>
          <span className="inline-flex items-center gap-1 text-[10.5px] text-subtle">
            <Lock className="h-3 w-3" /> Preserved — not editable
          </span>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <Avatar name={report.reporter} />
          <div>
            <p className="text-sm font-medium text-ink">{report.reporter}</p>
            <p className="text-[11px] text-muted">{titleCase(report.reporter_role)}</p>
          </div>
        </div>
        <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-ink">{report.description || "No description."}</p>
        {report.attachments.length > 0 && (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {report.attachments.map((a) =>
              a.content_type.startsWith("image/") ? (
                <a key={a.attachment_id} href={a.url} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded-xl border border-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={a.url} alt={a.file_name} className="h-full w-full object-cover" />
                </a>
              ) : (
                <a key={a.attachment_id} href={a.url} target="_blank" rel="noreferrer" className="grid aspect-square place-items-center rounded-xl border border-line p-2 text-center text-[10px] text-muted">
                  {a.file_name}
                </a>
              ),
            )}
          </div>
        )}
        <DefList
          className="mt-3"
          items={[
            [
              "Asset",
              asset ? (
                <Link key="a" href={`/assets/${asset.asset_id}`} className="text-brand hover:underline">
                  {asset.tag}
                </Link>
              ) : (
                "None (zone only)"
              ),
            ],
            ["Zone", zone(report.zone_id)],
            ["Observed", fmt.dateTime(report.observed_at)],
            ["Received by server", fmt.dateTime(report.received_at)],
            ["Correlation", <span key="c" className="font-mono">{report.correlation_id}</span>],
          ]}
        />
      </section>

      {/* review history */}
      <section className="mt-5">
        <SectionLabel className="mb-2.5">Review history</SectionLabel>
        {report.reviews.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong p-3.5 text-xs text-muted">
            Not yet reviewed. This report is an unverified observation, not a confirmed fault.
          </p>
        ) : (
          <ol className="space-y-2">
            {report.reviews.map((r) => (
              <li key={r.review_id} className="rounded-xl border border-line p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-medium text-ink">
                    {r.reviewer} <span className="font-normal text-muted">· {titleCase(r.reviewer_role)}</span>
                  </p>
                  <ReportStatusBadge status={r.decision} />
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-ink">{r.comment}</p>
                <p className="mt-1 text-[11px] text-subtle">{fmt.dateTime(r.decided_at)}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      {linkedWos.length > 0 && (
        <section className="mt-5">
          <SectionLabel className="mb-2.5">Linked work orders</SectionLabel>
          {linkedWos.map((w) => (
            <Link
              key={w.work_order_id}
              href={`/maintenance?open=${w.work_order_id}`}
              className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-line p-3 hover:bg-surface-2"
            >
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium text-ink">{w.title}</span>
                <span className="block text-[11px] text-muted">
                  {w.number} · {w.assignee ?? "Unassigned"}
                </span>
              </span>
              <WorkOrderStatusBadge status={w.status} />
            </Link>
          ))}
        </section>
      )}

      {/* reviewer actions */}
      {canReview ? (
        <section className="mt-6 rounded-2xl border border-line p-4">
          <SectionLabel>Supervisor review</SectionLabel>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {DECISIONS.map((d) => (
              <button
                key={d.value}
                onClick={() => setDecision(d.value)}
                className={cn(
                  "flex h-11 items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition-colors",
                  decision === d.value ? d.tone : "border-line text-muted hover:bg-surface-2",
                )}
              >
                {d.icon}
                {d.label}
              </button>
            ))}
          </div>
          <Field label="Decision comment" required className="mt-3">
            <Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Basis for the decision — recorded with your name and time." />
          </Field>
          <div className="mt-3 flex justify-end">
            <Button
              variant="primary"
              disabled={!decision || !comment.trim()}
              loading={review.isPending}
              onClick={() =>
                decision &&
                review.mutate(
                  { id: report.report_id, decision, comment: comment.trim() },
                  {
                    onSuccess: () => {
                      setDecision(null);
                      setComment("");
                    },
                  },
                )
              }
            >
              Record decision
            </Button>
          </div>
        </section>
      ) : (
        !["resolved", "rejected"].includes(report.status) && (
          <p className="mt-6 rounded-xl bg-surface-2 p-3.5 text-xs text-muted">
            Review requires the <span className="font-semibold text-ink">Supervisor</span> role. Switch demo role from the user menu.
          </p>
        )
      )}

      {report.asset_id && ["verified", "action_required", "under_review"].includes(report.status) && (
        <Button className="mt-3 w-full" onClick={() => setWoOpen(true)}>
          <Wrench className="h-4 w-4" />
          Create linked work order
        </Button>
      )}

      <NewWorkOrderDialog
        open={woOpen}
        prefill={{ asset_id: report.asset_id ?? undefined, source_report_id: report.report_id }}
        onClose={() => setWoOpen(false)}
      />
    </Dialog>
  );
}
