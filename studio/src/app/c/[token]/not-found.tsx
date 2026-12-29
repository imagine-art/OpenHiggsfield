import { Link2Off } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";

export default function MissingChat() {
  return (
    <main className="flex min-h-svh flex-col px-5 py-6 sm:px-8">
      <Link href="/" prefetch={false} className="self-start font-heading text-[22px]">{BRAND.name}</Link>
      <div className="mx-auto flex max-w-[430px] flex-1 flex-col items-center justify-center pb-[10vh] text-center">
        <span className="grid size-12 place-items-center rounded-2xl bg-brand-faint text-brand-text"><Link2Off aria-hidden className="size-5" /></span>
        <h1 className="mt-5 font-heading text-[34px] leading-tight text-balance">This chat is unavailable</h1>
        <p className="mt-2 text-[15px] text-pretty text-muted-foreground">
          The person who shared it may have removed the chat or changed its link. Ask them for the latest link.
        </p>
        <Button asChild className="mt-6 h-11 rounded-full px-5">
          <Link href="/chat" prefetch={false}>Start a new chat</Link>
        </Button>
      </div>
    </main>
  );
}
