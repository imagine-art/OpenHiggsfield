import { redirect } from "next/navigation";

export const metadata = { title: "Studio help" };

export default function Page() {
  redirect("/creator-hub/help-center");
}
