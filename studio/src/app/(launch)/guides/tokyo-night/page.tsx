import { Guide } from "@/components/learning/lessons";
import { courses } from "@/lib/studio-learning";

export const metadata = { title: "Night portraits" };

export default function Page() {
  return <Guide course={courses[2]} />;
}
