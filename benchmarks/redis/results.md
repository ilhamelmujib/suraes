# Redis-protocol benchmark

Machine: macOS-26.6.2-arm64-arm-64bit-Mach-O. `redis-benchmark` from Redis server v=255.255.255: 50 clients, 200000 requests per test, median of 3 rounds. Requests per second (higher is better); `P16`: 16 commands per write.

| | P1 PING_INLINE | P1 PING_MBULK | P1 SET | P1 GET | P1 INCR | P16 PING_INLINE | P16 PING_MBULK | P16 SET | P16 GET | P16 INCR | Peak memory (MB) | Program (MB) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| suraes | 126,662 | 117,509 | 107,701 | 114,351 | 107,701 | 819,672 | 840,336 | 447,427 | 539,084 | 454,545 | 21.9 | 1.4 |
| Redis | 150,716 | 144,196 | 130,463 | 144,300 | 142,857 | 1,680,672 | 1,960,784 | 1,526,718 | 1,851,852 | 1,769,912 | 5.9 | 3.5 |
