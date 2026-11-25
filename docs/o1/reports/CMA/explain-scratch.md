# EXPLAIN on o1-scratch (CMA, S3)

Run: `scripts/o1/migrate-dev.sh --branch scratch docs/pending-migrations/community/explain/hot-queries.sql` from the o1 worktree, 2026-11-24, after C01 to C07 and the fixes of S3.
The fixture is rolled back (20,000 messages in one room, 200 fans, 2,000 posts, 500 comments on the hot post, 300 open reports, 200 votes). Postgres of the Supabase branch; times in ms, `explain (analyze, buffers, costs off)`.
The function rows (`select public.cm_x(...)`) include the call overhead of a security definer function; the statement rows are the work done inside.

## Summary

| # | Query | Execution Time (ms) | First node |
|---|---|---|---|
| 1 | 1 cm_send (function) | 12.789 | Result (actual time=12.767..12.769 rows=1 loops=1) |
| 2 | 1 last_seq + 1 | 0.448 | Update on cm_channels (actual time=0.202..0.205 rows=1 loops=1) |
| 3 | 1 rate window | 0.086 | Index Only Scan using cm_messages_author_idx on cm_messages (actual time=0.065..0.066 rows=1 loops=1) |
| 4 | 1 nonce lookup | 0.380 | Bitmap Heap Scan on cm_messages (actual time=0.356..0.357 rows=0 loops=1) |
| 5 | 2 last page | 0.076 | Limit (actual time=0.028..0.052 rows=50 loops=1) |
| 6 | 2 page in the middle | 0.078 | Limit (actual time=0.036..0.053 rows=50 loops=1) |
| 7 | 2 cm_history (function) | 18.406 | Result (actual time=18.388..18.389 rows=1 loops=1) |
| 8 | 3 board New | 0.091 | Limit (actual time=0.053..0.056 rows=20 loops=1) |
| 9 | 3 board Hot | 0.097 | Limit (actual time=0.066..0.069 rows=20 loops=1) |
| 10 | 3 board Top week | 0.215 | Limit (actual time=0.181..0.184 rows=20 loops=1) |
| 11 | 3 cm_board (function) | 15.412 | Result (actual time=15.395..15.396 rows=1 loops=1) |
| 12 | 4 top-level comments | 0.295 | Limit (actual time=0.259..0.267 rows=50 loops=1) |
| 13 | 4 cm_post_comments (function) | 16.248 | Result (actual time=16.231..16.231 rows=1 loops=1) |
| 14 | 5 open reports | 0.070 | Limit (actual time=0.031..0.043 rows=50 loops=1) |
| 15 | 5 cm_queue (function) | 192.790 | Result (actual time=192.764..192.766 rows=1 loops=1) |
| 16 | 6 votes by target | 0.152 | HashAggregate (actual time=0.089..0.090 rows=1 loops=1) |
| 17 | 6 cm_request_board (function) | 15.607 | Result (actual time=15.596..15.597 rows=1 loops=1) |

Budget (plan 11.16): every RPC p95 20 ms in the database at today's size, `cm_history` 50 rows p95 250 ms. One run each, so these are single timings, not p95.

**Finding.** `cm_queue` (row 15) takes 192.8 ms with 300 open reports: it builds every cluster and its detail before it pages. At today's size (a handful of reports) it is far under budget, but the queue should page in SQL before it builds details (a change in C04 `cm_queue`, to do before the first real queue). All other functions are between 12 and 19 ms; every statement under them is under 1 ms, and each one uses its index (`cm_messages_author_idx`, the channel and seq index, the board indexes).

## Update: `cm_queue` paged in SQL (round COMMUNITY-1 D)

C04 `cm_queue` now groups the open reports in one set-based statement, keeps only the sort keys (key, source, priority, created_at), filters and pages those, and builds the full item (`cm_c04_queue_group`) only for the page. Same 300 open reports, same fixture, rerun on o1-scratch after reapplying C04 (twice: after the paging, and after the notifier email, the assignee name, the reporter tier and the plays of this round).

| # | Query | Before (ms) | After paging (ms) | After the whole round (ms) |
|---|---|---|---|---|
| 15 | 5 cm_queue (function) | 192.790 | 29.642 | 17.0 to 17.4 (last round; 37.323 before it) |
| 14 | 5 open reports | 0.073 | 0.073 | 0.163 |

Last round: the items of a page are now built in one statement for the whole page (`cm_c04_queue_groups`, one join per fact instead of about eight statements per item). Three runs: 17.4, 17.0 and 17.0 ms while `cm_send` takes 13.9 to 22.7 ms in the same runs, so the budget of 20 ms is met for a page of 50 at 300 open reports (37.3 ms before this change, 192.8 ms at the start).

