import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogContent,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import Timeline from "./components/Timeline";
import { motions, easing, type Easing } from "./components/motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { undo, redo } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import {
  BookOpen,
  Bot,
  Box,
  Boxes,
  Check,
  ChevronDown,
  CloudCheck,
  CodeXml,
  Copy,
  Download,
  Ellipsis,
  Expand,
  FileCode2,
  Focus,
  Grid3X3,
  LayoutGrid,
  Minimize,
  Moon,
  Play,
  Redo2,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Triangle,
  Undo2,
  Upload,
} from "lucide-react";
import Viewer, {
  type Display,
  type View,
  type Motion,
} from "./components/Viewer";
import { angles } from "./components/angles";
import CodeEditor from "./components/CodeEditor";
import Inspector from "./components/Inspector";
import SpecPanel from "./components/SpecPanel";
import { getScultaClient, downloadBytes } from "./sculta/client";
import { EXAMPLES } from "./sculta/examples";
import {
  EXPORT_FORMATS,
  type EvalResult,
  type ScultaExportFormat,
  type TxAction,
} from "./sculta/protocol";
import "./App.css";

const client = getScultaClient();
const agent = {};
const params = /^([a-zA-Z_]\w*)\s*=\s*(-?\d+(?:\.\d+)?) *$/gm;

const initial: Display = {
  dark: localStorage.theme === "dark",
  wire: false,
  grid: true,
  view: "Isometric",
  nonce: 0,
  motion: "Turntable",
  time: 0,
  easing: "Ease in-out",
  spread: 0.55,
};
const saveText = (text: string, name: string) =>
  downloadBytes(new TextEncoder().encode(text), name, "text/plain");
const apiExample = `await window.sculta.run("part = box(4,2,1)")
await window.sculta.inspect()
window.sculta.view("Top")
window.sculta.animate("Swing", true)`;

