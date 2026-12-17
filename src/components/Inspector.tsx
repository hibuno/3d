import { Button } from "./ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "./ui/collapsible";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "./ui/select";
import {
  CheckCircle2,
  CircleAlert,
  ChevronDown,
  ChevronUp,
  Terminal,
  Box,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import type { EvalResult } from "../sculta/protocol";

export default function Inspector({
  result,
  error,
  notice,
  tab,
  setTab,
}: {
  result?: EvalResult;
  error: string;
  notice: string;
  tab: string;
  setTab: (t: string) => void;
}) {
  const [part, setPart] = useState("");
  const obs = result?.observation,
    analysis = result?.analyze;
  const names = Object.keys(obs?.parts ?? {});
  const name = names.includes(part) ? part : names[0];
  const inv = obs?.parts[name],
    info = analysis?.features[name];
  const lint = analysis?.lint;
  return (
    <section className={"inspector " + (!tab ? "closed" : "")}>
      <div className="row tabs">
        {["Console", "Inspector", "Lint"].map((t, i) => {
          const Icon = [Terminal, Box, ShieldCheck][i];
          return (
            <Button
              variant="ghost"
              size="sm"
              key={t}
              className={tab === t ? "selected" : ""}
              onClick={() => setTab(t)}
            >
              <Icon />
              {t}
            </Button>
          );
        })}
        <Button
          variant="ghost"
          size="sm"
          className="push"
          aria-label="Toggle console"
          onClick={() => setTab(tab ? "" : "Console")}
        >
          {tab ? <ChevronDown /> : <ChevronUp />}
        </Button>
      </div>
      {tab && (
        <div className="report">
          {tab === "Console" && (
            <>
              {error ? (
                <div className="error">
                  <CircleAlert /> {error}
                </div>
              ) : (
                obs && (
                  <div className="success row">
                    <CheckCircle2 />
                    Build successful{" "}
                    <span className="push">{obs.elapsed_ms.toFixed(1)} ms</span>
                  </div>
                )
              )}
              {notice && <div>{notice}</div>}
              {obs && (
                <>
                  <div>
                    {names.length} {names.length === 1 ? "part" : "parts"}{" "}
                    generated ·{" "}
                    {Object.values(obs.parts)
                      .reduce((a, p) => a + p.tris, 0)
                      .toLocaleString("en-US")}{" "}
                    triangles
                  </div>
                  {obs.warnings.map((w) => (
                    <div key={w}>{w}</div>
                  ))}
                  <Collapsible>
                    <CollapsibleTrigger asChild>
                      <Button variant="ghost" size="sm">
                        <ChevronDown />
                        Engine output
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <pre>{obs.text}</pre>
                    </CollapsibleContent>
                  </Collapsible>
                </>
              )}
            </>
          )}
          {tab === "Inspector" &&
            (inv ? (
              <>
                <Select value={name} onValueChange={setPart}>
                  <SelectTrigger aria-label="Inspect part">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {names.map((n) => (
                      <SelectItem key={n} value={n}>
                        {n}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div>
                  Size: {inv.size.map((v) => +v.toFixed(4)).join(" × ")}{" "}
                  {info?.unit}
                </div>
                <div>
                  Volume: {+inv.volume.toPrecision(6)} · Surface:{" "}
                  {+inv.surface_area.toPrecision(6)}
                </div>
                <div>
                  {inv.non_manifold_edges} non-manifold · {inv.boundary_edges}{" "}
                  boundary edges · Genus {inv.genus}
                </div>
                {info && (
                  <Collapsible>
                    <CollapsibleTrigger asChild>
                      <Button variant="ghost" size="sm">
                        <ChevronDown />
                        Features & wall thickness
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <pre>{info.text}</pre>
                    </CollapsibleContent>
                  </Collapsible>
                )}
              </>
            ) : (
              "Run a model to inspect its parts."
            ))}
          {tab === "Lint" &&
            (lint ? (
              <>
                <pre>{lint.text}</pre>
                {lint.contacts.map((c) => (
                  <div key={c.a + c.b}>
                    {c.a} / {c.b}: {c.kind} ({c.min_distance})
                  </div>
                ))}
              </>
            ) : (
              "Run a model to check geometry."
            ))}
        </div>
      )}
    </section>
  );
}
