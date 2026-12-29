"use client";
import { CacheLogo } from "../components/cache-logo";
import { useEffect, useMemo, useState } from "react";
import {
  Settings2,
  Sun,
  Moon,
  Play,
  Pause,
  StepForward,
  StepBack,
  RotateCcw,
  Download,
} from "lucide-react";
import { machine, demo, hex, Config, sets, random } from "../lib/engine";
import { Settings, size } from "../components/settings";
import { Inspector } from "../components/inspector";
import { Reports } from "../components/reports";
import { hierarchyTrace } from "../lib/engine";
const patterns = [
  "Spatial locality",
  "Loop",
  "Conflict",
  "Sequential",
  "Stride",
  "Random",
  "Matrix rows",
  "Matrix columns",
  "Custom",
  "Hierarchy tour",
];
function generate(
  c: Config,
  name: string,
  count: number,
  raw: string,
  base: number,
  write: boolean,
) {
  const rng = random();
  if (name === "Custom") {
    const tokens = raw.trim().split(/[\s,]+/);
    if (tokens.length > 10000) throw Error("Maximum 10,000 addresses");
    return tokens.map((token) => {
      const value = base === 16 ? token.replace(/^0x/i, "") : token;
      const address = parseInt(value, base);
      if (
        !(base === 16 ? /^[a-f\d]+$/i : base === 2 ? /^[01]+$/ : /^\d+$/).test(
          value,
        ) ||
        address >= c.memory
      )
        throw Error("Invalid address. Maximum " + hex(c.memory - 1));
      return { address, write };
    });
  }
  if (!Number.isInteger(count) || count < 1 || count > 10000)
    throw Error("Choose 1–10,000 accesses");
  if (name === "Hierarchy tour") {
    const sequence = hierarchyTrace(c);
    return Array.from({length:count}, (_,i)=>({address:sequence[i%sequence.length],write}));
  }
  return Array.from({ length: count }, (_, i) => {
    const b = c.block,
      j = i % 1024;
    const address = [
      i * 4,
      (i % 4) * b,
      (i % (c.levels[0].ways + 1)) * sets(c, 0) * b,
      i * b,
      i * b * 4,
      Math.floor(rng() * c.memory),
      j * 4,
      ((j % 32) * 32 + Math.floor(j / 32)) * 4,
    ][patterns.indexOf(name)];
    return { address: address % c.memory, write };
  });
}
export default function Page() {
  const [c, setC] = useState(demo),
    [settings, configure] = useState(false),
    [light, theme] = useState(false);
  const [tab, view] = useState("Simulator"),
    [name, pattern] = useState("Hierarchy tour"),
    [count, length] = useState(32),
    [raw, input] = useState("0x00, 0x04, 0x40, 0x00"),
    [base, format] = useState(16),
    [write, operation] = useState(false);
  const [pos, seek] = useState(0),
    [playing, play] = useState(false),
    [speed, pace] = useState(1);
  const trace = useMemo(() => {
    try {
      return generate(c, name, count, raw, base, write);
    } catch (e) {
      return String(e);
    }
  }, [c, name, count, raw, base, write]);
  const ops = typeof trace === "string" ? [] : trace;
  const run = useMemo(() => {
    const m = machine(c);
    const history = ops.slice(0, pos).map(m.access);
    return { ...m, history };
  }, [c, trace, pos]);
  const t = run.totals;
  function jump(n: number) {
    play(false);
    seek(n);
  }
  function load(p: string) {
    jump(0);
    pattern(p);
  }
  useEffect(() => {
    if (!playing) return;
    if (pos >= ops.length) {
      play(false);
      return;
    }
    const timer = setTimeout(
      () => seek(Math.min(ops.length, pos + (speed === 10000 ? 10000 : 1))),
      900 / speed,
    );
    return () => clearTimeout(timer);
  }, [playing, pos, speed, ops.length]);
  function csv() {
    const file = new Blob([
      [
        "Step,Operation,Address,Source,Cycles",
        ...run.history.map((x) =>
          [
            x.n,
            x.write ? "Write" : "Read",
            hex(x.address),
            x.hit < 0 ? "RAM" : "L" + (x.hit + 1),
            x.cost,
          ].join(","),
        ),
      ].join("\n"),
    ]);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = "cachelab.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <div className={light ? "lab light" : "lab"}>
      <nav>
        <div className="wrap row">
          <h1>
            <CacheLogo />
            Cache Lab
          </h1>
          <div className="tabs">
            {["Simulator", "Analytics", "Compare", "Learn"].map((x) => (
              <button
                key={x}
                aria-pressed={tab === x}
                onClick={() => {
                  view(x);
                  play(false);
                }}
              >
                {x}
              </button>
            ))}
          </div>
          <button
            className="push"
            aria-label="Toggle theme"
            onClick={() => theme(!light)}
          >
            {light ? <Moon /> : <Sun />}
          </button>
          <button
            onClick={() => {
              play(false);
              configure(true);
            }}
          >
            <Settings2 /> Configure
          </button>
        </div>
      </nav>
      <main className="wrap">
        <header>
          <div>
            <h2>{tab === "Simulator" ? "Memory simulator" : tab}</h2>
            <small>
              {c.levels.length} level{c.levels.length > 1 ? "s" : ""} ·{" "}
              {c.inclusive ? "Inclusive" : "Exclusive"} · {size(c.block)} blocks
              · {size(c.memory)} RAM
            </small>
          </div>
          <button disabled={!pos} onClick={csv}>
            <Download /> Export CSV
          </button>
        </header>
        <div className="metrics">
          {[
            ["Accesses", pos.toLocaleString()],
            ["Hit rate", pos ? ((100 * t.hits) / pos).toFixed(1) + "%" : "—"],
            ["RAM reads", t.reads],
            [
              "Avg. latency",
              pos ? (t.cycles / pos).toFixed(2) + " cycles" : "—",
            ],
          ].map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <b>{v}</b>
            </div>
          ))}
        </div>
        {tab === "Simulator" ? (
          <>
            <section className="toolbar">
              <div className="row" onChangeCapture={() => jump(0)}>
                <select
                  aria-label="Workload"
                  value={name}
                  onChange={(e) => pattern(e.target.value)}
                >
                  {patterns.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <select
                  aria-label="Operation"
                  value={+write}
                  onChange={(e) => operation(!!+e.target.value)}
                >
                  <option value={0}>Read</option>
                  <option value={1}>Write</option>
                </select>
                {name === "Custom" ? (
                  <>
                    <select
                      aria-label="Address format"
                      value={base}
                      onChange={(e) => format(+e.target.value)}
                    >
                      <option value={16}>Hex</option>
                      <option value={10}>Decimal</option>
                      <option value={2}>Binary</option>
                    </select>
                    <input
                      className="grow"
                      aria-label="Addresses"
                      value={raw}
                      onChange={(e) => input(e.target.value)}
                    />
                  </>
                ) : (
                  <label>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={count}
                      onChange={(e) => length(+e.target.value)}
                    />{" "}
                    accesses
                  </label>
                )}
              </div>
              {typeof trace === "string" && <p role="alert">{trace}</p>}
              <div className="row">
                <button
                  className="primary"
                  disabled={!ops.length}
                  onClick={() => {
                    if (pos === ops.length) seek(0);
                    play(!playing);
                  }}
                >
                  {playing ? <Pause /> : <Play />}
                  {playing ? "Pause" : pos === ops.length ? "Replay" : "Run"}
                </button>
                <button
                  aria-label="Previous access"
                  disabled={!pos}
                  onClick={() => jump(pos - 1)}
                >
                  <StepBack />
                </button>
                <button
                  disabled={pos >= ops.length}
                  onClick={() => jump(pos + 1)}
                >
                  <StepForward /> Step
                </button>
                <button aria-label="Reset" onClick={() => jump(0)}>
                  <RotateCcw />
                </button>
                <input
                  className="grow"
                  aria-label="Timeline"
                  type="range"
                  value={pos}
                  max={ops.length}
                  onChange={(e) => jump(+e.target.value)}
                />
                <code>
                  {pos} / {ops.length}
                </code>
                <select
                  aria-label="Speed"
                  value={speed}
                  onChange={(e) => pace(+e.target.value)}
                >
                  {[0.5, 1, 2, 4, 10000].map((x) => (
                    <option key={x} value={x}>
                      {x === 10000 ? "Instant" : x + "×"}
                    </option>
                  ))}
                </select>
              </div>
            </section>
            <Inspector run={run} c={c} next={ops[pos]} jump={jump} />
          </>
        ) : (
          <Reports
            tab={tab}
            c={c}
            run={run}
            ops={ops}
            start={(p) => {
              setC(demo);
              load(p);
              length(p.startsWith("Matrix") ? 1024 : 32);
              operation(false);
              view("Simulator");
            }}
          />
        )}
      </main>
      {settings && (
        <Settings
          config={c}
          close={() => configure(false)}
          apply={(v) => {
            setC(v);
            jump(0);
            configure(false);
          }}
        />
      )}
    </div>
  );
}
