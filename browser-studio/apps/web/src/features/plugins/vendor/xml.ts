// Writer extracted from Augani/openreel-video ed150e8900a6b75713d4fd57418ea132e1a0a888
// packages/core/src/interchange/xml.ts. MIT, see openreel.LICENSE.txt.
export function escapeXml(value: string): string {
  return (
    value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      // strip characters XML 1.0 forbids
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
  );
}

type Attrs = Record<string, string | number | undefined>;

/** Tiny indenting XML writer. */
export class XmlWriter {
  private readonly lines: string[] = [];
  private depth = 0;

  raw(line: string): this {
    this.lines.push("  ".repeat(this.depth) + line);
    return this;
  }

  private attrString(attrs?: Attrs): string {
    if (!attrs) return "";
    return Object.entries(attrs)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => ` ${k}="${escapeXml(String(v))}"`)
      .join("");
  }

  open(name: string, attrs?: Attrs): this {
    this.raw(`<${name}${this.attrString(attrs)}>`);
    this.depth++;
    return this;
  }

  close(name: string): this {
    this.depth--;
    return this.raw(`</${name}>`);
  }

  leaf(name: string, text: string | number, attrs?: Attrs): this {
    return this.raw(`<${name}${this.attrString(attrs)}>${escapeXml(String(text))}</${name}>`);
  }

  empty(name: string, attrs?: Attrs): this {
    return this.raw(`<${name}${this.attrString(attrs)}/>`);
  }

  toString(header: string[] = []): string {
    return [...header, ...this.lines].join("\n") + "\n";
  }
}
