"use client";

import { useState } from "react";
import { Check, Copy, KeyRound, Lock, ShieldOff, ShieldPlus, UserPlus, Users } from "lucide-react";
import { PageContainer } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { Avatar, EmptyState, PageHeader, Skeleton } from "@/components/ui/misc";
import { useNow } from "@/lib/hooks";
import { useAddTeamMember, useResetTeamMemberPassword, useTeam, useUpdateTeamMember } from "@/lib/queries";
import { ago, cn } from "@/lib/utils";
import { can, ROLE_LABEL, useUser } from "@/stores/session";
import type { Role, TempPassword, User } from "@/types/api";

const ROLE_HELP: Record<Role, string> = {
  proprietor: "Everything, including managing all accounts.",
  supervisor: "Reviews reports, approves and closes work, assigns work and publishes IFC models.",
  operator: "Monitors the plant, acknowledges alerts, reports observations and dispatches work.",
  technician: "Executes assigned work orders and records inspections and completions.",
};

export default function TeamPage() {
  const me = useUser();
  const allowed = can.manageTeam(me);
  const { data: team, isLoading } = useTeam(allowed);
  const [adding, setAdding] = useState(false);
  const [issued, setIssued] = useState<TempPassword | null>(null);
  const manageable = can.manageableRoles(me);

  if (!allowed) {
    return (
      <PageContainer>
        <EmptyState icon={<Lock className="h-5 w-5" />} title="Staff list is restricted" body="Only the proprietor can view staff and manage accounts." />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title="Team & access"
        subtitle="Create accounts, assign roles and control access. New accounts get a one-time temporary password."
        actions={
          <Button variant="primary" onClick={() => setAdding(true)}>
            <UserPlus className="h-4 w-4" /> Add team member
          </Button>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(["proprietor", "supervisor", "operator", "technician"] as Role[]).map((r) => (
          <div key={r} className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-ink">{ROLE_LABEL[r]}</p>
              <span className="text-lg font-semibold text-ink tabular">{team?.filter((u) => u.role === r && u.active !== false).length ?? "—"}</span>
            </div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{ROLE_HELP[r]}</p>
          </div>
        ))}
      </div>

      {isLoading ? (
        <Skeleton className="h-72 w-full" />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
          <ul className="divide-y divide-line">
            {team?.map((u) => (
              <MemberRow key={u.user_id} user={u} me={me} manageable={manageable} onIssued={setIssued} />
            ))}
          </ul>
        </div>
      )}

      {adding && <AddMemberDialog roles={manageable} onClose={() => setAdding(false)} onIssued={setIssued} />}
      {issued && <TempPasswordDialog issued={issued} onClose={() => setIssued(null)} />}
    </PageContainer>
  );
}

function MemberRow({ user, me, manageable, onIssued }: { user: User; me: User; manageable: Role[]; onIssued: (t: TempPassword) => void }) {
  const now = useNow();
  const update = useUpdateTeamMember();
  const reset = useResetTeamMemberPassword();
  const isMe = user.user_id === me.user_id;
  const canManage = manageable.includes(user.role) && !isMe;
  const inactive = user.active === false;

  return (
    <li className={cn("flex flex-col gap-3 px-4 py-4 sm:px-5 lg:flex-row lg:items-center", inactive && "opacity-60")}>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar name={user.name} className="h-10 w-10 text-xs" />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
            {user.name}
            {isMe && <Badge tone="brand">You</Badge>}
            {inactive && <Badge tone="stale">Deactivated</Badge>}
            {!inactive && user.must_change_password && (
              <Badge tone="warn" icon={<KeyRound className="h-3 w-3" />}>
                Temporary password
              </Badge>
            )}
          </p>
          <p className="truncate text-xs text-muted">{user.email}</p>
          <p className="text-[11px] text-subtle">{user.last_login_at ? `Last sign-in ${ago(user.last_login_at, now)}` : "Never signed in"}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
        {canManage && !inactive ? (
          <div className="w-44">
            <Select
              aria-label={`Role for ${user.name}`}
              value={user.role}
              onChange={(e) => update.mutate({ id: user.user_id, patch: { role: e.target.value as Role } })}
              disabled={update.isPending}
            >
              {manageable.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </Select>
          </div>
        ) : (
          <Badge tone="neutral" className="h-8 px-3">
            {ROLE_LABEL[user.role]}
          </Badge>
        )}
        {canManage && (
          <>
            {!inactive && (
              <Button
                size="sm"
                loading={reset.isPending}
                onClick={() => {
                  if (confirm(`Issue a new temporary password for ${user.name}? Their current sessions will be signed out.`))
                    reset.mutate(user.user_id, { onSuccess: onIssued });
                }}
              >
                <KeyRound className="h-3.5 w-3.5" /> Reset password
              </Button>
            )}
            <Button
              size="sm"
              variant={inactive ? "secondary" : "ghost"}
              loading={update.isPending}
              onClick={() => {
                if (inactive || confirm(`Deactivate ${user.name}? They will be signed out and cannot sign in.`))
                  update.mutate({ id: user.user_id, patch: { active: inactive } });
              }}
            >
              {inactive ? <ShieldPlus className="h-3.5 w-3.5" /> : <ShieldOff className="h-3.5 w-3.5" />}
              {inactive ? "Reactivate" : "Deactivate"}
            </Button>
          </>
        )}
      </div>
    </li>
  );
}

function AddMemberDialog({ roles, onClose, onIssued }: { roles: Role[]; onClose: () => void; onIssued: (t: TempPassword) => void }) {
  const add = useAddTeamMember();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>(roles.includes("technician") ? "technician" : roles[0]);
  const valid = name.trim().length >= 2 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());

  return (
    <Dialog
      open
      onClose={onClose}
      title="Add team member"
      subtitle="They'll sign in with a one-time temporary password and choose their own."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!valid}
            loading={add.isPending}
            onClick={() =>
              add.mutate(
                { name: name.trim(), email: email.trim().toLowerCase(), role },
                {
                  onSuccess: (t) => {
                    onClose();
                    onIssued(t);
                  },
                },
              )
            }
          >
            <UserPlus className="h-4 w-4" /> Create account
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Full name" required>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Amaka Obi" autoFocus />
        </Field>
        <Field label="Work email" required>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" />
        </Field>
        <div>
          <p className="mb-1.5 text-xs font-medium text-muted">Role</p>
          <div className="grid gap-2">
            {roles.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                className={cn(
                  "flex items-start gap-3 rounded-xl border p-3 text-left transition-colors",
                  role === r ? "border-brand bg-brand-soft/60 ring-4 ring-brand/10" : "border-line hover:bg-surface-2",
                )}
              >
                <span className={cn("mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border", role === r ? "border-brand bg-brand" : "border-line-strong")}>
                  {role === r && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                </span>
                <span>
                  <span className="block text-sm font-semibold text-ink">{ROLE_LABEL[r]}</span>
                  <span className="block text-[11.5px] leading-relaxed text-muted">{ROLE_HELP[r]}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Dialog>
  );
}

function TempPasswordDialog({ issued, onClose }: { issued: TempPassword; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <Dialog
      open
      onClose={onClose}
      title="Temporary password issued"
      subtitle={`${issued.user.name} · ${issued.user.email}`}
      footer={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <p className="text-sm leading-relaxed text-muted">
        Share this password with {issued.user.name.split(" ")[0]} securely. It is shown <span className="font-semibold text-ink">only once</span>; they
        must replace it on first sign-in.
      </p>
      <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface-2 px-4 py-3.5">
        <code className="font-mono text-lg font-semibold tracking-wider text-ink">{issued.temporary_password}</code>
        <Button
          size="sm"
          onClick={() =>
            navigator.clipboard?.writeText(issued.temporary_password).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            })
          }
        >
          {copied ? <Check className="h-3.5 w-3.5 text-ok" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p className="mt-3 flex items-center gap-2 text-xs text-subtle">
        <Users className="h-3.5 w-3.5" /> Role: {ROLE_LABEL[issued.user.role]}
      </p>
    </Dialog>
  );
}
