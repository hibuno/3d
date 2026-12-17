import { Button } from "./ui/button";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "./ui/sheet";
import { useCallback, useEffect, useState } from "react";
import type { SpecTopic } from "../sculta/protocol";

type SpecTab = SpecTopic | "gbnf" | "";

const TABS: { id: SpecTab; label: string }[] = [
  { id: "", label: "Pipe spec" },
  { id: "deform", label: "deform" },
  { id: "curves", label: "curves" },
  { id: "uv", label: "uv / normals" },
  { id: "remesh", label: "remesh" },
  { id: "scene", label: "scene" },
  { id: "gbnf", label: "GBNF" },
];

interface SpecPanelProps {
  open: boolean;
  onClose: () => void;
  load: (topic: SpecTopic | "gbnf" | "") => Promise<string>;
}

export default function SpecPanel({ open, onClose, load }: SpecPanelProps) {
  const [tab, setTab] = useState<SpecTab>("");
  const [cache, setCache] = useState<Partial<Record<SpecTab, string>>>({});
  const [errors, setErrors] = useState<Partial<Record<SpecTab, string>>>({});
  const [copied, setCopied] = useState(false);

  const fetchTab = useCallback(
    (t: SpecTab) => {
      load(t)
        .then((text) => setCache((c) => ({ ...c, [t]: text })))
        .catch((e: unknown) =>
          setErrors((prev) => ({
            ...prev,
            [t]: e instanceof Error ? e.message : String(e),
          })),
        );
    },
    [load],
  );

  useEffect(() => {
    if (open && cache[tab] == null) fetchTab(tab);
  }, [open, tab, cache, fetchTab]);

  const error = errors[tab] ?? null;
  const loading = !error && cache[tab] == null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  const text = cache[tab] ?? "";

  return (
    <Sheet
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <SheetContent className="overflow-auto p-6 sm:max-w-[570px]">
        <SheetTitle>Sculta-Pipe reference</SheetTitle>
        <SheetDescription>
          Live language specification from the WASM engine
        </SheetDescription>
        <nav className="spec-tabs">
          {TABS.map((t) => (
            <Button
              variant="ghost"
              size="sm"
              key={t.label}
              className={tab === t.id ? "spec-tab active" : "spec-tab"}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </Button>
          ))}
        </nav>
        <div className="spec-actions">
          <Button
            variant="ghost"
            size="sm"
            className="btn btn-small"
            disabled={!text}
            onClick={() => {
              void navigator.clipboard.writeText(text).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1200);
              });
            }}
          >
            {copied ? "Copied ✓" : "Copy"}
          </Button>
          <span className="muted">
            {text ? `${text.length.toLocaleString()} chars` : ""}
          </span>
        </div>
        {loading ? (
          <p className="spec-status">Loading spec from worker…</p>
        ) : error ? (
          <p className="spec-status error-text">
            {error}{" "}
            <Button
              variant="ghost"
              size="sm"
              className="btn btn-small"
              onClick={() =>
                setErrors((prev) => {
                  const next = { ...prev };
                  delete next[tab];
                  fetchTab(tab);
                  return next;
                })
              }
            >
              Retry
            </Button>
          </p>
        ) : (
          <pre className="spec-body">{text}</pre>
        )}
      </SheetContent>
    </Sheet>
  );
}
