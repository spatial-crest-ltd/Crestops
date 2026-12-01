"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Check, KeyRound, ShieldAlert } from "lucide-react";
import { safeNext } from "@/app/login/login-view";
import { AuthLayout } from "@/components/auth/auth-layout";
import { FullScreenLoader, useHydrated } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Field, PasswordInput } from "@/components/ui/form";
import { useChangePassword, useMe } from "@/lib/queries";
import { cn } from "@/lib/utils";

export function ChangePasswordView() {
  const router = useRouter();
  const params = useSearchParams();
  const hydrated = useHydrated();
  const me = useMe();
  const change = useChangePassword();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const target = safeNext(params.get("next"));

  useEffect(() => {
    if (me.isError) router.replace(`/login?next=${encodeURIComponent("/change-password")}`);
  }, [me.isError, router]);

  if (!hydrated || !me.data) return <FullScreenLoader />;
  const forced = !!me.data.must_change_password;
  const email = me.data.email ?? "";

  // Same rules as the server (auth.check_strength) so problems show before submitting.
  const rules = [
    { ok: next.length >= 10, label: "At least 10 characters" },
    { ok: /[A-Za-z]/.test(next) && /\d/.test(next), label: "Letters and numbers" },
    { ok: !!next && next.toLowerCase() !== email.toLowerCase(), label: "Not your email address" },
    { ok: !!next && next !== current, label: "Different from the current password" },
  ];
  const valid = current && rules.every((r) => r.ok) && next === confirm;

  return (
    <AuthLayout>
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-soft text-brand">
        <KeyRound className="h-5 w-5" />
      </span>
      <h2 className="mt-5 text-2xl font-semibold tracking-tight text-ink">{forced ? "Set your password" : "Change password"}</h2>
      <p className="mt-1.5 text-sm text-muted">
        Signed in as <span className="font-medium text-ink">{me.data.name}</span> · {email}
      </p>

      {forced && (
        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-warn/30 bg-warn-soft px-3.5 py-3 text-[13px] leading-relaxed text-warn">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          You signed in with a temporary password. Choose your own before continuing.
        </div>
      )}

      <form
        className="mt-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) change.mutate({ current, next }, { onSuccess: () => router.replace(target) });
        }}
      >
        {change.isError && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-alarm/30 bg-alarm-soft px-3.5 py-3 text-sm text-alarm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {change.error instanceof Error ? change.error.message : "Could not change password"}
          </div>
        )}
        <Field label={forced ? "Temporary password" : "Current password"}>
          <PasswordInput autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} autoFocus />
        </Field>
        <Field label="New password">
          <PasswordInput autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
        <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {rules.map((r) => (
            <li key={r.label} className={cn("flex items-center gap-1.5 text-[12px]", r.ok ? "text-ok" : "text-subtle")}>
              <Check className={cn("h-3.5 w-3.5", !r.ok && "opacity-40")} />
              {r.label}
            </li>
          ))}
        </ul>
        <Field label="Confirm new password" hint={confirm && confirm !== next ? "Passwords do not match" : undefined}>
          <PasswordInput autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={!valid} loading={change.isPending}>
          {forced ? "Save and continue" : "Update password"}
        </Button>
        {!forced && (
          <Link href={target} className="block text-center text-sm text-muted hover:text-ink">
            Cancel
          </Link>
        )}
      </form>
      <p className="mt-6 text-xs leading-relaxed text-subtle">Changing your password signs you out on your other devices.</p>
    </AuthLayout>
  );
}
