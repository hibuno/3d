import {
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Layers,
} from "lucide-react";
import { Button } from "./ui/button";
import { Slider } from "./ui/slider";
import { Label } from "./ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "./ui/select";
import { motions, easing, type Easing, type Motion } from "./motion";
import type { Display } from "./Viewer";
import { useState } from "react";

interface Props {
  display: Display;
  change: (patch: Partial<Display>) => void;
  playing: boolean;
  play: (value: boolean) => void;
  loop: boolean;
  repeat: (value: boolean) => void;
  duration: number;
  setDuration: (seconds: number) => void;
  speed: number;
  setSpeed: (speed: number) => void;
  animate: (motion: Motion, running: boolean) => void;
}
function Choice({
  name,
  value,
  items,
  onChange,
}: {
  name: string;
  value: string;
  items: readonly string[];
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger size="sm" aria-label={name}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" side="top">
        {items.map((item) => (
          <SelectItem key={item} value={item}>
            {name === "Easing" && (
              <svg width="22" height="16" viewBox="0 0 22 16">
                <polyline
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="1.7"
                  points={Array.from(
                    { length: 21 },
                    (_, i) =>
                      `${i + 1},${15 - 14 * easing[item as Easing](i / 20)}`,
                  ).join(" ")}
                />
              </svg>
            )}
            {item}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
export default function Timeline({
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
}: Props) {
  const [settings, setSettings] = useState(false);
  const seek = (time: number) => {
    play(false);
    change({ time });
  };
  const explode = display.motion === "Explode";
  return (
    <section className="timeline floating" aria-label="Animation timeline">
      {settings && (
        <div className="motion-settings">
          <Label>
            Duration
            <Choice
              name="Duration"
              value={duration + "s"}
              items={["2s", "4s", "6s", "10s", "15s", "30s"]}
              onChange={(v) => setDuration(parseFloat(v))}
            />
          </Label>
          <Label>
            Speed
            <Choice
              name="Speed"
              value={speed + "×"}
              items={["0.25×", "0.5×", "1×", "1.5×", "2×"]}
              onChange={(v) => setSpeed(parseFloat(v))}
            />
          </Label>
          {explode && (
            <div className="row flex-1">
              <Label>Spread</Label>
              <Slider
                aria-label="Explosion distance"
                value={[display.spread]}
                min={0.1}
                max={1}
                step={0.01}
                onValueChange={([spread]) => change({ spread })}
              />
              {Math.round(display.spread * 100)}%
            </div>
          )}
        </div>
      )}
      <div className="row transport">
        <Button
          size="icon-sm"
          className="play"
          title={playing ? "Pause" : "Play animation"}
          onClick={() => {
            if (display.time === 1) change({ time: 0 });
            play(!playing);
          }}
        >
          {playing ? (
            <Pause fill="currentColor" />
          ) : (
            <Play fill="currentColor" />
          )}
        </Button>
        <Choice
          name="Animation"
          items={motions}
          value={display.motion}
          onChange={(v) => {
            animate(v as Motion, true);
            if (v === "Explode") setSettings(true);
          }}
        />
        <Choice
          name="Easing"
          items={Object.keys(easing)}
          value={display.easing}
          onChange={(v) => change({ easing: v as Easing })}
        />
        <Button
          size="icon-sm"
          variant="ghost"
          title="Exploded view"
          aria-pressed={explode}
          onClick={() => {
            if (explode) {
              animate("Turntable", false);
              setSettings(false);
            } else {
              play(false);
              change({ motion: "Explode", time: 1 });
              setSettings(true);
            }
          }}
        >
          <Layers />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="Loop"
          aria-pressed={loop}
          onClick={() => repeat(!loop)}
        >
          <Repeat />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          title="Animation settings"
          aria-expanded={settings}
          onClick={() => setSettings(!settings)}
        >
          <SlidersHorizontal />
        </Button>
      </div>
      <div className="row scrub">
        <Button
          variant="ghost"
          size="icon-xs"
          title="Go to start"
          onClick={() => seek(0)}
        >
          <SkipBack />
        </Button>
        <div className="relative grow">
          <Slider
            aria-label="Timeline position"
            value={[display.time * duration]}
            min={0}
            max={duration}
            step={0.001}
            onValueChange={([t]) => seek(t / duration)}
          />
          <div className="ruler">
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i}>{+((duration * i) / 5).toFixed(1)}s</span>
            ))}
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon-xs"
          title="Go to end"
          onClick={() => seek(1)}
        >
          <SkipForward />
        </Button>
        <output>{(display.time * duration).toFixed(2)}s</output>
      </div>
    </section>
  );
}
