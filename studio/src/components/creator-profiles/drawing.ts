export function saveDrawing(svg: SVGSVGElement, filename: string, width: number, height: number, hue = 0) {
  // Only inline studio drawings with no remote references or user content reach here.
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.setAttribute("style", hue ? "filter:hue-rotate(" + hue + "deg)" : "");
  const link = document.createElement("a");
  link.download = filename + ".svg";
  link.href = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
