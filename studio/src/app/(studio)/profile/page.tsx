import type { Metadata } from "next";
import { Profile } from "@/components/nav/profile";

export const metadata: Metadata = { title: "Profile", robots: { index: false, follow: false } };

export default function Page() {
  return <Profile />;
}
