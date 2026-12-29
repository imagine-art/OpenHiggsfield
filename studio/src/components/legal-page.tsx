import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { Children, isValidElement, type ReactNode } from "react";
import { PhoneBar } from "@/components/phone-bar";

const sectionId = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "");

/** The reading column and its jump links use the same section titles. */
export function LegalPage({ title, lead, updated, children }: {
  title: string;
  lead: string;
  updated: string;
  children: ReactNode;
}) {
  const headings = Children.toArray(children).flatMap(child =>
    isValidElement<{ title: string }>(child) && typeof child.props.title === "string" ? [child.props.title] : []);
  return (
    <div className="flex min-h-content min-w-0 flex-col">
      <PhoneBar className="h-[calc(3.25rem+env(safe-area-inset-top))]" />
      <div data-legal-page="" className="mx-auto grid w-full max-w-[1232px] min-w-0 items-start gap-12 px-8 pt-[60px] pb-16 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="sticky top-[calc(var(--chrome-top)+2rem)] hidden max-h-[calc(100dvh-var(--chrome-top)-4rem)] overflow-auto lg:block">
          <nav aria-label="On this page" className="flex flex-col border-l">
            {headings.map(name => (
              <Link key={name} href={"#" + sectionId(name)} prefetch={false} className="min-h-11 border-l-2 border-transparent px-4 py-3 text-sm leading-5 text-muted-foreground hover:border-primary hover:text-foreground focus-visible:underline">
                {name}
              </Link>
            ))}
          </nav>
        </aside>
        <article className="min-w-0">
          <header className="mb-10 text-center lg:text-left">
            <h1 className="font-heading text-[30px] leading-9 font-semibold tracking-tight lg:text-5xl lg:leading-[56px]">{title}</h1>
            <p className="mt-4 text-sm text-muted-foreground">Last updated {updated}</p>
            <p className="mt-6 text-base leading-7 text-pretty">{lead}</p>
          </header>
          <details className="mb-8 rounded-xl border px-4 lg:hidden">
            <summary className="cursor-pointer py-3 text-sm font-medium">On this page</summary>
            <nav aria-label="Sections" className="flex flex-col pb-2">
              {headings.map(name => (
                <Link key={name} href={"#" + sectionId(name)} prefetch={false} className="min-h-11 py-3 text-sm text-brand-text">{name}</Link>
              ))}
            </nav>
          </details>
          <div className="space-y-10">{children}</div>
          <footer className="mt-10 flex flex-wrap gap-x-6 border-t pt-4 text-sm">
            <Link href={title === "Terms" ? "/privacy" : "/terms"} className="py-3 text-brand-text hover:underline">{title === "Terms" ? "Privacy" : "Terms"}</Link>
            <Link href="/settings/licences" className="py-3 text-brand-text hover:underline">Credits and licences</Link>
            <Link href="/" className="py-3 text-brand-text hover:underline">Back to studio</Link>
          </footer>
        </article>
      </div>
    </div>
  );
}

export function LegalSection({ title, icon: Icon, children }: { title: string; icon?: LucideIcon; children: ReactNode }) {
  return (
    <section id={sectionId(title)} className="scroll-mt-16 lg:scroll-mt-6">
      <h2 className="flex items-center gap-3 font-heading text-[22px] leading-tight font-medium lg:text-2xl">
        {Icon && <Icon aria-hidden className="size-5 shrink-0 text-brand-text" />}
        {title}
      </h2>
      <div className="mt-3 space-y-4 text-base leading-7 text-pretty text-muted-foreground [&_a]:text-brand-text [&_a]:underline-offset-2 [&_a:hover]:underline">{children}</div>
    </section>
  );
}
