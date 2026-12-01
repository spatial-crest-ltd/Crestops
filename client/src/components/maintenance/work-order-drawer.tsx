"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Camera, Check, CheckCircle2, Lock, Play, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { DefList } from "@/components/ui/misc";
import { PriorityBadge, WorkOrderStatusBadge } from "@/components/ui/status";
import { api } from "@/lib/api";
import { useAssetMap, useCompleteWorkOrder, useUpdateWorkOrder, useUsers } from "@/lib/queries";
import { cn, fmt, titleCase } from "@/lib/utils";
import { ASSIGNABLE_ROLES, can, ROLE_LABEL, useUser } from "@/stores/session";
import type { WorkOrder, WorkOrderCompletion, WorkOrderStatus } from "@/types/api";

const STEPS: WorkOrderStatus[] = ["open", "assigned", "in_progress", "completed", "closed"];

export function WorkOrderDrawer({ wo, onClose }: { wo: WorkOrder | null; onClose: () => void }) {
  const assets = useAssetMap();
  const user = useUser();
  const update = useUpdateWorkOrder();
  const { data: users = [] } = useUsers();
  const [assignee, setAssignee] = useState("");
  const [completing, setCompleting] = useState(false);

  if (!wo) return null;
  const asset = assets.get(wo.asset_id);
  const step = STEPS.indexOf(wo.status);
  const assignable = users.filter((u) => ASSIGNABLE_ROLES.includes(u.role));

  return (
    <Dialog
      open
      side
      onClose={onClose}
      title={wo.title}
      subtitle={
        <span>
          <span className="font-mono">{wo.number}</span> · created by {wo.created_by} · {fmt.dateTime(wo.created_at)}
        </span>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <WorkOrderStatusBadge status={wo.status} />
        <PriorityBadge priority={wo.priority} />
      </div>

      {/* stepper */}
      <ol className="mt-5 grid grid-cols-5 gap-1.5">
        {STEPS.map((s, i) => (
          <li key={s}>
            <div className={cn("h-1.5 rounded-full", i <= step ? "bg-brand" : "bg-surface-3")} />
            <p className={cn("mt-1.5 text-[10.5px] font-medium", i <= step ? "text-ink" : "text-subtle")}>{titleCase(s)}</p>
          </li>
        ))}
      </ol>

      <section className="mt-5">
        <SectionLabel className="mb-1.5">Scope</SectionLabel>
        <p className="text-sm leading-relaxed text-ink">{wo.scope}</p>
        <DefList
          className="mt-3"
          items={[
            [
              "Asset",
              asset ? (
                <Link key="a" href={`/assets/${asset.asset_id}`} className="text-brand hover:underline">
                  {asset.tag} — {asset.name}
                </Link>
              ) : (
                wo.asset_id
              ),
            ],
            ["Assignee", wo.assignee ?? "Unassigned"],
            ["Due", fmt.dateTime(wo.due_date)],
            [
              "Source",
              wo.source_report_id ? (
                <Link key="r" href={`/reports?open=${wo.source_report_id}`} className="text-brand hover:underline">
                  {wo.source_report_id}
                </Link>
              ) : (
                wo.source_alert_id ?? "Planned"
              ),
            ],
            ["Correlation", <span key="c" className="font-mono">{wo.correlation_id}</span>],
          ]}
        />
      </section>

      {wo.completion && (
        <section className="mt-5 rounded-2xl border border-ok/30 bg-ok-soft/40 p-4">
          <div className="flex items-center justify-between">
            <SectionLabel>Completion record</SectionLabel>
            <span className="inline-flex items-center gap-1 text-[10.5px] text-subtle">
              <Lock className="h-3 w-3" /> Immutable
            </span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-ink">{wo.completion.action_taken}</p>
          <DefList
            className="mt-2"
            items={[
              ["Result", titleCase(wo.completion.result)],
              ["Parts used", wo.completion.parts_used || "—"],
              ["Labour", `${wo.completion.labour_hours} h`],
              ["Completed by", `${wo.completion.completed_by} · ${fmt.dateTime(wo.completion.completed_at)}`],
            ]}
          />
          {wo.completion.attachments.length > 0 && (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {wo.completion.attachments.map((a) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={a.attachment_id} src={a.url} alt={a.file_name} className="aspect-square w-full rounded-xl border border-line object-cover" />
              ))}
            </div>
          )}
        </section>
      )}

      {/* actions by role and status */}
      <section className="mt-6 space-y-3">
        {(wo.status === "open" || wo.status === "assigned") && can.assign(user) && (
          <div className="flex gap-2">
            <Select value={assignee} onChange={(e) => setAssignee(e.target.value)} className="flex-1">
              <option value="">{wo.assignee ? `Reassign (now ${wo.assignee})` : "Assign technician or supervisor…"}</option>
              {assignable
                .filter((u) => u.name !== wo.assignee)
                .map((u) => (
                  <option key={u.user_id} value={u.name}>
                    {u.name} · {ROLE_LABEL[u.role]}
                  </option>
                ))}
            </Select>
            <Button disabled={!assignee} loading={update.isPending} onClick={() => update.mutate({ id: wo.work_order_id, assignee })}>
              <UserPlus className="h-4 w-4" /> Assign
            </Button>
          </div>
        )}
        {wo.status === "assigned" && can.execute(user, wo.assignee) && (
          <Button variant="primary" className="w-full" loading={update.isPending} onClick={() => update.mutate({ id: wo.work_order_id, status: "in_progress" })}>
            <Play className="h-4 w-4" /> Start work
          </Button>
        )}
        {wo.status === "in_progress" && can.execute(user, wo.assignee) && !completing && (
          <Button variant="primary" className="w-full" onClick={() => setCompleting(true)}>
            <CheckCircle2 className="h-4 w-4" /> Record completion
          </Button>
        )}
        {wo.status === "in_progress" && completing && <CompletionForm wo={wo} onDone={() => setCompleting(false)} />}
        {wo.status === "completed" && can.close(user) && (
          <Button variant="primary" className="w-full" loading={update.isPending} onClick={() => update.mutate({ id: wo.work_order_id, status: "closed" })}>
            <Check className="h-4 w-4" /> Approve & close
          </Button>
        )}
        <NextStepHint wo={wo} />
      </section>
    </Dialog>
  );
}

