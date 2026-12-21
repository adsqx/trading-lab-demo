# Shared factory comparison (before specialized output)

Against public Git main 341200aa, not the differently sourced Sites. In three pairs of browser visits per fixture, the range is identical (same 27-row test peak and unchanged fixed-row limitations). Browser timing is mixed, including higher renderer CPU at the real 120-row phone and lower on desktop. Do not interpret that as a speed claim. One keyboard assertion after timing failed in the pre-existing control; every candidate visit completed. The per-call arithmetic is the original source body with unchanged control flow; one-time policy validation only. The independently tested variable-height implementation remains in #17.

```text
complete True browser 158.0.8127.0 36 observations; 1 failures
case | arm | N | p95 ms | main ms | renderer ms | renderer MiB | mounted | clip px
1000:d:variable | incumbent | 3 | 216.7 | 2958.0 | 11740.0 | 214.3 | 27 | 48
1000:d:variable | shared | 3 | 233.4 | 3108.4 | 9840 | 218.8 | 27 | 48
1000:m:variable | incumbent | 3 | 100 | 1914.5 | 3050 | 170.8 | 27 | 54.0
1000:m:variable | shared | 3 | 50 | 1447.9 | 2280.0 | 172.8 | 27 | 54.0
120:d:uniform | incumbent | 3 | 266.6 | 1784.2 | 9360 | 184.5 | 27 | 0
120:d:uniform | shared | 3 | 133.4 | 808.2 | 5110.0 | 183.8 | 27 | 0
120:m:uniform | incumbent | 3 | 16.8 | 456.1 | 880.0 | 138.8 | 27 | 0
120:m:uniform | shared | 3 | 16.8 | 704.5 | 1260.0 | 137.3 | 27 | 0
574:d:uniform | incumbent | 3 | 183.4 | 2040.5 | 7700.0 | 203.6 | 27 | 0
574:d:uniform | shared | 3 | 200 | 1888.0 | 7030.0 | 205.9 | 27 | 0
574:m:uniform | incumbent | 3 | 50 | 1270.8 | 2100.0 | 175.1 | 27 | 0
574:m:uniform | shared | 3 | 50 | 1041.4 | 1690.0 | 177.8 | 27 | 0
Scenarios: pct change candidate vs incumbent in each counterbalanced pair (negative = reduction).
1000:d:variable: frame p95 [25, -8, 0]; main tasks [139, -25, -1]; renderer CPU [30, -26, -12]; 
1000:m:variable: frame p95 [0, 17, -57]; main tasks [54, -33, -40]; renderer CPU [55, -45, -41]; 
120:d:uniform: frame p95 [-56, -50, 9]; main tasks [-66, -55, -10]; renderer CPU [-57, -48, 21]; 
120:m:uniform: frame p95 [-1, 0, 167]; main tasks [57, 53, 178]; renderer CPU [40, 43, 167]; 
574:d:uniform: frame p95 [-27, 20, -48]; main tasks [6, -15, -22]; renderer CPU [1, -9, -22]; 
574:m:uniform: frame p95 [-33, -25, 50]; main tasks [-30, -13, 0]; renderer CPU [-8, -20, -6]; 

```
