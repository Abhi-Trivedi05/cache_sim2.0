import { Config, demo, standard, sets, policies, Policy } from "../lib/engine";
import { useState } from "react";
import { X } from "lucide-react";
export const size = (x: number) =>
  x >= 2 ** 30
    ? x / 2 ** 30 + " GB"
    : x >= 2 ** 20
      ? x / 2 ** 20 + " MB"
      : x >= 1024
        ? x / 1024 + " KB"
        : x + " B";
export function Settings({
  config,
  apply,
  close,
}: {
  config: Config;
  apply: (c: Config) => void;
  close: () => void;
}) {
  const [c, set] = useState(config);
  const update = (patch: Partial<Config>) => set({ ...c, ...patch });
  const valid =
    c.levels.every(
      (l, i) =>
        sets(c, i) >= 1 &&
        l.size <= c.memory &&
        l.cycles > 0 &&
        Number.isInteger(l.cycles) &&
        (!c.inclusive || !i || l.size >= c.levels[i - 1].size),
    ) &&
    c.ram > 0 &&
    Number.isInteger(c.ram);
  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={close}
      aria-label="Cache configuration"
    >
      <header>
        <h2>Cache configuration</h2>
        <button onClick={close} aria-label="Close">
          <X />
        </button>
      </header>
      <div className="row">
        <button onClick={() => set(demo)}>Teaching preset</button>
        <button onClick={() => set(standard)}>Processor preset</button>
      </div>
      <div className="fields">
        <label>
          Levels
          <select
            value={c.levels.length}
            onChange={(e) =>
              update({
                levels: Array.from(
                  { length: +e.target.value },
                  (_, i) => c.levels[i] || standard.levels[i],
                ),
              })
            }
          >
            {[1, 2, 3].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Block
          <select
            value={c.block}
            onChange={(e) => update({ block: +e.target.value })}
          >
            {[4, 8, 16, 32, 64, 128, 256].map((n) => (
              <option value={n} key={n}>
                {size(n)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Memory
          <select
            value={c.memory}
            onChange={(e) => update({ memory: +e.target.value })}
          >
            {[16, 20, 24, 28, 30, 32].map((n) => (
              <option value={2 ** n} key={n}>
                {size(2 ** n)}
              </option>
            ))}
          </select>
        </label>
        <label>
          RAM cycles
          <input
            type="number"
            value={c.ram}
            onChange={(e) => update({ ram: +e.target.value })}
          />
        </label>
      </div>
      {c.levels.map((l, i) => {
        const change = (patch: Partial<typeof l>) =>
          update({
            levels: c.levels.map((v, j) => (i === j ? { ...v, ...patch } : v)),
          });
        return (
          <section key={i}>
            <strong>L{i + 1}</strong> · {sets(c, i)} sets ·{" "}
            {l.ways === 1
              ? "Direct mapped"
              : sets(c, i) === 1
                ? "Fully associative"
                : l.ways + "-way associative"}
            <div className="fields">
              <label>
                Capacity
                <select
                  value={l.size}
                  onChange={(e) => change({ size: +e.target.value })}
                >
                  {Array.from({ length: 21 }, (_, k) => 2 ** (k + 6)).map(
                    (n) => (
                      <option key={n} value={n}>
                        {size(n)}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label>
                Ways
                <select
                  value={l.ways}
                  onChange={(e) => change({ ways: +e.target.value })}
                >
                  {[1, 2, 4, 8, 16, 32, 64, 128, 256].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label>
                Policy
                <select
                  value={l.policy}
                  onChange={(e) => change({ policy: e.target.value as Policy })}
                >
                  {policies.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              <label>
                Cycles
                <input
                  type="number"
                  value={l.cycles}
                  onChange={(e) => change({ cycles: +e.target.value })}
                />
              </label>
            </div>
          </section>
        );
      })}
      {(["inclusive", "back", "allocate"] as const).map((key, i) => (
        <label key={key}>
          <input
            type="checkbox"
            checked={c[key]}
            onChange={() => update({ [key]: !c[key] })}
          />
          {
            [
              "Inclusive hierarchy (off = exclusive)",
              "Write-back (off = write-through)",
              "Allocate on write miss",
            ][i]
          }
        </label>
      ))}
      <p>
        {valid
          ? "Applying clears the current run."
          : "Use positive whole cycles, at least one set per level and capacities within memory. Inclusive capacities must increase or stay equal."}
      </p>
      <button className="primary" disabled={!valid} onClick={() => apply(c)}>
        Apply configuration
      </button>
    </dialog>
  );
}
