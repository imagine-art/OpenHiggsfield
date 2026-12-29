import { redirect } from "next/navigation";

export const metadata = { title: "Start a project" };

export default function Page() {
  redirect("/supercomputer");
}
