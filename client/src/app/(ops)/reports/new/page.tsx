import { Suspense } from "react";
import type { Metadata } from "next";
import { NewReportForm } from "./new-report-form";

export const metadata: Metadata = { title: "New report" };

export default function NewReportPage() {
  return (
    <Suspense>
      <NewReportForm />
    </Suspense>
  );
}