export default function App() {
  const [code, updateCode] = useState<string>(
    () =>
      localStorage["studio.code"] ??
      localStorage["sculta.code.v1"] ??
      EXAMPLES.find((e) => e.id === "spur")!.code,
  );
  const sourceRef = useRef(code);
  const setCode = useCallback((text: string) => {
    sourceRef.current = text;
    updateCode(text);
  }, []);
  const [name, setName] = useState<string>(
    () =>
      localStorage["studio.name"] ??
      EXAMPLES.find((e) => e.code === code)?.title ??
      "Untitled",
  );
  const [result, setResult] = useState<EvalResult>();
  const [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(true),
    [ready, setReady] = useState(false);
  const [strict, setStrict] = useState(true),
    [auto, setAuto] = useState(false),
    [scene, setScene] = useState(true);
  const [tab, setTab] = useState("Console"),
    [parameters, setParameters] = useState(false);
  const [popup, show] = useState(""),
    [tag, setTag] = useState("default"),
    [query, search] = useState("");
  const [display, setDisplay] = useState(initial),
    [full, expand] = useState(false);
  const [playing, play] = useState(false),
    [duration, setDuration] = useState(6),
    [speed, setSpeed] = useState(1),
    [loop, repeat] = useState(true);
  const [saved, save] = useState(false),
    [copied, copy] = useState(false);
  const editor = useRef<EditorView | null>(null),
    file = useRef<HTMLInputElement>(null);
  const last = useRef(code);
  const [evaluated, setEvaluated] = useState(code);
  const [blank, setBlank] = useState<number | null>(null);
  const dirty = code !== evaluated;
  const parts = Object.values(result?.observation.parts ?? {});
  const total = (k: "verts" | "faces") =>
    parts.reduce((a, p) => a + p[k], 0).toLocaleString("en-US");
  const example = EXAMPLES.find((e) => e.title === name);
  const filename =
    name.toLowerCase().replace(/\W+/g, "_").replace(/_$/, "") || "model";
  const change = (d: Partial<Display>) => setDisplay((p) => ({ ...p, ...d }));
  const view = (v: View) => {
    if (!Object.hasOwn(angles, v)) throw Error("Unknown view");
    setDisplay((p) => ({ ...p, view: v, nonce: p.nonce + 1 }));
    show("");
  };
  const animate = (motion: Motion, running = true, curve?: Easing) => {
    if (!motions.includes(motion)) throw Error("Unknown animation");
    if (curve !== undefined && !Object.hasOwn(easing, curve))
      throw Error("Unknown easing");
    change({ motion, time: 0, ...(curve ? { easing: curve } : {}) });
    play(running);
  };
  const backwards = useRef(false);
  useEffect(() => {
    if (!playing) return;
    let prev = performance.now(),
      frame = 0;
    function tick(now: number) {
      const delta = ((now - prev) * speed) / (duration * 1000);
      prev = now;
      const reverse = backwards.current;
      setDisplay((p) => {
        if (p.motion === "Explode" && loop)
          return {
            ...p,
            time: Math.max(0, Math.min(1, p.time + (reverse ? -delta : delta))),
          };
        return {
          ...p,
          time: loop ? (p.time + delta) % 1 : Math.min(1, p.time + delta),
        };
      });
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, loop, duration]);
  useEffect(() => {
    if (!playing || display.time === 0) backwards.current = false;
    else if (display.time === 1) backwards.current = true;
    if (display.time === 1 && !loop && playing)
      queueMicrotask(() => play(false));
  }, [display.time, loop, playing]);
  useEffect(() => {
    document.documentElement.dataset.theme = display.dark ? "dark" : "light";
    localStorage.theme = display.dark ? "dark" : "light";
  }, [display.dark]);
  useEffect(() => {
    try {
      localStorage["studio.code"] = code;
      localStorage["studio.name"] = name;
      queueMicrotask(() => save(true));
    } catch {
      queueMicrotask(() => save(false));
    }
  }, [code, name]);
  useEffect(() => {
    function close(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (popup) show("");
        else expand(false);
      }
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [popup]);
  const fail = useCallback((e: unknown) => {
    setError(e instanceof Error ? e.message : String(e));
    setTab("Console");
    expand(false);
  }, []);
  const run = useCallback(
    async (source: string, append = false) => {
      setError("");
      setNotice("");
      last.current = source;
      setEvaluated(source);
      try {
        const res = await client.eval({
          code: source,
          strict,
          reset: !append,
          scene,
          analyze: true,
        });
        setResult(res);
        if (!res.observation.ok || res.exportError)
          throw Error(res.exportError ?? res.observation.text);
        return res.observation;
      } catch (e) {
        if (!append) setResult(undefined);
        fail(e);
        throw e;
      }
    },
    [strict, scene, fail],
  );
  const execute = (text = code, append = false) => {
    show("");
    void run(text, append).catch(() => {});
  };
  const boot = useRef({ code, run });
  useEffect(() => {
    let live = true;
    const off = client.onBusyChange(setBusy);
    client.ready
      .then(() => {
        if (!live) return;
        setReady(true);
        return boot.current.run(boot.current.code);
      })
      .catch(fail);
    return () => {
      live = false;
      off();
    };
  }, [fail]);
  useEffect(() => {
    if (!auto || busy || !ready || code === last.current) return;
    const timer = setTimeout(() => void run(code).catch(() => {}), 550);
    return () => clearTimeout(timer);
  }, [code, auto, busy, ready, run]);

  function loadExample(id: string) {
    const ex = EXAMPLES.find((e) => e.id === id);
    if (!ex) throw Error("Unknown example");
    setName(ex.title);
    setCode(ex.code);
    show("");
    search("");
    setParameters(false);
    view("Isometric");
    change(
      id === "box"
        ? { motion: "Explode", time: 1 }
        : { motion: "Turntable", time: 0 },
    );
    play(false);
    return run(ex.code);
  }
  const tx = async (action: TxAction, label = tag) => {
    show("");
    try {
      const r = await client.tx(action, label);
      setNotice(r.message);
      setError("");
      setTab("Console");
      if (action !== "checkpoint") {
        last.current = sourceRef.current;
        setEvaluated(sourceRef.current);
        setResult({
          observation: r.observation,
          bytes: r.glb,
          analyze: r.analyze,
        });
      }
      return r.observation;
    } catch (e) {
      fail(e);
      throw e;
    }
  };
  async function exportFile(format: ScultaExportFormat, download = true) {
    const meta = EXPORT_FORMATS.find((f) => f.format === format);
    if (!meta) throw Error("Unsupported format");
    if (sourceRef.current !== last.current) await run(sourceRef.current);
    const { bytes } = await client.exportBytes(format, {
      scene,
      size: 1024,
      view: "iso",
    });
    if (download) downloadBytes(bytes, `${filename}.${meta.ext}`, meta.mime);
    return bytes;
  }
  async function importFile(f: File) {
    try {
      let text: string;
      if (f.name.endsWith(".sculta")) text = await f.text();
      else {
        const key = f.name.replace(/[^\w.-]/g, "_");
        await client.insertAsset(key, await f.arrayBuffer());
        text = `model = load("${key}")`;
      }
      setName(f.name.replace(/\.[^.]+$/, ""));
      setCode(text);
      setParameters(false);
      execute(text);
    } catch (e) {
      fail(e);
    }
  }
  function clipboard(text: string) {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        copy(true);
        setTimeout(() => copy(false), 1300);
      })
      .catch(fail);
  }
  useEffect(() => {
    const api = {
      ready: client.ready,
      examples: () => EXAMPLES.map((e) => ({ ...e })),
      loadExample,
      run: (text: string, append = false) => {
        if (typeof text !== "string") throw Error("Expected Sculta-Pipe text");
        setCode(text);
        setParameters(false);
        show("");
        return run(text, append);
      },
      getCode: () => sourceRef.current,
      inspect: () => client.inspect(),
      features: (part?: string) => client.features(part),
      lint: () => client.lint(),
      spec: () => client.spec(),
      tx,
      view,
      animate,
      seek: (time: number) => {
        if (!Number.isFinite(time) || time < 0 || time > 1)
          throw Error("Expected progress from 0 to 1");
        play(false);
        change({ time });
      },
      exportBytes: (format: ScultaExportFormat) => exportFile(format, false),
      download: exportFile,
    };
    Object.assign(agent, api);
  });
  useEffect(() => {
    Object.assign(window, { sculta: agent });
    return () => {
      Reflect.deleteProperty(window, "sculta");
    };
  }, []);

  const tools = (
    <>
      <div className="project-actions grid grid-cols-2 gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setName("Untitled");
            setCode("");
            show("");
            setParameters(false);
            void tx("reset").catch(() => {});
          }}
        >
          <FileCode2 /> New script
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            show("");
            file.current?.click();
          }}
        >
          <Upload />
          Import mesh or script
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            saveText(code, filename + ".sculta");
            show("");
          }}
        >
          <Download />
          Save script
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => execute(code, true)}
          disabled={busy}
        >
          <Play />
          Eval in session
        </Button>
      </div>
      <Separator />
      <Label className="justify-between">
        Strict mode
        <Switch checked={strict} onCheckedChange={setStrict} />
      </Label>
      <Label className="justify-between">
        Export entire scene
        <Switch checked={scene} onCheckedChange={setScene} />
      </Label>
      <Separator />
      <Label htmlFor="checkpoint">Session checkpoint</Label>
      <Input
        id="checkpoint"
        aria-label="Checkpoint name"
        value={tag}
        onChange={(e) => setTag(e.target.value)}
      />
      <div className="grid grid-cols-2 gap-2 capitalize">
        {(["checkpoint", "rollback", "undo", "reset"] as const).map((a) => (
          <Button
            variant={a === "reset" ? "secondary" : "outline"}
            className="capitalize"
            key={a}
            disabled={busy}
            onClick={() => void tx(a).catch(() => {})}
          >
            {a}
          </Button>
        ))}
      </div>
    </>
  );
  const values = Array.from(code.matchAll(params));
  const modal = ["Examples", "Agent", "Project"].includes(popup);
  return (
    <main className={full ? "full" : ""}>
      <header className="row">
        <strong className="row">
          <img src="/favicon.svg" alt="" />
          Hibuno 3D
        </strong>
        <span className="slash">/</span>
        <Button
          variant="ghost"
          size="sm"
          className="project"
          onClick={() => show("Project")}
        >
          {name}
          <ChevronDown />
        </Button>
        {saved && <CloudCheck className="cloud" aria-label="Saved locally" />}
        <nav className="row push">
          <Button
            variant="ghost"
            size="sm"
            title="Examples"
            onClick={() => {
              search("");
              show("Examples");
            }}
          >
            <LayoutGrid />
            <span>Examples</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="Docs"
            onClick={() => show("Docs")}
          >
            <BookOpen />
            <span>Docs</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            title="AI Agent"
            onClick={() => show("Agent")}
          >
            <Bot />
            <span>AI Agent</span>
          </Button>
          <i />
          <Button
            variant="ghost"
            size="sm"
            title="Toggle theme"
            onClick={() => change({ dark: !display.dark })}
          >
            {display.dark ? <Sun /> : <Moon />}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="export">
                <Download />
                Export
                <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>
                Export {scene ? "scene" : "last part"}
              </DropdownMenuLabel>
              {EXPORT_FORMATS.map((f) => (
                <DropdownMenuItem
                  key={f.format}
                  disabled={busy || (!dirty && !parts.length)}
                  onSelect={() => void exportFile(f.format).catch(fail)}
                >
                  {f.label}
                  <Download className="push" />
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => saveText(code, filename + ".sculta")}
              >
                Sculta script
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>
      </header>
      <div className="workspace">
        <aside className="side">
          <div className="row tabs">
            <Button
              variant="ghost"
              size="sm"
              className={!parameters ? "selected" : ""}
              onClick={() => setParameters(false)}
            >
              <CodeXml />
              Code
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className={parameters ? "selected" : ""}
              onClick={() => setParameters(true)}
            >
              <SlidersHorizontal />
              Parameters
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="push"
              title="Undo edit"
              onClick={() => undo(editor.current!)}
            >
              <Undo2 />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              title="Redo edit"
              onClick={() => redo(editor.current!)}
            >
              <Redo2 />
            </Button>
            <div className="anchor">
              <Button
                variant="ghost"
                size="sm"
                title="Session and file options"
                onClick={() => show("Project")}
              >
                <Ellipsis />
              </Button>
            </div>
          </div>
          <Input
            className="hidden"
            ref={file}
            hidden
            type="file"
            accept=".sculta,.glb,.obj,.stl"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importFile(f);
              e.target.value = "";
            }}
          />
          <div className={"coding " + (parameters ? "hide" : "")}>
            <CodeEditor
              value={code}
              onChange={setCode}
              onRun={() => execute()}
              editor={editor}
            />
          </div>
          {parameters && (
            <div className="params">
              <h3>Model parameters</h3>
              {!values.length && (
                <p>
                  Define numbers on their own lines, e.g.{" "}
                  <code>width = 40</code>, to edit them here.
                </p>
              )}
              {values.map((m) => (
                <Label key={m.index} className="row">
                  {m[1]}
                  <Input
                    className="push"
                    type="number"
                    step="any"
                    value={blank === m.index ? "" : m[2]}
                    onBlur={() => setBlank(null)}
                    onChange={(e) => {
                      setBlank(e.target.value === "" ? m.index : null);
                      if (e.target.value !== "")
                        setCode(
                          code.slice(0, m.index) +
                            m[1] +
                            " = " +
                            Number(e.target.value) +
                            code.slice(m.index + m[0].length),
                        );
                    }}
                  />
                </Label>
              ))}
              {example && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCode(example.code)}
                >
                  <RotateCcw />
                  Reset example
                </Button>
              )}
            </div>
          )}
          <div className="row runbar">
            <Button
              variant="ghost"
              size="sm"
              className="run"
              disabled={!ready || busy}
              onClick={() => execute()}
            >
              <Play fill="currentColor" />
              Run script <kbd>⌘ ↵</kbd>
              {dirty && <span aria-label="Unbuilt changes">•</span>}
            </Button>
            <Label className="gap-2 text-muted-foreground">
              <Switch checked={auto} onCheckedChange={setAuto} />
              Auto-run
            </Label>
            <Button
              variant="ghost"
              size="sm"
              className="push"
              title="Copy script"
              onClick={() => clipboard(code)}
            >
              {copied ? <Check /> : <Copy />}
            </Button>
          </div>
          <Inspector
            result={result}
            error={error}
            notice={notice}
            tab={tab}
            setTab={setTab}
          />
        </aside>
        <section className="viewport">
          <Viewer bytes={result?.bytes} display={display} onError={fail} />
          <div className="top row">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="floating">
                  <Box />
                  {display.view}
                  <ChevronDown />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {(Object.keys(angles) as View[]).map((v) => (
                  <DropdownMenuItem key={v} onSelect={() => view(v)}>
                    {v}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <div className="floating row push">
              <Button
                variant="ghost"
                size="sm"
                className={!display.wire ? "active" : ""}
                title="Solid"
                onClick={() => change({ wire: false })}
              >
                <Box />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className={display.wire ? "active" : ""}
                title="Wireframe"
                onClick={() => change({ wire: true })}
              >
                <Boxes />
              </Button>
              <i />
              <Button
                variant="ghost"
                size="sm"
                title="Toggle grid"
                aria-pressed={display.grid}
                onClick={() => change({ grid: !display.grid })}
              >
                <Grid3X3 />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                title="Fit view"
                onClick={() => view(display.view)}
              >
                <Focus />
              </Button>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="floating"
              title="Fullscreen viewport"
              onClick={() => expand(!full)}
            >
              {full ? <Minimize /> : <Expand />}
            </Button>
          </div>
          {!result?.bytes && (
            <div className="empty">
              {busy ? "Building model…" : "Run a script to preview your model"}
            </div>
          )}
          <Timeline
            {...{
              display,
              change,
              playing,
              play,
              loop,
              repeat,
              duration,
              setDuration,
              speed,
              setSpeed,
              animate,
            }}
          />
        </section>
      </div>
      <footer className="row">
        <span className="row">
          <em />
          {busy ? "Working…" : ready ? "Engine ready" : "Offline"}
        </span>
        <i />
        <span>Sculta 3D Engine v0.4.7 by Wrong Nebula</span>
        <span className="push row">
          {parts.length > 0 && (
            <>
              <ShieldCheck />
              {parts.every((p) => p.watertight) ? "Watertight" : "Open mesh"}
              <i />
              <Box />
              {total("verts")} vertices <Triangle />
              {total("faces")} faces
            </>
          )}
        </span>
      </footer>
      {modal && (
        <Dialog
          open={modal}
          onOpenChange={(open) => {
            if (!open) show("");
          }}
        >
          <DialogContent
            className={
              "studio-dialog max-h-[90dvh] overflow-auto rounded-2xl p-7 " +
              (popup === "Examples" ? "sm:max-w-[720px]" : "sm:max-w-[460px]")
            }
          >
            <DialogHeader>
              <DialogTitle>
                {popup === "Agent" ? "AI Agent" : popup}
              </DialogTitle>
              <DialogDescription>
                {popup === "Project"
                  ? "Scripts save locally. Imported meshes last until reload."
                  : popup === "Examples"
                    ? "Choose a model to open in the editor."
                    : "Control this workspace from a browser agent."}
              </DialogDescription>
            </DialogHeader>
            {popup === "Examples" ? (
              <>
                <Input
                  placeholder="Search examples…"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <div className="library">
                  {EXAMPLES.filter((e) =>
                    (e.title + e.blurb)
                      .toLowerCase()
                      .includes(query.toLowerCase()),
                  ).map((e) => (
                    <Button
                      variant="ghost"
                      size="sm"
                      key={e.id}
                      onClick={() => void loadExample(e.id).catch(() => {})}
                    >
                      <img src={`/examples/${e.id}.png`} alt="" />
                      <div>
                        {e.title}
                        <small>{e.blurb}</small>
                      </div>
                    </Button>
                  ))}
                </div>
              </>
            ) : popup === "Project" ? (
              <>
                <Label htmlFor="projectName">Project name</Label>
                <Input
                  id="projectName"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />

                {tools}
              </>
            ) : (
              <>
                <p>
                  A browser agent with JavaScript access can control this
                  workspace through <code>window.sculta</code>. Give it the{" "}
                  <a href="/llms.txt" target="_blank">
                    llms.txt guide
                  </a>{" "}
                  and access to this tab.
                </p>
                <pre>{apiExample}</pre>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => clipboard(apiExample)}
                >
                  <Copy />
                  {copied ? "Copied" : "Copy example"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => clipboard(location.origin + "/llms.txt")}
                >
                  <Bot />
                  Copy guide URL
                </Button>
              </>
            )}
          </DialogContent>
        </Dialog>
      )}
      <SpecPanel
        open={popup === "Docs"}
        onClose={() => show("")}
        load={useCallback(
          async (t) => (await client.spec(t || undefined)).text,
          [],
        )}
      />
    </main>
  );
}
