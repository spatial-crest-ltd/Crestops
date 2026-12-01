"use client";

import { useState } from "react";
import { BellOff, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/form";
import { DefList } from "@/components/ui/misc";
import { SeverityBadge } from "@/components/ui/status";
import { useAckAlert, useAssetMap, useResolveAlert } from "@/lib/queries";
import { fmt } from "@/lib/utils";
import { useUser } from "@/stores/session";
import type { Alert } from "@/types/api";

export function AlertActionDialog({
  alert,
  mode,
  onClose,
}: {
  alert: Alert | null;
  mode: "ack" | "resolve";
  onClose: () => void;
}) {
  const [comment, setComment] = useState("");
  const ack = useAckAlert();
  const resolve = useResolveAlert();
  const assets = useAssetMap();
  const user = useUser();
  const m = mode === "ack" ? ack : resolve;

  if (!alert) return null;
  const submit = () =>
    m.mutate(
      { id: alert.alert_id, comment },
      {
        onSuccess: () => {
          setComment("");
          onClose();
        },
      },
    );

  return (
    <Dialog
      open
      onClose={onClose}
      title={mode === "ack" ? "Acknowledge alert" : "Resolve alert"}
      subtitle={`${alert.alert_id} · ${assets.get(alert.asset_id)?.tag ?? alert.asset_id}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={submit} loading={m.isPending} disabled={mode === "resolve" && !comment.trim()}>
            {mode === "ack" ? <BellOff className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
            {mode === "ack" ? "Acknowledge" : "Resolve"}
          </Button>
        </>
      }
    >
      <div className="rounded-2xl border border-line bg-surface-2 p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-ink">{alert.rule}</p>
          <SeverityBadge severity={alert.severity} />
        </div>
        <DefList
          className="mt-2"
          items={[
            ["Triggering value", `${alert.trigger_value} ${alert.unit}`],
            ["Threshold", `${alert.threshold} ${alert.unit}`],
            ["Channel", <span key="c" className="font-mono">{alert.channel_id}</span>],
            ["Raised", fmt.dateTime(alert.event_time)],
          ]}
        />
      </div>
      <Field
        label={mode === "ack" ? "Comment (optional)" : "Resolution note"}
        required={mode === "resolve"}
        className="mt-5"
        hint={`Recorded as ${user.name} · ${user.role} with a server timestamp.`}
      >
        <Textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={mode === "ack" ? "e.g. Investigating — dispatching technician." : "What resolved the condition?"}
          autoFocus
        />
      </Field>
      {mode === "ack" && (
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Acknowledging records that someone is aware of the alert. It does not resolve it or confirm the cause.
        </p>
      )}
    </Dialog>
  );
}
