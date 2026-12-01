"use client";

import { useState } from "react";
import { Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { useAlerts, useAssets, useCreateWorkOrder, useReports, useUsers } from "@/lib/queries";
import { ASSIGNABLE_ROLES, can, ROLE_LABEL, useUser } from "@/stores/session";
import type { Priority, WorkOrder } from "@/types/api";

export interface WorkOrderPrefill {
  asset_id?: string;
  source_report_id?: string;
  source_alert_id?: string;
}

function inDays(n: number) {
  const d = new Date(Date.now() + n * 86400_000);
  return d.toISOString().slice(0, 10);
}

export function NewWorkOrderDialog({
  open,
  prefill,
  onClose,
  onCreated,
}: {
  open: boolean;
  prefill?: WorkOrderPrefill;
  onClose: () => void;
  onCreated?: (wo: WorkOrder) => void;
}) {
  if (!open) return null;
  return <Form prefill={prefill ?? {}} onClose={onClose} onCreated={onCreated} />;
}

function Form({
  prefill,
  onClose,
  onCreated,
}: {
  prefill: WorkOrderPrefill;
  onClose: () => void;
  onCreated?: (wo: WorkOrder) => void;
}) {
  const { data: assets = [] } = useAssets();
  const { data: users = [] } = useUsers();
  const { data: reports = [] } = useReports();
  const { data: alerts = [] } = useAlerts();
  const create = useCreateWorkOrder();

  const report = reports.find((r) => r.report_id === prefill.source_report_id);
  const alert = alerts.find((a) => a.alert_id === prefill.source_alert_id);

  const [assetId, setAssetId] = useState(prefill.asset_id ?? report?.asset_id ?? alert?.asset_id ?? "");
  const [title, setTitle] = useState(
    report ? `Investigate: ${report.title}` : alert ? `Investigate ${alert.message.toLowerCase()}` : "",
  );
  const [scope, setScope] = useState(
    report
      ? `Follow up ${report.report_id}: ${report.description}`
      : alert
        ? `Alert ${alert.alert_id}: ${alert.rule} (triggered at ${alert.trigger_value} ${alert.unit}). Inspect, identify cause and restore normal operation.`
        : "",
  );
  const [priority, setPriority] = useState<Priority>(alert?.severity === "critical" || report?.severity === "high" ? "high" : "medium");
  const [assignee, setAssignee] = useState("");
  const [due, setDue] = useState(inDays(priority === "high" ? 1 : 3));

  const user = useUser();
  const assignable = users.filter((u) => ASSIGNABLE_ROLES.includes(u.role));
  const valid = assetId && title.trim() && scope.trim();

  return (
    <Dialog
      open
      onClose={onClose}
      wide
      title="New work order"
      subtitle={
        report || alert
          ? `Linked to ${[report?.report_id, alert?.alert_id].filter(Boolean).join(" · ")} — the source record stays unchanged.`
          : "Maintenance activity against a managed asset."
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!valid}
            loading={create.isPending}
            onClick={() =>
              create.mutate(
                {
                  asset_id: assetId,
                  title: title.trim(),
                  scope: scope.trim(),
                  priority,
                  assignee: assignee || null,
                  due_date: new Date(`${due}T17:00:00`).toISOString(),
                  source_report_id: prefill.source_report_id,
                  source_alert_id: prefill.source_alert_id,
                },
                {
                  onSuccess: (wo) => {
                    onCreated?.(wo);
                    onClose();
                  },
                },
              )
            }
          >
            <Wrench className="h-4 w-4" />
            Create work order
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Asset" required className="sm:col-span-2">
          <Select value={assetId} onChange={(e) => setAssetId(e.target.value)}>
            <option value="">Select asset…</option>
            {assets.map((a) => (
              <option key={a.asset_id} value={a.asset_id}>
                {a.tag} — {a.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Title" required className="sm:col-span-2">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Short description of the work" />
        </Field>
        <Field label="Work scope" required className="sm:col-span-2">
          <Textarea value={scope} onChange={(e) => setScope(e.target.value)} rows={4} />
        </Field>
        <Field label="Priority">
          <Select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
        </Field>
        <Field label="Due date">
          <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
        <Field
          label="Assign to"
          className="sm:col-span-2"
          hint={
            can.assign(user)
              ? "Technician or supervisor. Leave unassigned to put it in the open queue."
              : "An operator or supervisor will assign it from the open queue."
          }
        >
          <Select value={assignee} onChange={(e) => setAssignee(e.target.value)} disabled={!can.assign(user)}>
            <option value="">Unassigned</option>
            {assignable.map((u) => (
              <option key={u.user_id} value={u.name}>
                {u.name} · {ROLE_LABEL[u.role]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </Dialog>
  );
}
