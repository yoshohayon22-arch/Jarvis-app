import type { ReactNode } from "react";
import { Shell } from "@/components/friyday/shell";

export default function AppLayout({ children }: { children: ReactNode }) {
  return <Shell>{children}</Shell>;
}
