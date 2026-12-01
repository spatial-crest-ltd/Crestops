import { Suspense } from "react";
import { AssetDetail } from "./asset-detail";

export default function AssetPage() {
  return (
    <Suspense>
      <AssetDetail />
    </Suspense>
  );
}
