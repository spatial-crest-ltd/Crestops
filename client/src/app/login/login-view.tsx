"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, LogIn } from "lucide-react";
import { AuthLayout } from "@/components/auth/auth-layout";
import { FullScreenLoader, useHydrated } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Field, Input, PasswordInput } from "@/components/ui/form";
import { useLogin, useMe } from "@/lib/queries";

/** Only same-app paths, never an external URL (open-redirect guard). */
export function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") ? next : "/home";
}

export function LoginView() {
  const router = useRouter();
  const params = useSearchParams();
  const hydrated = useHydrated();
  const me = useMe();
  const login = useLogin();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const next = safeNext(params.get("next"));

  // Already signed in → straight through.
  useEffect(() => {
    if (!me.data) return;
    router.replace(me.data.must_change_password ? `/change-password?next=${encodeURIComponent(next)}` : next);
  }, [me.data, next, router]);

  if (!hydrated || me.isLoading || me.data) return <FullScreenLoader />;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    login.mutate(
      { email, password },
      {
        onSuccess: (user) =>
          router.replace(user.must_change_password ? `/change-password?next=${encodeURIComponent(next)}` : next),
      },
    );
  };

  return (
    <AuthLayout>
      <h2 className="text-2xl font-semibold tracking-tight text-ink">Sign in</h2>
      <p className="mt-1.5 text-sm text-muted">Use your CrestOps account to open the operations console.</p>

      <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
        {login.isError && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-alarm/30 bg-alarm-soft px-3.5 py-3 text-sm text-alarm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {login.error instanceof Error ? login.error.message : "Sign-in failed"}
          </div>
        )}
        <Field label="Email">
          <Input
            type="email"
            autoComplete="username"
            inputMode="email"
            autoFocus
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
          />
        </Field>
        <Field label="Password">
          <PasswordInput autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={login.isPending} disabled={!email || !password}>
          <LogIn className="h-4 w-4" />
          Sign in
        </Button>
      </form>

      <p className="mt-8 text-xs leading-relaxed text-subtle">
        Accounts are created by your proprietor or supervisor. Forgotten your password? Ask them to issue a temporary one from
        the Team page.
      </p>
    </AuthLayout>
  );
}