The "Summary" and "Plans" below are the first run, before this change.

## Update: `cm_request_board` and the plays of 90 days (security review F18)

Fixture added to `explain/hot-queries.sql` (rolled back): 2 quizzes of 1,500 plays for every kpop group of o1-scratch (about 300,000 plays, four times the 73,000 of production), plays spread over the last 120 days. Run on o1-scratch, same day.

| Query | Execution (ms) |
|---|---|
| `plays90` of one group (join `plays` to `quizzes`, 90 days, index `idx_plays_quiz`) | 5.4 for 3,000 plays |
| `cm_request_board` (every group of the site, one count each) | 23.1 including about 13 of call overhead |

The count is a range scan on `idx_plays_quiz (quiz_id, created_at desc)`: it reads only the 90 day plays of the quizzes of that group, so the board reads each play of the last 90 days once, in total. No index or cached count was added: at four times today's volume the board stays near the budget, and a cached count would only be needed beyond that. The board is public (anon) and cacheable by the route.

## Plans

### 1. 1 cm_send (function)

```
Result (actual time=10.438..10.440 rows=1 loops=1)
  Buffers: shared hit=1113 dirtied=2 written=2, local hit=2
  InitPlan 1
    ->  Seq Scan on cm_x (actual time=0.012..0.013 rows=1 loops=1)
          Filter: (k = 'mo'::text)
          Rows Removed by Filter: 7
          Buffers: local hit=1
  InitPlan 2
    ->  Seq Scan on cm_x cm_x_1 (actual time=0.004..0.004 rows=1 loops=1)
          Filter: (k = 'ch'::text)
          Rows Removed by Filter: 7
          Buffers: local hit=1
Planning Time: 0.107 ms
Execution Time: 10.462 ms

```

### 2. 1 last_seq + 1

```
Update on cm_channels (actual time=0.193..0.195 rows=1 loops=1)
  Buffers: shared hit=4, local hit=1
  InitPlan 1
    ->  Seq Scan on cm_x (actual time=0.010..0.011 rows=1 loops=1)
          Filter: (k = 'ch'::text)
          Rows Removed by Filter: 7
          Buffers: local hit=1
  ->  Seq Scan on cm_channels (actual time=0.033..0.033 rows=1 loops=1)
        Filter: (id = (InitPlan 1).col1)
        Rows Removed by Filter: 14
        Buffers: shared hit=1, local hit=1
Planning Time: 0.136 ms
Trigger for constraint cm_channels_space_id_fkey: time=0.106 calls=1
Trigger for constraint cm_channels_created_by_fkey: time=0.086 calls=1
Execution Time: 0.423 ms

```

### 3. 1 rate window

```
Index Only Scan using cm_messages_author_idx on cm_messages (actual time=0.034..0.035 rows=1 loops=1)
  Index Cond: ((author_id = (InitPlan 1).col1) AND (created_at > (now() - '01:00:00'::interval)))
  Heap Fetches: 1
  Buffers: shared hit=5, local hit=1
  InitPlan 1
    ->  Seq Scan on cm_x (actual time=0.016..0.016 rows=1 loops=1)
          Filter: (k = 'fan'::text)
          Rows Removed by Filter: 7
          Buffers: local hit=1
Planning Time: 0.183 ms
Execution Time: 0.056 ms

```

### 4. 1 nonce lookup

```
Bitmap Heap Scan on cm_messages (actual time=0.298..0.299 rows=0 loops=1)
  Recheck Cond: (author_id = (InitPlan 1).col1)
  Filter: (client_nonce = gen_random_uuid())
  Rows Removed by Filter: 100
  Heap Blocks: exact=100
  Buffers: shared hit=102, local hit=1
  InitPlan 1
    ->  Seq Scan on cm_x (actual time=0.015..0.016 rows=1 loops=1)
          Filter: (k = 'fan'::text)
          Rows Removed by Filter: 7
          Buffers: local hit=1
  ->  Bitmap Index Scan on cm_messages_author_nonce_uq (actual time=0.030..0.030 rows=100 loops=1)
        Index Cond: (author_id = (InitPlan 1).col1)
        Buffers: shared hit=2, local hit=1
Planning Time: 0.112 ms
Execution Time: 0.320 ms

```

### 5. 2 last page

