### Node v22.23.5, linux x64, 50 iterations (json-scan and json-index are measured separately, each on its own files)

| store | op | n | p50 ms | p95 ms | first ms |
| --- | --- | ---: | ---: | ---: | ---: |
| json-scan | seed (total) | 1 | 172.5 | 172.5 | 172.5 |
| json-scan | library | 50 | 6.32 | 7.59 | 9.37 |
| json-scan | open | 50 | 0.03 | 0.08 | 0.11 |
| json-scan | save | 50 | 0.15 | 0.21 | 0.58 |
| json-scan | saveVersion | 50 | 0.16 | 0.27 | 0.77 |
| json-scan | history | 50 | 1.82 | 3.34 | 2.11 |
| json-index | seed (total) | 1 | 183.1 | 183.1 | 183.1 |
| json-index | library | 50 | 0.04 | 0.06 | 0.23 |
| json-index | open | 50 | 0.03 | 0.06 | 0.08 |
| json-index | save | 50 | 0.62 | 1.54 | 0.74 |
| json-index | saveVersion | 50 | 0.17 | 0.28 | 0.34 |
| json-index | history | 50 | 1.88 | 4.52 | 1.88 |
| sqlite | seed (total) | 1 | 112.8 | 112.8 | 112.8 |
| sqlite | library | 50 | 0.43 | 0.58 | 1.26 |
| sqlite | open | 50 | 0.06 | 0.10 | 0.24 |
| sqlite | save | 50 | 0.08 | 0.16 | 1.31 |
| sqlite | saveVersion | 50 | 0.19 | 0.27 | 0.50 |
| sqlite | history | 50 | 0.99 | 2.50 | 1.47 |
| json-scan | library (fresh process, warm OS cache) | 10 | 10.4 | 21.6 | 10.5 |
| json-index | library (fresh process, warm OS cache) | 10 | 0.14 | 0.20 | 0.15 |
| sqlite | library (fresh process, warm OS cache) | 10 | 0.80 | 1.24 | 0.78 |

Data: 200 songs, average song JSON 9105 bytes, 913 versions in total (10 songs hold 60).
