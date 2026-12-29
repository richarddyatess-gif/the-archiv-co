import type { Metadata } from "next";
import { DivisionPage } from "@/components/division-page";
import { divisions } from "@/lib/divisions";

export const metadata: Metadata = { title: "STUDIOS" };

export default function StudiosPage() {
  return <DivisionPage division={divisions[1]} />;
}
