# Redis-protocol benchmark

Machine: macOS-26.6.2-arm64-arm-64bit-Mach-O. `redis-benchmark` from Redis server v=255.255.255: 50 clients, 200000 requests per test, median of 3 rounds. Requests per second (higher is better); `P16`: 16 commands per write.

| | P1 PING_INLINE | P1 PING_MBULK | P1 SET | P1 GET | P1 INCR | P16 PING_INLINE | P16 PING_MBULK | P16 SET | P16 GET | P16 INCR | Peak memory (MB) | Program (MB) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| suraes | 186,393 | 186,393 | 119,332 | 139,082 | 120,482 | 354,610 | 363,636 | 275,103 | 300,300 | 289,017 | 19.6 | 1.3 |
| Redis | 211,864 | 210,526 | 213,447 | 215,983 | 215,517 | 2,597,402 | 3,030,303 | 2,298,851 | 2,739,726 | 2,666,666 | 5.9 | 3.5 |