```
Limit (actual time=0.033..0.051 rows=50 loops=1)
  Buffers: shared hit=5, local hit=1
  InitPlan 1
    ->  Seq Scan on cm_x (actual time=0.013..0.014 rows=1 loops=1)
          Filter: (k = 'ch'::text)
          Rows Removed by Filter: 7
          Buffers: local hit=1
  ->  Index Scan Backward using cm_messages_channel_seq_uq on cm_messages (actual time=0.032..0.045 rows=50 loops=1)
        Index Cond: (channel_id = (InitPlan 1).col1)
        Filter: (status <> 'held'::text)
        Buffers: shared hit=5, local hit=1
Planning Time: 0.151 ms
Execution Time: 0.076 ms

```

### 6. 2 page in the middle

```
Limit (actual time=0.030..0.055 rows=50 loops=1)
  Buffers: shared hit=7, local hit=1
  InitPlan 1
    ->  Seq Scan on cm_x (actual time=0.012..0.013 rows=1 loops=1)
          Filter: (k = 'ch'::text)
          Rows Removed by Filter: 7
          Buffers: local hit=1
  ->  Index Scan Backward using cm_messages_channel_seq_uq on cm_messages (actual time=0.029..0.051 rows=50 loops=1)
        Index Cond: ((channel_id = (InitPlan 1).col1) AND (seq < 10000))
        Filter: (status <> 'held'::text)
        Buffers: shared hit=7, local hit=1
Planning Time: 0.157 ms
Execution Time: 0.081 ms

```

### 7. 2 cm_history (function)

```
Result (actual time=18.965..18.966 rows=1 loops=1)
  Buffers: shared hit=2796, local hit=1
  InitPlan 1
    ->  Seq Scan on cm_x (actual time=0.012..0.013 rows=1 loops=1)
          Filter: (k = 'ch'::text)
          Rows Removed by Filter: 7
          Buffers: local hit=1
Planning Time: 0.060 ms
Execution Time: 18.982 ms

```

### 8. 3 board New

```
Limit (actual time=0.054..0.057 rows=20 loops=1)
  Buffers: shared hit=4, local hit=1
  InitPlan 1
    ->  Seq Scan on cm_x (actual time=0.011..0.012 rows=1 loops=1)
          Filter: (k = 'sp'::text)
          Rows Removed by Filter: 7
          Buffers: local hit=1
  ->  Incremental Sort (actual time=0.053..0.054 rows=20 loops=1)
        Sort Key: cm_posts.created_at DESC, cm_posts.id DESC
        Presorted Key: cm_posts.created_at
        Full-sort Groups: 1  Sort Method: quicksort  Average Memory: 35kB  Peak Memory: 35kB
        Buffers: shared hit=4, local hit=1
        ->  Index Scan using cm_posts_space_status_idx on cm_posts (actual time=0.033..0.037 rows=21 loops=1)
              Index Cond: ((space_id = (InitPlan 1).col1) AND (status = 'visible'::text))
              Buffers: shared hit=4, local hit=1
Planning:
  Buffers: shared hit=153
Planning Time: 0.471 ms
Execution Time: 0.104 ms

```

### 9. 3 board Hot

```
Limit (actual time=0.069..0.072 rows=20 loops=1)
  Buffers: shared hit=23, local hit=1
  InitPlan 1
    ->  Seq Scan on cm_x (actual time=0.012..0.012 rows=1 loops=1)
          Filter: (k = 'sp'::text)
          Rows Removed by Filter: 7
          Buffers: local hit=1
  ->  Incremental Sort (actual time=0.068..0.069 rows=20 loops=1)
        Sort Key: cm_posts.hot_score DESC, cm_posts.id DESC
        Presorted Key: cm_posts.hot_score
        Full-sort Groups: 1  Sort Method: quicksort  Average Memory: 35kB  Peak Memory: 35kB
        Buffers: shared hit=23, local hit=1
        ->  Index Scan using cm_posts_hot_idx on cm_posts (actual time=0.028..0.049 rows=21 loops=1)
              Index Cond: (space_id = (InitPlan 1).col1)
              Buffers: shared hit=23, local hit=1
Planning:
  Buffers: shared hit=1
Planning Time: 0.214 ms
Execution Time: 0.106 ms

```

### 10. 3 board Top week

```
Limit (actual time=0.180..0.183 rows=20 loops=1)
  Buffers: shared hit=19, local hit=1
  InitPlan 1
    ->  Seq Scan on cm_x (actual time=0.011..0.012 rows=1 loops=1)
          Filter: (k = 'sp'::text)
          Rows Removed by Filter: 7
          Buffers: local hit=1
  ->  Sort (actual time=0.179..0.180 rows=20 loops=1)
        Sort Key: cm_posts.heart_count DESC, cm_posts.id DESC
        Sort Method: top-N heapsort  Memory: 35kB
        Buffers: shared hit=19, local hit=1
        ->  Index Scan using cm_posts_space_status_idx on cm_posts (actual time=0.042..0.107 rows=336 loops=1)
              Index Cond: ((space_id = (InitPlan 1).col1) AND (status = 'visible'::text) AND (created_at > (now() - '7 days'::interval)))
              Buffers: shared hit=19, local hit=1
Planning:
  Buffers: shared hit=1
Planning Time: 0.217 ms
Execution Time: 0.215 ms

```

