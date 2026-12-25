import { Suspense } from "react";
import { BillDetail } from "@/components/bills/bill-detail";

export const metadata = { title: "Bill" };

export default function BillPage() {
  return (
    <Suspense>
      <BillDetail />
    </Suspense>
  );
}
