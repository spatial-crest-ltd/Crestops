import { Suspense } from "react";
import type { Metadata } from "next";
import { ChangePasswordView } from "./change-password-view";

export const metadata: Metadata = { title: "Change password" };

export default function ChangePasswordPage() {
  return (
    <Suspense>
      <ChangePasswordView />
    </Suspense>
  );
}
