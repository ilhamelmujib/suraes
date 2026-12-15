# Redis-protocol benchmark

Machine: macOS-26.6.2-arm64-arm-64bit-Mach-O. `redis-benchmark` from Redis server v=255.255.255: 50 clients, 200000 requests per test, median of 3 rounds. Requests per second (higher is better); `P16`: 16 commands per write.

| | P1 PING_INLINE | P1 PING_MBULK | P1 SET | P1 GET | P1 INCR | P16 PING_INLINE | P16 PING_MBULK | P16 SET | P16 GET | P16 INCR | Peak memory (MB) | Program (MB) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| suraes | 101,215 | 107,759 | 106,952 | 111,173 | 109,409 | 836,820 | 823,045 | 873,362 | 930,233 | 766,284 | 19.4 | 1.4 |
| Redis | 143,266 | 145,560 | 122,549 | 178,571 | 143,369 | 1,694,915 | 1,851,852 | 1,481,481 | 1,834,862 | 1,754,386 | 6.0 | 3.5 |
