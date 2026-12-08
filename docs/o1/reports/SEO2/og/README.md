# SEO-2A point 1: the kpop share cards, served

Build: kpop production build of o1/s2a at 3ad96f3, and again at a68243e for the fix round (same flags, same stub, plus a groups list for the /credits names read; the quiz and group PNGs came out byte for byte the same), inside the build lock, offline (`scripts/o1/env.sh offline`) with its Supabase address on a
local stub (no database: it answers the two card reads and the hub read, every row also carrying a cover, a logo and wrong counters that the
cards must not read), flags `NET_INDEXING=1 NET_CARDS=1 NET_CARDS_BRIDGES=1 NET_KPOPDLE_HOME=1 NET_KPOPDLE_QUIZEND=1 NET_KPOPDLE_GROUP=1
NEXT_PUBLIC_UX_V1=1 NEXT_PUBLIC_UX_V12=1`, then `next start` on the lane's kpop port 3124, stopped by PID afterwards; `.next` removed.

| Request | Answer | File |
|---|---|---|
| /api/og/bts-quiz-mingi (creator title "BTS quiz", 12 questions, cover and share_card set in the row) | 200 image/png, 1200x630 | quiz-card-bts-quiz.png: "BTS true or false quiz", 12 questions |
| /api/og/mingi-long-title (a long creator title, 15 questions) | 200 image/png, 1200x630 | quiz-card-long-title.png |
| /api/og/bts-quiz-mingi?title=(an image address)&hook=mingi&overlay=brand | 200 image/png, 1200x630 | the same bytes as the plain card: no parameter is read |
| /api/og/group/bts (logo_url set, quiz_count 99, total_plays 48210 in the row; 3 published quizzes in the hub read) | 200 image/png, 1200x630 | group-card-bts.png: "3 quizzes" |
| /api/og/group/cortis (no published quiz in the hub read) | 200 image/png, 1200x630 | group-card-no-count.png: no count |
| /api/og/no-such-slug, /api/og/group/no-such-slug | 404 text/plain | |
| /api/og/verse/bts (fix round; logo_url set in the row) | 200 image/png, 1200x630 | verse-card-bts.png: the initials tile and the KpopVerse mark, no logo |
| /api/og/verse/no-such-slug (fix round) | 404 text/plain | |
| /credits (fix round; no stored picture, groups BTS and CORTIS in the stub) | 200 text/html | one line, CORTIS: "Photo: TV10, CC BY" linked to its Commons page and to the CC BY 4.0 licence; BTS (no credited photo) has none; the only images are the site's own brand mark |
| /api/site-credits (fix round) | 200 application/json | {"show":true} |

The reads the server made (stub log): no cover, logo, share_card or counter column is selected. Fix round, the Verse card: `GET /rest/v1/groups?select=name,fandom_name,display_color,text_color&slug=eq.bts` (no logo_url).

```
GET /rest/v1/groups?select=id,name,slug,display_color,text_color&slug=eq.bts
GET /rest/v1/groups?select=id,name,slug,display_color,text_color&slug=eq.cortis
GET /rest/v1/groups?select=id,name,slug,display_color,text_color&slug=eq.no-such-slug
GET /rest/v1/quizzes?select=slug,title,quiz_type,difficulty,play_count,like_count,total_score_sum,total_completions,question_count,created_at&status=eq.published&group_id=eq.3&order=play_count.desc,created_at.desc&offset=0&limit=1000
GET /rest/v1/quizzes?select=slug,title,quiz_type,difficulty,play_count,like_count,total_score_sum,total_completions,question_count,created_at&status=eq.published&group_id=eq.9&order=play_count.desc,created_at.desc&offset=0&limit=1000
GET /rest/v1/quizzes?select=title,slug,quiz_type,difficulty,questions,groups!inner(name,slug,fandom_name,display_color,text_color)&slug=eq.bts-quiz-mingi&status=eq.published
GET /rest/v1/quizzes?select=title,slug,quiz_type,difficulty,questions,groups!inner(name,slug,fandom_name,display_color,text_color)&slug=eq.mingi-long-title&status=eq.published
GET /rest/v1/quizzes?select=title,slug,quiz_type,difficulty,questions,groups!inner(name,slug,fandom_name,display_color,text_color)&slug=eq.no-such-slug&status=eq.published
```
