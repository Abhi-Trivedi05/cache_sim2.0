# CacheLab

An interactive multi-level cache simulator built with Next.js and TypeScript. Runs locally without a backend.

## Run locally

Use Node 22.18+ or a recent Node 24 or 26 release for native TypeScript tests.

```sh
cd my-app
npm ci
npm run dev -- --hostname 127.0.0.1
```

Open [CacheLab](http://127.0.0.1:3000). Run `npm test`, `npm run typecheck` and `npm run build` from my-app. Stop the dev server before building in the same directory.

## Try it

- Start with Hierarchy tour. On the teaching preset, steps 2, 5 and 8 hit L1, L2 and L3. Click a hit counter to revisit the first hit at that level.
- Choose Learn → Force an eviction, then step four times. Inspect L1 and L2 and rewind with the timeline.
- Select Custom for a comma or space separated list of addresses. One operation type applies to the whole trace. Changing input resets playback.
- Analytics covers the executed prefix. Compare starts each trial empty and runs the entire selected workload. CSV exports the executed prefix.
- The teaching preset uses small caches to make conflicts visible. Configure → Processor preset restores the larger 32 KB, 256 KB and 8 MB hierarchy.

## Model and limits

One to three levels share a power-of-two block size. Inclusive eviction invalidates upper copies. Exclusive fills enter L1 and evictions cascade down. Write-back moves dirty data down on eviction. Write-through counts a RAM write. No-write-allocate updates the first matching level or bypasses the cache on a complete miss.

Latency adds the configured cost for every lookup and RAM transaction. Internal block transfers have no separate cost. Animation timing is illustrative. The simulator models metadata, not byte contents, concurrency or hardware timing. L1 miss classification uses a same-capacity fully associative LRU reference. The conflict category can include policy and invalidation effects.

The trace limit is 10,000 operations. Rewind reconstructs state deterministically. Use Instant for large traces. Results live in browser memory until reload.