### 11. 3 cm_board (function)

```
Result (actual time=15.011..15.013 rows=1 loops=1)
  Buffers: shared hit=1061, local hit=1
  InitPlan 1
    ->  Seq Scan on cm_x (actual time=0.014..0.015 rows=1 loops=1)
          Filter: (k = 'sp'::text)
          Rows Removed by Filter: 7
          Buffers: local hit=1
Planning Time: 0.068 ms
Execution Time: 15.030 ms

```

### 12. 4 top-level comments

```
Limit (actual time=0.434..0.441 rows=50 loops=1)
  Buffers: shared hit=85, local hit=1
  InitPlan 1
    ->  Seq Scan on cm_x (actual time=0.009..0.010 rows=1 loops=1)
          Filter: (k = 'hot'::text)
          Rows Removed by Filter: 7
          Buffers: local hit=1
  ->  Sort (actual time=0.433..0.436 rows=50 loops=1)
        Sort Key: cm_comments.heart_count DESC, cm_comments.created_at
        Sort Method: top-N heapsort  Memory: 35kB
        Buffers: shared hit=85, local hit=1
        ->  Seq Scan on cm_comments (actual time=0.177..0.278 rows=500 loops=1)
              Filter: ((post_id = (InitPlan 1).col1) AND (depth = 0))
              Buffers: shared hit=85, local hit=1
Planning:
  Buffers: shared hit=87
Planning Time: 0.323 ms
Execution Time: 0.470 ms

```

### 13. 4 cm_post_comments (function)

```
Result (actual time=14.540..14.541 rows=1 loops=1)
  Buffers: shared hit=705, local hit=1
  InitPlan 1
    ->  Seq Scan on cm_x (actual time=0.012..0.012 rows=1 loops=1)
          Filter: (k = 'hot'::text)
          Rows Removed by Filter: 7
          Buffers: local hit=1
Planning Time: 0.062 ms
Execution Time: 14.558 ms

```

### 14. 5 open reports

```
Limit (actual time=0.034..0.046 rows=50 loops=1)
  Buffers: shared hit=4, local hit=1
  InitPlan 1
    ->  Seq Scan on cm_x (actual time=0.011..0.012 rows=1 loops=1)
          Filter: (k = 'sp'::text)
          Rows Removed by Filter: 7
          Buffers: local hit=1
  ->  Index Scan using cm_reports_space_queue_idx on cm_reports (actual time=0.033..0.041 rows=50 loops=1)
        Index Cond: ((space_id = (InitPlan 1).col1) AND (status = 'open'::text))
        Buffers: shared hit=4, local hit=1
Planning:
  Buffers: shared hit=104
Planning Time: 0.367 ms
Execution Time: 0.074 ms

```

### 15. 5 cm_queue (function)

```
Result (actual time=231.881..231.883 rows=1 loops=1)
  Buffers: shared hit=6030, local hit=2
  InitPlan 1
    ->  Seq Scan on cm_x (actual time=0.012..0.013 rows=1 loops=1)
          Filter: (k = 'mo'::text)
          Rows Removed by Filter: 7
          Buffers: local hit=1
  InitPlan 2
    ->  Seq Scan on cm_x cm_x_1 (actual time=0.004..0.005 rows=1 loops=1)
          Filter: (k = 'sp'::text)
          Rows Removed by Filter: 7
          Buffers: local hit=1
Planning Time: 0.084 ms
Execution Time: 231.905 ms

```

### 16. 6 votes by target

```
HashAggregate (actual time=0.153..0.154 rows=1 loops=1)
  Group Key: target
  Batches: 1  Memory Usage: 24kB
  Buffers: shared hit=35
  ->  Seq Scan on cm_space_requests (actual time=0.079..0.114 rows=200 loops=1)
        Filter: ((withdrawn_at IS NULL) AND (site_id = 'kpop'::text))
        Buffers: shared hit=35
Planning:
  Buffers: shared hit=31
Planning Time: 0.200 ms
Execution Time: 0.180 ms

```

### 17. 6 cm_request_board (function)

```
Result (actual time=15.040..15.041 rows=1 loops=1)
  Buffers: shared hit=2924
Planning Time: 0.007 ms
Execution Time: 15.050 ms

```
