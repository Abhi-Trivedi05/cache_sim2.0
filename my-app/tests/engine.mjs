import { test } from "node:test";
import assert from "node:assert/strict";
import { machine, demo } from "../lib/engine.ts";
const tiny = {
  ...demo,
  levels: demo.levels
    .slice(0, 2)
    .map((l, i) => ({ ...l, size: 128 * (i + 1) })),
};
function run(c, ids) {
  const m = machine(c);
  const results = ids.map((id) => m.access({ address: id * 64, write: false }));
  return { m, results };
}
test("cold and warm latency", () =>
  assert.deepEqual(
    run(demo, [0, 0]).results.map((x) => x.cost),
    [251, 1],
  ));
test("exclusive promotion", () =>
  assert.deepEqual(
    run({ ...tiny, inclusive: false }, [0, 1, 2, 0, 0]).results.map(
      (x) => x.hit,
    ),
    [-1, -1, -1, 1, 0],
  ));
test("inclusive invalidation", () =>
  assert.equal(run(tiny, [0, 2, 0, 4, 0]).results.at(-1).hit, -1));
test("write bypass and write through", () => {
  for (const allocate of [true, false]) {
    const m = machine({ ...demo, allocate, back: false });
    m.access({ address: 0, write: true });
    assert.equal(m.totals.writes, 1);
    assert.equal(m.levels[0].used, +allocate);
  }
});
test("dirty eviction", () => {
  const m = machine(tiny);
  for (const address of [0, 128, 256]) m.access({ address, write: true });
  assert.equal(m.totals.writes, 1);
});
test("LRU and FIFO differ", () => {
  for (const policy of ["LRU", "FIFO"])
    assert.equal(
      run(
        { ...tiny, levels: [{ ...tiny.levels[0], policy }] },
        [0, 1, 0, 2, 0],
      ).results.at(-1).hit,
      policy === "LRU" ? 0 : -1,
    );
});
test("32-bit boundary and out-of-range validation", () => {
  const m = machine(demo);
  assert.equal(
    m.access({ address: 2 ** 32 - 1, write: false }).id,
    2 ** 26 - 1,
  );
  assert.throws(() => m.access({ address: 2 ** 32, write: false }));
  assert.equal(m.totals.n, 1);
});
test("3C reference distinguishes conflicts and capacity misses", () => {
  const c = { ...tiny, levels: [{ ...tiny.levels[0], ways: 1 }] };
  const { m } = run(c, [0, 2, 0, 1, 2, 0]);
  assert.deepEqual(
    [m.totals.compulsory, m.totals.conflict, m.totals.capacity],
    [3, 1, 2],
  );
});
test("hierarchy invariants across mixed reads and writes", () => {
  for (const inclusive of [true, false])
    for (const policy of ["LRU", "FIFO", "LFU", "MRU", "Random"]) {
      const m = machine({
        ...demo,
        inclusive,
        levels: demo.levels.map((l) => ({ ...l, policy })),
      });
      for (let i = 0; i < 300; i++) {
        m.access({ address: ((i * 13) % 47) * 512, write: i % 3 === 0 });
        const ids = m.levels.map((l) =>
          [...l.rows.values()]
            .flat()
            .filter(Boolean)
            .map((x) => x.id),
        );
        for (let j = 0; j < ids.length - 1; j++)
          for (const id of ids[j])
            assert.equal(ids[j + 1].includes(id), inclusive);
        if (!inclusive)
          assert.equal(new Set(ids.flat()).size, ids.flat().length);
      }
    }
});
import {hierarchyTrace,standard} from '../lib/engine.ts'
test('hierarchy tour reaches each level through actual evictions',()=>{
 for(const c of [demo,standard]){
 const m=machine(c)
 const hits=hierarchyTrace(c).map(address=>m.access({address,write:false}).hit)
 assert.equal(hits[0],-1)
 assert.equal(hits[1],0)
 assert.equal(hits[2+c.levels[0].ways],1)
 assert.equal(hits.at(-1),2)
 }
})
