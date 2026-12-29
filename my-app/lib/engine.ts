export const policies = ["LRU", "FIFO", "Random", "LFU", "MRU"] as const;
export type Policy = (typeof policies)[number];
export type Level = {
  size: number;
  ways: number;
  policy: Policy;
  cycles: number;
};
export type Config = {
  levels: Level[];
  block: number;
  memory: number;
  ram: number;
  inclusive: boolean;
  back: boolean;
  allocate: boolean;
};
export const standard: Config = {
  block: 64,
  memory: 2 ** 32,
  ram: 200,
  inclusive: true,
  back: true,
  allocate: true,
  levels: [
    { size: 32768, ways: 8, policy: "LRU", cycles: 1 },
    { size: 262144, ways: 8, policy: "LRU", cycles: 10 },
    { size: 8388608, ways: 16, policy: "LRU", cycles: 40 },
  ],
};
export const demo: Config = {
  ...standard,
  levels: standard.levels.map((l, i) => ({
    ...l,
    size: 1024 * 4 ** i,
    ways: 2,
  })),
};
export type Op = { address: number; write: boolean };
export type Line = {
  id: number;
  last: number;
  born: number;
  uses: number;
  dirty: boolean;
};
export const hex = (n: number) =>
  "0x" + n.toString(16).toUpperCase().padStart(8, "0");
export const sets = (c: Config, i: number) =>
  c.levels[i].size / c.block / c.levels[i].ways;
export function random() {
  let seed = 12345;
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}
export function machine(c: Config) {
  const rng = random();
  const levels = c.levels.map((l, i) => {
    const count = sets(c, i);
    if (
      !Number.isInteger(Math.log2(count)) ||
      count < 1 ||
      !Number.isInteger(l.ways) ||
      l.ways < 1 ||
      l.size > c.memory
    )
      throw Error("Invalid cache geometry");
    return {
      ...l,
      count,
      rows: new Map<number, (Line | undefined)[]>(),
      visits: new Map<number, number>(),
      hits: 0,
      checks: 0,
      evictions: 0,
      used: 0,
    };
  });
  const totals = {
    n: 0,
    hits: 0,
    cycles: 0,
    reads: 0,
    writes: 0,
    compulsory: 0,
    capacity: 0,
    conflict: 0,
  };
  const seen = new Set<number>(),
    shadow = new Set<number>();
  function access(op: Op) {
    const { address, write } = op;
    if (!Number.isSafeInteger(address) || address < 0 || address >= c.memory)
      throw Error("Address outside memory");
    const id = Math.floor(address / c.block),
      n = ++totals.n;
    const log: string[] = [];
    let hit = -1,
      cost = 0;
    function find(i: number, b: number) {
      const l = levels[i],
        index = b % l.count;
      let row = l.rows.get(index);
      if (!row) {
        row = [];
        l.rows.set(index, row);
      }
      const way = row.findIndex((x) => x?.id === b);
      return { row, way, index, line: row[way] };
    }
    for (const [i, l] of levels.entries()) {
      const { index, line, way } = find(i, id);
      l.checks++;
      cost += l.cycles;
      l.visits.set(index, (l.visits.get(index) || 0) + 1);
      log.push(
        "L" +
          (i + 1) +
          " · Set " +
          index +
          (line ? " · Hit in way " + way : " · Miss"),
      );
      if (line) {
        l.hits++;
        totals.hits++;
        hit = i;
        line.last = n;
        line.uses++;
        break;
      }
    }
    if (hit !== 0) {
      if (!seen.has(id)) totals.compulsory++;
      else if (shadow.has(id)) totals.conflict++;
      else totals.capacity++;
    }
    seen.add(id);
    shadow.delete(id);
    shadow.add(id);
    if (shadow.size > levels[0].size / c.block)
      shadow.delete(shadow.values().next().value!);
    function flush() {
      totals.writes++;
      cost += c.ram;
      log.push("Write to RAM");
    }
    function place(i: number, b: number, dirty = false) {
      if (i >= levels.length) {
        if (dirty) flush();
        return;
      }
      const l = levels[i],
        { row, index } = find(i, b);
      let w = 0;
      while (row[w]) w++;
      if (w === l.ways) {
        const score = (x: Line) =>
          l.policy === "FIFO"
            ? x.born
            : l.policy === "MRU"
              ? -x.last
              : l.policy === "LFU"
                ? x.uses
                : x.last;
        w = 0;
        if (l.policy === "Random") w = Math.floor(rng() * l.ways);
        else
          for (let j = 1; j < l.ways; j++)
            if (
              score(row[j]!) < score(row[w]!) ||
              (score(row[j]!) === score(row[w]!) && row[j]!.last < row[w]!.last)
            )
              w = j;
        const victim = row[w]!;
        l.evictions++;
        log.push(
          "L" +
            (i + 1) +
            " · Evict " +
            hex(victim.id * c.block) +
            " (" +
            l.policy +
            ")",
        );
        if (!c.inclusive) place(i + 1, victim.id, victim.dirty);
        else {
          for (let j = 0; j < i; j++) {
            const upper = find(j, victim.id);
            if (upper.line) {
              victim.dirty ||= upper.line.dirty;
              upper.row[upper.way] = undefined;
              levels[j].used--;
              log.push("Invalidate L" + (j + 1) + " copy");
            }
          }
          if (victim.dirty) {
            if (i + 1 === levels.length) flush();
            else find(i + 1, victim.id).line!.dirty = true;
          }
        }
      } else l.used++;
      row[w] = { id: b, dirty, last: n, born: n, uses: 1 };
      log.push(
        "L" +
          (i + 1) +
          " · Fill set " +
          index +
          ", way " +
          w +
          " with " +
          hex(b * c.block),
      );
    }
    if (write && !c.allocate && hit !== 0) {
      if (hit > 0 && c.back) find(hit, id).line!.dirty = true;
      else flush();
    } else {
      if (hit < 0) {
        cost += c.ram;
        totals.reads++;
        log.push("Fetch block from RAM");
      }
      if (c.inclusive) {
        for (let i = (hit < 0 ? levels.length : hit) - 1; i >= 0; i--)
          place(i, id);
      } else if (hit !== 0) {
        const source = hit > 0 ? find(hit, id) : null;
        if (source) {
          source.row[source.way] = undefined;
          levels[hit].used--;
          log.push("Promote from L" + (hit + 1));
        }
        place(0, id, source?.line?.dirty);
      }
      if (write) {
        if (c.back) find(0, id).line!.dirty = true;
        else flush();
      }
    }
    totals.cycles += cost;
    return { ...op, n, hit, cost, log, id, rate: (100 * totals.hits) / n };
  }
  return { levels, totals, access };
}

// Reuse a block first while resident, then after forcing collisions in
// progressively deeper sets. The engine alone determines the hit level.
export function hierarchyTrace(c: Config) {
  const addresses = [0, 0];
  for (let i = 0; i < c.levels.length - 1; i++) {
    const stride = sets(c, i) * c.block;
    for (let way = 1; way <= c.levels[i].ways; way++) {
      const start = i === 0 ? 0 : Math.floor(c.levels[i - 1].size / stride);
      addresses.push(((start + way) * stride) % c.memory);
    }
    addresses.push(0);
  }
  if (c.levels.length === 1) addresses.push(c.block, 0);
  return addresses;
}
