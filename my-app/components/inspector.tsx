import { useState } from "react";
import { Cpu, MemoryStick, Layers, ArrowRight } from "lucide-react";
import { Config, hex, machine, Op } from "../lib/engine";
import { size } from "./settings";
export type Run = ReturnType<typeof machine> & {
  history: ReturnType<ReturnType<typeof machine>["access"]>[];
};
export function Inspector({
  run,
  c,
  next,
  jump,
}: {
  run: Run;
  c: Config;
  next?: Op;
  jump: (n: number) => void;
}) {
  const [level, setLevel] = useState<number | null>(null),
    [selection, pick] = useState<number | null>(null),
    [way, inspect] = useState<number | null>(null);
  const last = run.history.at(-1),
    address = last?.address ?? next?.address ?? 0;
  const i = Math.min(level ?? Math.max(0,last?.hit ?? 0), run.levels.length - 1),
    l = run.levels[i],
    id = Math.floor(address / c.block),
    index = id % l.count;
  const focus = Math.min(selection ?? index, l.count - 1),
    start = Math.max(0, Math.min(focus - 3, l.count - 8));
  const line = way === null ? undefined : l.rows.get(focus)?.[way];
  const offset = Math.log2(c.block),
    bits = Math.log2(l.count),
    total = Math.log2(c.memory);
  const values = [Math.floor(id / l.count), index, address % c.block];
  const end = last ? (last.hit < 0 ? run.levels.length : last.hit) : -1;
  return (
    <>
      <section>
        <header>
          <h3>Memory hierarchy</h3>
          <code>
            {last
              ? "#" + last.n + " · " + (last.write ? "WRITE" : "READ")
              : next
                ? "NEXT"
                : "IDLE"}{" "}
            {hex(address)}
          </code>
        </header>
        <div className="flow" key={last?.n}>
          {["CPU", ...run.levels.map((_, j) => "L" + (j + 1)), "RAM"].map(
            (title, j) => {
              const k = j - 1,
                active = !!last && k <= end,
                cache = run.levels[k];
              const Icon = j === 0 ? Cpu : cache ? Layers : MemoryStick;
              return (
                <div
                  className={
                    "stage " +
                    (active ? "active " : "") +
                    (active && j ? (k === end ? "hit" : "miss") : "")
                  }
                  style={{ animationDelay: j * 100 + "ms" }}
                  key={title}
                >
                  <Icon />
                  <strong>{title}</strong>
                  <small>
                    {cache
                      ? size(cache.size) + " · " + cache.policy
                      : j
                        ? size(c.memory)
                        : "Request"}
                  </small>
                  <b>
                    {!active
                      ? "—"
                      : !j
                        ? "Sent"
                        : k < end
                          ? "Miss"
                          : cache
                            ? "Hit"
                            : last?.write && !c.allocate
                              ? "Write"
                              : "Fetch"}
                  </b>
                  {j < run.levels.length + 1 && (
                    <>
                      <ArrowRight className="arrow" />
                      {active && k < end && (
                        <>
                          <span
                            aria-hidden
                            className="packet"
                            style={{ animationDelay: j * 90 + "ms" }}
                          />
                          <span
                            aria-hidden
                            className="packet returning"
                            style={{
                              animationDelay: (2 * end + 1 - j) * 90 + "ms",
                            }}
                          />
                        </>
                      )}
                    </>
                  )}
                </div>
              );
            },
          )}
        </div>
        <div className="row" style={{marginTop:12}}>
          {run.levels.map((cache,j)=>{
            const step=run.history.find(x=>x.hit===j)?.n
            return <button key={j} disabled={!step} title="Replay first hit at this level" onClick={()=>{
              if(step){setLevel(null);pick(null);inspect(null);jump(step)}
            }}>L{j+1} · {cache.hits} hits / {cache.checks} checks</button>
          })}
          <small>Select a level to revisit its first hit.</small>
        </div>
      </section>
      <div className="split">
        <section>
          <header>
            <h3>Cache explorer</h3>
            <div className="row">
              <button aria-pressed={level===null} onClick={()=>{setLevel(null);pick(null);inspect(null)}}>Auto</button>
              {run.levels.map((_, j) => (
                <button
                  key={j}
                  aria-pressed={i === j}
                  onClick={() => {
                    setLevel(j);
                    pick(null);
                    inspect(null);
                  }}
                >
                  L{j + 1}
                </button>
              ))}
            </div>
          </header>
          <div className="row">
            <small>
              {l.count} sets · {l.ways} ways · {l.used} valid
            </small>
            <label className="push">
              Set{" "}
              <input
                type="number"
                min={0}
                max={l.count - 1}
                value={focus}
                onChange={(e) => pick(Math.max(0, Math.floor(+e.target.value)))}
              />
            </label>
            <button
              onClick={() => {
                pick(null);
                inspect(null);
              }}
            >
              Follow
            </button>
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Set</th>
                  {Array.from({ length: l.ways }, (_, w) => (
                    <th key={w}>Way {w}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from(
                  { length: Math.min(l.count, 8) },
                  (_, j) => start + j,
                ).map((s) => (
                  <tr key={s}>
                    <th className={focus === s ? "accent" : ""}>{s}</th>
                    {Array.from({ length: l.ways }, (_, w) => {
                      const x = l.rows.get(s)?.[w];
                      return (
                        <td key={w}>
                          <button
                            aria-label={"Set " + s + " way " + w}
                            className={
                              "cell " +
                              (x ? "valid " : "") +
                              (x && x.id === last?.id ? "current" : "")
                            }
                            aria-pressed={way === w && s === focus}
                            onClick={() => {
                              pick(s);
                              inspect(w);
                            }}
                          >
                            {x
                              ? hex(x.id * c.block) + (x.dirty ? " *" : "")
                              : "—"}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small>
            {line
              ? "Tag " +
                Math.floor(line.id / l.count) +
                " · " +
                hex(line.id * c.block) +
                "–" +
                hex((line.id + 1) * c.block - 1) +
                " · Used " +
                line.uses +
                " times · Last #" +
                line.last +
                (line.dirty ? " · Dirty" : " · Clean")
              : way !== null
                ? "Empty way"
                : "Select a block to inspect it · * Dirty block"}
          </small>
        </section>
        <div>
          <section>
            <header>
              <h3>Address decoder</h3>
              <code>L{i + 1}</code>
            </header>
            {["Tag", "Set index", "Offset"].map((key, j) => {
              const width = [total - bits - offset, bits, offset][j];
              return (
                <div className="decode" key={key}>
                  <small>
                    {key} · {width} bits
                  </small>
                  <strong>{values[j]}</strong>
                  <code>
                    {width ? values[j].toString(2).padStart(width, "0") : "—"}
                  </code>
                </div>
              );
            })}
          </section>
          <section>
            <header>
              <h3>Execution log</h3>
              <code>{last ? last.cost + " cycles" : "Ready"}</code>
            </header>
            {last ? (
              last.log.map((entry, j) => <p key={j}>{entry}</p>)
            ) : (
              <p>
                Press Step to follow one address through the hierarchy, or Run
                to play the workload.
              </p>
            )}
          </section>
        </div>
      </div>
      <section>
        <header>
          <h3>Recent accesses</h3>
          <small>Choose a step to rewind</small>
        </header>
        <div className="row">
          {run.history.slice(-12).map((x) => (
            <button key={x.n} onClick={() => jump(x.n)}>
              #{x.n} · {x.hit < 0 ? "RAM" : "L" + (x.hit + 1)}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