/** Explains who acts next when the signed-in user can't. */
function NextStepHint({ wo }: { wo: WorkOrder }) {
  const user = useUser();
  const message = (() => {
    if (wo.status === "open" && !can.assign(user)) return "Waiting for an operator or supervisor to assign it.";
    if ((wo.status === "assigned" || wo.status === "in_progress") && !can.execute(user, wo.assignee))
      return `Waiting for ${wo.assignee ?? "the assignee"} to ${wo.status === "assigned" ? "start" : "complete"} the work.`;
    if (wo.status === "completed" && !can.close(user)) return "Waiting for a supervisor to approve and close it.";
    return null;
  })();
  if (!message) return null;
  return <p className="rounded-xl bg-surface-2 p-3 text-xs text-muted">{message}</p>;
}

function CompletionForm({ wo, onDone }: { wo: WorkOrder; onDone: () => void }) {
  const complete = useCompleteWorkOrder();
  const [action, setAction] = useState("");
  const [parts, setParts] = useState("");
  const [hours, setHours] = useState("2");
  const [result, setResult] = useState<WorkOrderCompletion["result"]>("resolved");
  const [files, setFiles] = useState<Array<{ file: File; preview: string }>>([]);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const submit = async () => {
    setBusy(true);
    try {
      const attachments = await Promise.all(files.map((f) => api().uploadAttachment(f.file)));
      await complete.mutateAsync({
        id: wo.work_order_id,
        completion: { action_taken: action.trim(), parts_used: parts.trim(), labour_hours: Number(hours) || 0, result, attachments },
      });
      onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-line p-4">
      <SectionLabel>Completion</SectionLabel>
      <div className="mt-3 space-y-3">
        <Field label="Action taken" required>
          <Textarea value={action} onChange={(e) => setAction(e.target.value)} placeholder="e.g. Replaced cabinet cooling fan 2; cleaned intake filter." />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Parts used">
            <Input value={parts} onChange={(e) => setParts(e.target.value)} placeholder="e.g. Fan FN-120 ×1" />
          </Field>
          <Field label="Labour (h)">
            <Input type="number" min="0" step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} />
          </Field>
        </div>
        <Field label="Result">
          <Select value={result} onChange={(e) => setResult(e.target.value as WorkOrderCompletion["result"])}>
            <option value="resolved">Resolved</option>
            <option value="partially_resolved">Partially resolved</option>
            <option value="not_resolved">Not resolved</option>
          </Select>
        </Field>
        <div>
          <div className="flex flex-wrap gap-2">
            {files.map((f, i) => (
              <div key={f.preview} className="relative h-16 w-16 overflow-hidden rounded-xl border border-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.preview} alt="" className="h-full w-full object-cover" />
                <button
                  onClick={() => setFiles((s) => s.filter((_, j) => j !== i))}
                  className="absolute top-0.5 right-0.5 grid h-5 w-5 place-items-center rounded-full bg-black/60 text-white"
                  aria-label="Remove"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            <button
              onClick={() => input.current?.click()}
              className="grid h-16 w-16 place-items-center rounded-xl border border-dashed border-line-strong text-subtle hover:text-ink"
              aria-label="Add evidence photo"
            >
              <Camera className="h-5 w-5" />
            </button>
          </div>
          <input
            ref={input}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setFiles((s) => [...s, { file: f, preview: URL.createObjectURL(f) }]);
            }}
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!action.trim()} loading={busy} onClick={submit}>
            Complete work order
          </Button>
        </div>
      </div>
    </div>
  );
}
