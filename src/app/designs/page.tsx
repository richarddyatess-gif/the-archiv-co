import type { Metadata } from "next";
import { DivisionPage } from "@/components/division-page";
import { divisions } from "@/lib/divisions";

export const metadata: Metadata = { title: "DESIGNS" };

export default function DesignsPage() {
  return <DivisionPage division={divisions[2]} />;
}
