"use client";

import { ArrowRight, ArrowUpRight, Heart, Search, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useState } from "react";
import { FavouriteButton } from "@/components/preset-favourite";
import { useStorageClaimed } from "@/components/storage-claim";
import { MediaSlot, type SlotValue } from "@/components/studio/media-slot";
import { useStoredList } from "@/components/studio/stored-list";
import { useIsOwner } from "@/lib/api";
import { CATEGORIES, FORMATS, interleaved, templatesFor, TEMPLATE_INDEX, type MarketingCategory, type MarketingTemplate } from "@/lib/catalog/marketing";
import { readKept, saveKept } from "@/lib/kept-draft";
import { toggleFavourite } from "@/lib/preset-lists";
import { cn } from "@/lib/utils";
import { acceptsBrief, BRIEF_KEY, BRIEF_LENGTH, briefPath, readBrief } from "./brief";
import { TemplatePreview } from "./template-preview";
import styles from "./showcase.module.css";

type Format = "image" | "video";
type Category = "all" | MarketingCategory;

export function Showcase() {
  const router = useRouter();
  const owner = useIsOwner();
  const claimed = useStorageClaimed();
  const [photo, setPhoto] = useState<SlotValue | null>(null);
  const [prompt, setPrompt] = useState("");
  const [format, setFormat] = useState<Format>("video");
  const [category, setCategory] = useState<Category>("all");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useStoredList("fuobe.marketing.favourites");
  const [query, setQuery] = useState("");
  const [show, setShow] = useState(20);
  const [error, setError] = useState("");
  const search = useDeferredValue(query.trim().toLowerCase());
  const list = templatesFor(category, favoritesOnly ? "all" : format, owner)
    .filter((t) => !favoritesOnly || favorites.includes(t.id))
    .filter((t) => !search || [t.name, FORMATS[t.format].cardLabel, FORMATS[t.format].name].join(" ").toLowerCase().includes(search));
  const ordered = category === "all" ? interleaved(list) : list;
  const defaultTemplate = TEMPLATE_INDEX.get(format === "image" ? "ps-sunlit-plinth" : "mh-orbit-hero")!;

  function open(t: MarketingTemplate) {
    if (photo?.uploading) return;
    const brief = { created: Date.now(), prompt: prompt.trim(), photo: photo?.ref || "", template: t.id };
    if (!acceptsBrief(t, brief.photo, brief.prompt)) {
      setError("This layout uses its own text fields. Pick a product template, or clear the brief first.");
      document.querySelector("[data-marketing-brief]")?.scrollIntoView({ block: "center" });
      return;
    }
    if (brief.photo || brief.prompt) {
      if (!owner || !claimed) return;
      saveKept(BRIEF_KEY, brief);
      if (!readKept(BRIEF_KEY, (v) => readBrief(v, t.id, String(brief.created), owner, Date.now()))) {
        setError("The studio could not keep this brief. Allow tab storage or open the editor and add the photo there.");
        return;
      }
    }
    setError("");
    router.push(briefPath(brief));
  }

  function selectFormat(next: Format) {
    setFormat(next);
    setCategory("all");
    setFavoritesOnly(false);
    setShow(20);
  }

  return (
    <div role="main" className={styles.studio} data-showcase>
      <section className={styles.hero}>
        <h1>Product campaigns</h1>
        <p>Plan a product shot or short film.</p>
        {owner ? (
          <form data-marketing-brief className={styles.brief} onSubmit={(e) => { e.preventDefault(); open(defaultTemplate); }}>
            <div className={styles.prompt}>
              <MediaSlot kind="image" slotKey="marketing-intro" value={photo} onChange={(v) => { setPhoto(v); setError(""); }} label="Product" />
              <textarea aria-label="Creative brief" placeholder="Describe the light, setting and action" maxLength={BRIEF_LENGTH} value={prompt} onChange={(e) => { setPrompt(e.target.value); setError(""); }} />
            </div>
            <div className={styles.controls}>
              <button type="button" aria-pressed={format === "video"} onClick={() => selectFormat("video")}>Video</button>
              <button type="button" aria-pressed={format === "image"} onClick={() => selectFormat("image")}>Image</button>
              <button type="submit" disabled={!claimed || !!photo?.uploading}>{photo?.uploading ? "Uploading" : "Open editor"}<ArrowRight size={15}/></button>
            </div>
          </form>
        ) : (
          <div className={styles.brief}>
            <p>Browse the templates. The studio owner can attach product photos and open model settings.</p>
            <Link className={styles.guestLink} href="/marketing">Open Marketing <ArrowRight size={16}/></Link>
          </div>
        )}
        {error ? <p role="alert" className={styles.error}>{error}</p> :
          <Link href={owner ? "/marketing/campaign" : "/ads"} className={styles.campaign}>
            <Sparkles size={15}/>{owner ? "Build a campaign without a model" : "Open Ads Studio"}<ArrowUpRight size={14}/>
          </Link>}
      </section>
      <nav className={styles.nav} aria-label="Template view">
        <select aria-label="Template format" value={favoritesOnly ? "" : format} onChange={(e) => selectFormat(e.target.value as Format)}>
          <option value="" disabled>All formats</option>
          <option value="video">Video templates</option>
          <option value="image">Image templates</option>
        </select>
        <button type="button" aria-pressed={favoritesOnly} onClick={() => { setFavoritesOnly(!favoritesOnly); setCategory("all"); setQuery(""); setShow(20); }}>
          <Heart size={14}/> Favourites
        </button>
        <Link href="/marketing?tab=generations">My results</Link>
      </nav>
      <section aria-labelledby="marketing-layouts" className={styles.catalog}>
        <div className={styles.search}>
          <h2 id="marketing-layouts">Browse templates</h2>
          <label><Search size={16}/><input type="search" aria-label="Search templates" placeholder="Search" value={query} onChange={(e) => { setQuery(e.target.value); setShow(20); }} /></label>
          <div className={styles.categories} role="group" aria-label="Categories">
            {CATEGORIES.filter((c) => c.id === "all" || templatesFor(c.id, favoritesOnly ? "all" : format, owner).length > 0).map((c) => (
              <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => { setCategory(c.id); setShow(20); }}>{c.label}</button>
            ))}
          </div>
        </div>
        <div>
          {ordered.length ? (
            <div className={styles.grid}>
              {ordered.slice(0, show).map((t) => (
                <div className={styles.tile} key={t.id} data-offer={t.id}>
                  <button type="button" className={styles.card} aria-label={"Open " + t.name} disabled={!!photo?.uploading} onClick={() => open(t)}>
                    <TemplatePreview id={"show-" + t.id} look={t.look} video={FORMATS[t.format].kind === "video"} />
                    <span>{FORMATS[t.format].cardLabel}</span>
                    <strong>{t.name}</strong>
                  </button>
                  <FavouriteButton name={t.name} on={favorites.includes(t.id)} onToggle={() => setFavorites((f) => toggleFavourite(f, t.id))} className={cn("absolute top-2 right-2 bg-black/60 text-white hover:bg-black/85", favorites.includes(t.id) && "text-rose-300")} />
                </div>
              ))}
            </div>
          ) : (
            <div className={styles.none}>
              <p>{favoritesOnly && !favorites.length ? "Use a heart on a template to keep it here." : "No templates match these filters."}</p>
              <button type="button" onClick={() => { selectFormat(format); setQuery(""); }}>Show all templates</button>
            </div>
          )}
          {show < ordered.length && <button type="button" className={styles.more} onClick={() => setShow((n) => n + 20)}>Show more</button>}
        </div>
      </section>
    </div>
  );
}
