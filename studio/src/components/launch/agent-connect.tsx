"use client";

import { useState } from "react";
import Link from "next/link";
import { useHydrated, useIsOwner } from "@/lib/api";
import { installedTools, type InstalledTool } from "@/lib/agent-directory";
import css from "./agent.module.css";

async function discover() {
  const call = async (id: number, method: "initialize" | "tools/list", params: object) => {
    const response = await fetch("/api/mcp", { method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", method, id, params }) });
    if (!response.ok) throw new Error();
    const reply = await response.json();
    if (reply.jsonrpc !== "2.0" || reply.id !== id || !reply.result) throw new Error();
    return reply.result;
  };
  const handshake = await call(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "Discovery", version: "1" } });
  if (!handshake.capabilities?.tools) throw new Error();
  return installedTools((await call(2, "tools/list", {})).tools);
}

export function AgentConnect() {
  const owner = useIsOwner();
  const hydrated = useHydrated();
  const [profile, setProfile] = useState("address");
  const [tools, setTools] = useState<InstalledTool[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const [query, setQuery] = useState("");
  const endpoint = hydrated ? location.origin + "/api/mcp" : "";
  const snippet = profile === "address" ? endpoint : JSON.stringify({ mcpServers: { studio: { type: "http", url: endpoint } } }, null, 2);
  const visible = tools.filter(item => (item.name + " " + item.title).toLowerCase().includes(query.trim().toLowerCase()));
  async function run() {
    setLoading(true);
    setFailed(false);
    try { setTools(await discover()); }
    catch { setFailed(true); }
    finally { setLoading(false); }
  }
  return <div className={css.connect}>
    <div>
      <h1>Use your studio <span>from another</span> assistant</h1>
      <ol>
        <li><h3>Choose a trusted app</h3>It needs to support an HTTP connection to this studio.</li>
        <li><h3>Review permissions</h3>Connect only a client you trust with this studio’s files and tools.</li>
        <li><h3>Keep confirmation on</h3>Review prices and changes before allowing any action.</li>
      </ol>
    </div>
    <section>
      <h2>Check the connection</h2>
      {owner ? <>
        <p>List this studio’s tools without running them.</p>
        {!tools.length ? <button className={css.primary} disabled={loading} onClick={run}>{loading ? "Checking…" : failed ? "Retry discovery" : "Find tools"}</button>
          : <>
            <button className={css.primary} onClick={() => { setTools([]); setQuery(""); }}>Clear results</button>
            <input type="search" value={query} placeholder="Search tools" aria-label="Search tools" onChange={event => setQuery(event.target.value)}/>
            <p role="status">{visible.length} of {tools.length} tools</p>
            <ul>{visible.map(item => <li key={item.name}>{item.title} · {item.reads ? "Read only" : "Review before use"}</li>)}</ul>
          </>}
        {failed && <p role="alert">Check the local studio is running and open this page as its owner. Then retry.</p>}
        <details>
          <summary>Advanced connection settings</summary>
          <p>Use this address in a client on this computer. Leave the server private.</p>
          <div>{[["address", "HTTP address"], ["config", "JSON setup"]].map(([value, name]) =>
            <button key={value} aria-pressed={value === profile} onClick={() => { setProfile(value); setCopyStatus(""); }}>{name}</button>)}</div>
          <pre>{snippet}</pre>
          <button onClick={async () => {
            try { await navigator.clipboard.writeText(snippet); setCopyStatus("Copied"); }
            catch { setCopyStatus("Select and copy the text above."); }
          }}>Copy setup</button> <span role="status">{copyStatus}</span>
          <p>If the studio is locked, configure access in your client’s secure settings. Never paste a secret in chat.</p>
          <p>To disconnect, remove this server in your client and revoke its access in <Link href="/settings#security">Settings</Link>.</p>
        </details>
      </> : <p>Only the studio owner can connect an assistant.</p>}
    </section>
  </div>;
}
