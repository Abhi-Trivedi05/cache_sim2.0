import { Config, machine, Op, policies } from "../lib/engine";
import { size } from "./settings";
import type { Run } from "./inspector";
import { useState } from "react";
const pct = (x: number, n: number) =>
  n ? ((100 * x) / n).toFixed(1) + "%" : "—";
export function Reports({
  tab,
  c,
  run,
  ops,
  start,
}: {
  tab: string;
  c: Config;
  run: Run;
  ops: Op[];
  start: (p: string) => void;
}) {
  const [level, select] = useState(0);
  const [axis, choose] = useState("Policy");
  const t = run.totals;
  if (tab === "Learn")
    return (
      <div className="lessons">
        {[
          [
            "Spatial locality",
            "Read adjacent words",
            "Step twice. Addresses 0 and 4 share a 64-byte block. The second read hits L1 without visiting RAM.",
          ],
          [
            "Loop",
            "Reuse a working set",
            "Run four steps to load four blocks. Predict what will happen on step five, then check the tag.",
          ],
          [
            "Conflict",
            "Force an eviction",
            "Three blocks compete for two ways in set 0. Step four retrieves the first block from L2. Watch which L1 block leaves.",
          ],
          [
            "Stride",
            "Skip cache lines",
            "Compare the set indices with Sequential. A four-block stride visits only two of the eight L1 sets.",
          ],
          [
            "Matrix rows",
            "Visit adjacent elements",
            "Each element occupies four bytes. Count how many consecutive reads fit in one block.",
          ],
          [
            "Matrix columns",
            "Change traversal order",
            "Run both matrix workloads for 1,024 reads. Compare the L1 hit counts in Analytics.",
          ],
        ].map(([pattern, title, text]) => (
          <section key={pattern}>
            <code>{pattern}</code>
            <h3>{title}</h3>
            <p>{text}</p>
            <button onClick={() => start(pattern)}>Load experiment →</button>
          </section>
        ))}
      </div>
    );
  if (tab === "Compare") {
    if (!ops.length) return <p>Enter a valid workload in Simulator first.</p>;
    const trials: { policy: string; config: Config }[] = [];
    const add = (policy: string, config: Config) =>
      trials.push({ policy, config });
    const first = c.levels[0];
    const vary = (patch: Partial<typeof first>) => ({
      ...c,
      levels: [{ ...first, ...patch }, ...c.levels.slice(1)],
    });
    if (axis === "Policy")
      for (const policy of policies)
        add(policy, { ...c, levels: c.levels.map((l) => ({ ...l, policy })) });
    if (axis === "Hierarchy")
      for (const inclusive of [true, false])
        add(inclusive ? "Inclusive" : "Exclusive", { ...c, inclusive });
    if (axis === "Levels")
      for (let i = 1; i <= c.levels.length; i++)
        add("L1" + (i > 1 ? "–L" + i : ""), {
          ...c,
          levels: c.levels.slice(0, i),
        });
    if (axis === "L1 size")
      for (const factor of [0.25, 0.5, 1, 2, 4]) {
        const bytes = first.size * factor;
        if (
          bytes >= first.ways * c.block &&
          bytes <= c.memory &&
          (!c.inclusive || bytes <= (c.levels[1]?.size ?? c.memory))
        )
          add(size(bytes), vary({ size: bytes }));
      }
    if (axis === "L1 ways")
      for (const ways of [1, 2, 4, 8, 16, 32, 64, 128, 256])
        if (ways * c.block <= first.size) add(ways + " way", vary({ ways }));
    if (axis === "Block size")
      for (const block of [4, 8, 16, 32, 64, 128, 256])
        if (c.levels.every((l) => block * l.ways <= l.size))
          add(size(block), { ...c, block });
    const rows = trials
      .map(({ policy, config }) => {
        const m = machine(config);
        for (const op of ops) m.access(op);
        return {
          policy,
          ...m.totals,
          l1: m.levels[0].hits,
          evictions: m.levels.reduce((a, l) => a + l.evictions, 0),
        };
      })
      .sort((a, b) => a.cycles - b.cycles);
    const winners = rows.filter((r) => r.cycles === rows[0].cycles);
    return (
      <section>
        <header>
          <h3>Experiment comparison</h3>
          <select
            aria-label="Compare by"
            value={axis}
            onChange={(e) => choose(e.target.value)}
          >
            {[
              "Policy",
              "Hierarchy",
              "Levels",
              "L1 size",
              "L1 ways",
              "Block size",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </header>
        <p>
          {axis === "Policy"
            ? "The same policy is applied to every level."
            : ""}{" "}
          Each trial starts empty with the same {ops.length} addresses and a
          fixed random seed.
        </p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  axis,
                  "Global hits",
                  "L1 hits",
                  "Hit rate",
                  "Evictions",
                  "Cycles / access",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.policy}>
                  <td>{r.policy}</td>
                  <td>
                    <meter max={r.n} value={r.hits} />
                  </td>
                  <td>{pct(r.l1, r.n)}</td>
                  <td>{pct(r.hits, r.n)}</td>
                  <td>{r.evictions}</td>
                  <td>{(r.cycles / r.n).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          {rows.length === 1
            ? "Only one valid configuration. Adjust your settings to compare more variants."
            : winners.length === rows.length
              ? "All variants tie on average latency. Try a smaller cache or a longer loop."
              : "Lowest average latency on this workload: " +
                winners.map((w) => w.policy).join(", ")}
        </p>
      </section>
    );
  }
  const l = run.levels[Math.min(level, run.levels.length - 1)];
  const bins = Array(Math.min(128, l.count)).fill(0) as number[];
  l.visits.forEach(
    (n, i) => (bins[Math.floor((i * bins.length) / l.count)] += n),
  );
  const points = run.history.filter(
    (x, i) => i % Math.ceil(t.n / 400) === 0 || x.n === t.n,
  );
  return (
    <>
      <section>
        <h3>Global hit rate over time</h3>
        {t.n ? (
          <>
            <svg
              className="plot"
              role="img"
              aria-label="Cumulative hit rate from 0 to 100 percent"
              viewBox="0 0 800 106"
              preserveAspectRatio="none"
            >
              <polyline
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
                points={points
                  .map(
                    (x) =>
                      (800 * (x.n - 1)) / Math.max(1, t.n - 1) +
                      "," +
                      (103 - x.rate),
                  )
                  .join(" ")}
              />
              {points.map((x) => (
                <circle
                  key={x.n}
                  cx={(800 * (x.n - 1)) / Math.max(1, t.n - 1)}
                  cy={103 - x.rate}
                  r="2"
                  fill="currentColor"
                >
                  <title>
                    #{x.n} · {x.rate.toFixed(1)}%
                  </title>
                </circle>
              ))}
            </svg>
            <header>
              <small>Access 1</small>
              <small>
                Access {t.n} · {pct(t.hits, t.n)}
              </small>
            </header>
          </>
        ) : (
          <p>Run a workload to see its hit rate.</p>
        )}
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Level",
                  "Lookups",
                  "Hits",
                  "Local hit rate",
                  "Evictions",
                  "Utilization",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {run.levels.map((v, i) => (
                <tr key={i}>
                  <td>L{i + 1}</td>
                  <td>{v.checks}</td>
                  <td>{v.hits}</td>
                  <td>{pct(v.hits, v.checks)}</td>
                  <td>{v.evictions}</td>
                  <td>{pct(v.used, v.count * v.ways)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="split">
        <section>
          <header>
            <h3>Set activity</h3>
            <select
              aria-label="Heatmap level"
              value={level}
              onChange={(e) => select(+e.target.value)}
            >
              {run.levels.map((_, i) => (
                <option value={i} key={i}>
                  L{i + 1}
                </option>
              ))}
            </select>
          </header>
          <div className="heat">
            {bins.map((v, i) => (
              <span
                key={i}
                title={
                  "Sets " +
                  (i * l.count) / bins.length +
                  "–" +
                  (((i + 1) * l.count) / bins.length - 1) +
                  " · " +
                  v +
                  " visits"
                }
                style={{ opacity: 0.13 + (0.87 * v) / Math.max(1, ...bins) }}
              />
            ))}
          </div>
          <p>
            Brighter cells received more lookups · {l.count / bins.length}{" "}
            set(s) per cell
          </p>
          <h3>Memory traffic</h3>
          <p>
            {t.reads} reads · {t.writes} writes · {t.cycles} total cycles
          </p>
        </section>
        <section>
          <h3>L1 miss breakdown</h3>
          {(["compulsory", "capacity", "conflict"] as const).map((k) => (
            <p key={k}>
              {k} · {t[k]}
              <progress value={t[k]} max={t.n - run.levels[0].hits || 1} />
            </p>
          ))}
          <small>
            Estimated against a fully associative LRU cache of equal size.
            Policy and invalidation misses can appear as conflicts.
          </small>
        </section>
      </div>
    </>
  );
}
