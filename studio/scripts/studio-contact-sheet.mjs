// Build a private, offline contact sheet from check-studio-layout.mjs screenshots.
import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const colab = process.argv.includes("--colab");
const localImage = process.argv.includes("--local-image");
const folder = colab ? "coverage/colab-studio" : localImage ? "coverage/local-image" : "coverage/studio-layout";
const files = readdirSync(folder).filter(name => /^(375|768|1440)-[a-zA-Z0-9._-]+\.png$/.test(name));
const pages = [...new Set(files.map(file => file.slice(file.indexOf("-") + 1, -4)))];
const complete = pages.filter(name => [375, 768, 1440].every(width =>
  files.includes(width + "-" + name + ".png") || (colab && name === "connections" && width === 1440 && files.includes("1440-settings.png"))));
if (!complete.length) throw new Error("Run the layout check at all three widths first.");
const markup = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>OpenHiggsfield • Local screen review</title>
<style>
*{box-sizing:border-box}
body{background:#101214;color:#f3f6f5;font:15px/1.45 system-ui,sans-serif;margin:auto;max-width:1800px;padding:0 3vw}
header{background:#101214f2;backdrop-filter:blur(16px);position:sticky;top:0;z-index:1;display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:20px 0;border-bottom:1px solid #303433}
h1{font-size:19px;margin:0 auto 0 0;letter-spacing:-.035em}
b{color:#56e8c3}
input,button{border:1px solid #3c4443;color:inherit;background:#1a1d1e;border-radius:12px;padding:10px 14px;font:inherit}
input{min-width:0;width:min(100%,22rem)}
button{cursor:pointer}
button:hover,a:hover{color:#56e8c3}
:focus-visible{outline:2px solid #56e8c3;outline-offset:4px}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(360px,100%),1fr));gap:24px;padding:24px 0}
article{min-width:0;border-radius:18px;background:#1a1c1e;border:1px solid #2b3030;padding:14px}
article[hidden]{display:none}
h2{font-size:14px;overflow-wrap:anywhere;margin:0 0 14px}
section{display:grid;gap:10px;grid-template-columns:2fr 3fr 5fr}
a{display:block;color:#b7c2c0;text-decoration:none;font-size:12px;text-align:center}
img{display:block;width:100%;height:auto;border-radius:6px;margin:0 auto 8px;outline:1px solid #343938}
output,p{color:#b7c2c0;font-size:13px}
main.large{display:block}
main.large article{margin-bottom:20px}
@media(max-width:650px){main.large section{grid-template-columns:1fr}header{padding:10px 0}h1{width:100%}}
</style>
<header>
<h1><b>OpenHiggsfield</b> / ${colab ? "Colab and settings" : localImage ? "Local image setup" : "Screen review"}</h1>
<input type="search" aria-label="Find a page" placeholder="Find a page">
<output aria-live="polite"></output>
<button type="button" aria-pressed="false">Enlarge</button>
</header>
<p>Private local captures · Select a screenshot to inspect it at full size. These images show the latest capture of each page, which can span multiple builds.</p>
<main></main>
<script>
const pages = ${JSON.stringify(complete.sort())};
const main = document.querySelector("main");
const input = document.querySelector("input");
for(const name of pages){
  const card=document.createElement("article");
  const label=${colab}?name.replaceAll("-"," "):name==="home"?"/":"/"+name.replaceAll("_","/");
  card.dataset.label=label;
  const title=document.createElement("h2");
  title.textContent=label;
  card.append(title);
  const shots=document.createElement("section");
  for(const [width,height] of [[375,812],[768,1024],[1440,900]]){
    const inlineConnections=${colab} && name==="connections" && width===1440;
    const file=width+"-"+(inlineConnections?"settings":name)+".png";
    const link=document.createElement("a");
    link.href=file;
    link.target="_blank";
    link.rel="noopener";
    const image=new Image(width,height);
    image.loading="lazy";
    image.alt=label+" at "+width+" pixels";
    image.src=file;
    link.append(image,width+" px");
    shots.append(link);
  }
  card.append(shots);
  main.append(card);
}
function filter(){
  let count=0;
  for(const card of main.children){
    card.hidden=!card.dataset.label.toLowerCase().includes(input.value.trim().toLowerCase());
    if(!card.hidden)count++;
  }
  document.querySelector("output").textContent=count+" of "+pages.length+" pages";
}
input.addEventListener("input",filter);
filter();
document.querySelector("button").onclick=function(){
  const large=main.classList.toggle("large");
  this.setAttribute("aria-pressed",String(large));
  this.textContent=large?"Grid":"Enlarge";
};
</script>
</html>`;
writeFileSync(join(folder, "index.html"), markup);
console.log("Local screen review", complete.length, "pages");
