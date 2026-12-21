# Natural sizing follow-up on public Git Markets
Controlled production-build replay against public main `341200aa013f6af580d16d0a2af1251ce33a08c7` with 120 actual demo-catalog entries or larger benchmark-only fixtures. This is not a measurement of either hosted Site. No real trades or credentials. Chromium mobile is emulation, not a physical phone.

The narrow [follow-up patch](natural-size.patch) is relative to [the lean trial](lean-tested.patch). Keep normal CSS auto height with the row minimum instead of intrinsic min-content plus percentage height, while still observing and storing real wrapped heights. The same pinned headless module is used for every fixture. The app preserves a uniform-height fast path until an actual measurement differs. Cases use ordinary native scroll, the same updating quotes, three counterbalanced pairs, and the same catalog/filter/Back flow. [Raw metrics and timing samples](natural-size.json.gz) include per-visit process and thread costs and assertions. No confidence interval or universal performance ranking is implied by three pairs.

```text
complete True browser 158.0.8127.0 36 observations; 0 failures
case | arm | N | p95 ms | main ms | renderer ms | renderer MiB | mounted | clip px
1000:d:variable | incumbent | 3 | 216.7 | 2096.0 | 8240 | 219.6 | 27 | 48
1000:d:variable | auto | 3 | 150 | 1609.1 | 7010.0 | 211.2 | 20 | 0
1000:m:variable | incumbent | 3 | 50.1 | 1351.3 | 2060.0 | 171.4 | 27 | 54.0
1000:m:variable | auto | 3 | 66.7 | 1378.1 | 2560.0 | 172.5 | 20 | 0
120:d:uniform | incumbent | 3 | 216.6 | 1640.0 | 8570 | 178.6 | 27 | 0
120:d:uniform | auto | 3 | 233.3 | 1767.1 | 9570 | 188.0 | 27 | 0
120:m:uniform | incumbent | 3 | 33.4 | 725.3 | 1330 | 138.3 | 27 | 0
120:m:uniform | auto | 3 | 16.8 | 497.1 | 930.0 | 138.8 | 27 | 0
574:d:uniform | incumbent | 3 | 333.4 | 2495.6 | 11060 | 207.0 | 27 | 0
574:d:uniform | auto | 3 | 250.1 | 2751.3 | 9560 | 207.4 | 27 | 0
574:m:uniform | incumbent | 3 | 50 | 1225.2 | 1940.0 | 178.9 | 27 | 0
574:m:uniform | auto | 3 | 50 | 966.2 | 1630 | 167.1 | 27 | 0

Scenarios: pct change candidate vs incumbent in each counterbalanced pair (negative = reduction).
1000:d:variable: frame p95 [-78, 9, -31]; main tasks [-45, 10, -23]; renderer CPU [-57, 24, -15]; 
1000:m:variable: frame p95 [0, 133, 50]; main tasks [-4, 89, -10]; renderer CPU [3, 106, 6]; 
120:d:uniform: frame p95 [46, 10, 0]; main tasks [8, 42, 15]; renderer CPU [12, 26, 10]; 
120:m:uniform: frame p95 [-66, 1, 0]; main tasks [-61, 1, -7]; renderer CPU [-56, 8, -5]; 
574:d:uniform: frame p95 [-25, -32, 41]; main tasks [10, -26, 49]; renderer CPU [-14, -35, 53]; 
574:m:uniform: frame p95 [0, 100, -25]; main tasks [-21, -2, -57]; renderer CPU [-16, -3, -56]; 

```

**Decision: do not switch the GitHub app default.** The 120-row desktop case increased renderer CPU in all three pairs (12%, 26%, 10%). While this patch eliminates the 48–54 px clipping of variable-height rows and benefits several larger cases, it does not demonstrate a non-regression for current users. The existing public main and both Sites are not changed by this experiment.
