import { Suspense } from "react";
import type { Metadata } from "next";
import { TwinView } from "./twin-view";

export const metadata: Metadata = { title: "Digital Twin" };

export default function TwinPage() {
  return (
    <Suspense>
      <TwinView />
    </Suspense>
  );
}
