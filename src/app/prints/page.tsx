import type { Metadata } from "next";
import { DivisionPage } from "@/components/division-page";
import { divisions } from "@/lib/divisions";

export const metadata: Metadata = { title: "PRINTS" };

export default function PrintsPage() {
  return <DivisionPage division={divisions[0]} />;
}
