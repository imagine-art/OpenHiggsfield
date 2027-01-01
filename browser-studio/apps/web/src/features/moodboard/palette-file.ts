export function paletteFile(colours: string[], format: 'css' | 'svg') {
  // Only accept the hex codes produced by mainColours, including on restored boards.
  if (!colours.length || colours.some(code => !/^#[0-9a-f]{6}$/i.test(code)))
    throw Error('The palette needs at least one valid colour.');

  if (format === 'css') {
    const properties = colours.map((code, i) => `  --moodboard-${i + 1}: ${code};`);
    return new Blob([':root {\n', properties.join('\n'), '\n}\n'], { type: 'text/css' });
  }

  const width = colours.length * 120;
  const swatches = colours.map((code, i) => {
    const x = i * 120;
    return `  <rect x="${x}" width="120" height="116" fill="${code}"/>
  <text x="${x + 60}" y="141">${code}</text>`;
  });
  return new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="156" viewBox="0 0 ${width} 156">
  <rect width="100%" height="100%" fill="white"/>
  <g font-family="monospace" font-size="16" text-anchor="middle" fill="black">
${swatches.join('\n')}
  </g>
</svg>\n`], { type: 'image/svg+xml' });
}
