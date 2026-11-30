### Node v22.23.5, linux x64, 50 iterations (json-scan and json-index are measured separately, each on its own files)

| store | op | n | p50 ms | p95 ms | first ms |
| --- | --- | ---: | ---: | ---: | ---: |
| json-scan | seed (total) | 1 | 336.9 | 336.9 | 336.9 |
| json-scan | library | 50 | 6.04 | 6.97 | 7.24 |
| json-scan | open | 50 | 0.03 | 0.04 | 0.17 |
| json-scan | save | 50 | 0.39 | 0.49 | 0.77 |
| json-scan | saveVersion | 50 | 0.38 | 0.52 | 1.10 |
| json-scan | history | 50 | 1.84 | 3.40 | 2.05 |
| json-index | seed (total) | 1 | 276.6 | 276.6 | 276.6 |
| json-index | library | 50 | 0.04 | 0.07 | 0.34 |
| json-index | open | 50 | 0.03 | 0.05 | 0.08 |
| json-index | save | 50 | 1.01 | 1.32 | 1.55 |
| json-index | saveVersion | 50 | 0.40 | 0.49 | 0.63 |
| json-index | history | 50 | 1.71 | 3.19 | 1.98 |
| sqlite | seed (total) | 1 | 104.3 | 104.3 | 104.3 |
| sqlite | library | 50 | 0.41 | 0.57 | 1.03 |
| sqlite | open | 50 | 0.04 | 0.07 | 0.21 |
| sqlite | save | 50 | 0.47 | 0.66 | 1.67 |
| sqlite | saveVersion | 50 | 0.77 | 0.99 | 1.05 |
| sqlite | history | 50 | 0.91 | 1.07 | 1.15 |
| json-scan | library (new process) | 10 | 10.3 | 14.0 | 12.8 |
| json-index | library (new process) | 10 | 0.13 | 0.27 | 0.18 |
| sqlite | library (new process) | 10 | 0.78 | 1.06 | 0.78 |

Data: 200 songs, average song JSON 9105 bytes, 913 versions in total (10 songs hold 60).
