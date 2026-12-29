"use client";

import Link from "next/link";
import { ArrowRight, Check, ChevronLeft } from "lucide-react";
import { useState } from "react";
import { useStoredList } from "@/components/studio/stored-list";
import { courses, findLesson, helpPath, lessonPrompt, promptPath, type Lesson } from "@/lib/studio-learning";
import css from "./lessons.module.css";

const storage = "fuobe.learning.steps.v1";

export function Academy() {
  const [done] = useStoredList(storage);
  return <div role="main" className={css.academy}>
    <section>
      <h1>Learn to direct a scene</h1>
      <p>Start with a composition. Work through one change at a time and open the resulting draft in the studio.</p>
      <Link className={css.action} href="#courses">Choose a lesson <ArrowRight size={17}/></Link>
      <div aria-hidden className={css.poster}/>
    </section>
    <section id="courses">
      <h2>Practical lessons</h2>
      <p>Check off each exercise as you finish. Progress stays on this device.</p>
      <div className={css.grid}>
        {courses.map(course => {
          const finished = course.steps.filter((_, i) => done.includes(course.id + "-" + i)).length;
          return <Link href={"/guides/" + course.id} key={course.id}>
            <div aria-hidden style={{ backgroundImage: "url(/brand/art/" + course.image + ".svg)" }}/>
            <small>{finished} of {course.steps.length} complete</small>
            <h3>{course.title}</h3>{course.summary}
          </Link>;
        })}
      </div>
      <Link className={css.action} href={promptPath}>Practice writing prompts</Link> <Link className={css.action} href={helpPath}>Studio help</Link>
    </section>
  </div>;
}

export function HelpCenter() {
  const [text, setText] = useState("");
  const results = findLesson(text);
  return <div role="main" className={css.help}>
    <section>
      <h1>How can we help?</h1>
      <input type="search" placeholder="Find a topic or a tool" aria-label="Search help" value={text} onChange={event => setText(event.target.value)} />
      <p role="status">{results.length} {results.length === 1 ? "topic" : "topics"} · <Link href="/academy">All lessons</Link></p>
    </section>
    <section>
      <h2>{text ? "Search results" : "Start here"}</h2>
      <div className={css.grid}>
        {results.map(([title, summary, href]) => <Link key={href} href={href}>
          <h3>{title} <ArrowRight size={16}/></h3>{summary}
        </Link>)}
      </div>
      {!results.length && <p>No topics match. <button onClick={() => setText("")}>Clear search</button></p>}
    </section>
  </div>;
}

export function Guide({ course }: { course: Lesson }) {
  const [done, setDone] = useStoredList(storage);
  const [feedback, setFeedback] = useState("");
  const keys = course.steps.map((_, i) => course.id + "-" + i);
  const count = keys.filter(k => done.includes(k)).length;
  return <div role="main" className={css.lesson} data-course={course.id}>
    <section>
      <header>
        <Link href="/academy"><ChevronLeft size={17}/> Academy</Link>
        <span role="status">{count} of {keys.length} complete</span>
      </header>
      <article>
        <h1>{course.title}</h1><p>{course.summary}</p>
        <div className={css.cover} aria-hidden style={{ backgroundImage: "url(/brand/art/" + course.image + ".svg)" }}/>
        {course.steps.map(([title, text], index) => {
          const entry = lessonPrompt(course, index + 1);
          const key = keys[index];
          const complete = done.includes(key);
          return <section id={"step-" + index} key={key}>
            <small>Exercise {index + 1}</small>
            <h2>{title}</h2><p>{text}</p>
            <blockquote>{entry.prompt}</blockquote>
            <div className={css.row}>
              <Link className={css.action} prefetch={false} href={entry.href}>Open {course.image === "video" ? "video" : "image"} draft <ArrowRight size={16}/></Link>
              <button type="button" aria-pressed={complete} onClick={() => setDone(old => complete ? old.filter(x => x !== key) : [...old, key])}>
                {complete && <Check size={16}/>}{complete ? "Completed" : "Mark complete"}
              </button>
              <button type="button" onClick={async () => {
                try { await navigator.clipboard.writeText(entry.prompt); setFeedback(key); }
                catch { setFeedback(key + "-error"); }
              }}>Copy prompt</button>
            </div>
            <p role="status">{feedback === key ? "Copied" : feedback === key + "-error" ? "Select the prompt above to copy it." : ""}</p>
          </section>;
        })}
        <Link className={css.action} href="/academy">Back to the academy</Link>
      </article>
    </section>
    <aside>
      <h2>In this lesson</h2>
      {course.steps.map(([title], index) => <a href={"#step-" + index} key={title}>{index + 1}. {title} {done.includes(keys[index]) && <Check size={15}/>}</a>)}
      <Link href={helpPath}>Studio help</Link>
    </aside>
  </div>;
}

const examples = [
  ["Object", "A folded linen bag on a pale wooden bench."],
  ["Camera", "Overhead view, with space above the handle."],
  ["Light", "Soft morning sunlight through a slatted roof."],
] as const;

export function PromptGuide() {
  const [parts, setParts] = useState<string[]>(examples.map(item => item[1]));
  const prompt = parts.map(part => part.trim()).filter(Boolean).join(" ");
  return <div role="main" className={css.prompts}>
    <section>
      <h1>Build an image prompt from a subject, a viewpoint and light</h1>
      <p>Use a separate sentence for each decision. Change one at a time and compare the outputs in your Library.</p>
      <div className={css.grid}>
        {examples.map(([label], i) => <article key={label}>
          <label>{label}<textarea maxLength={380} rows={4} value={parts[i]} onChange={event => setParts(parts.map((part, n) => n === i ? event.target.value : part))}/></label>
        </article>)}
      </div>
      <blockquote>{prompt || "Write a description to continue."}</blockquote>
      <div className={css.row}>
        {prompt && <Link prefetch={false} className={css.action} href={"/image?" + new URLSearchParams({ prompt })}>Open image draft</Link>}
        <button onClick={() => setParts(examples.map(item => item[1]))}>Reset example</button>
      </div>
      <p>Choose a supported model in Image. A draft puts your wording in the address bar. Keep any private details out.</p>
    </section>
  </div>;
}
