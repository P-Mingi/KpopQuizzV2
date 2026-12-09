# Rewarded ads on the hub: what is built, what the owner does in AdSense

Lane ADS, lot LAUNCH-POLISH, 2026-11-20. Everything below is built and OFF. The site opens before Google approves the account: with no variable set, nothing about ads exists on any page. This file comes after `LAUNCH-PREP-ADS.md` (the signed callback path, still there, still off).

## In one minute

1. Create the AdSense account and add the site. Set ONE variable, `NEXT_PUBLIC_ADSENSE_PUB_ID`, on the hub project. The site then serves the verification meta tag and `/ads.txt`. No ad runs.
2. Wait for Google's approval. Create the rewarded ad format, set up the consent message.
3. Only then turn the two ad switches on. An ad appears behind a screen the player must accept. One ad gives 50 shards, three a day at most. Shards from ads are kept shards: they open packs only.

## The variables

All on the hub Vercel project (Production). None on the kpopquiz.org project, none on the anime project: a value there is ignored (the hub build is the only one that reads them to serve anything).

| Name | Format | Default | When |
|---|---|---|---|
| `NEXT_PUBLIC_ADSENSE_PUB_ID` | `ca-pub-` then 16 digits, exactly as AdSense shows it (Account, Settings, Account information, Publisher ID). Example shape: `ca-pub-1234567890123456` | unset: nothing served | Step 1, before asking Google to verify |
| `NET_CARDS_ADS` | `1` | off | After Google approves and the consent message is live |
| `NEXT_PUBLIC_NET_CARDS_ADS` | `1` (read at build, so redeploy after setting) | off | Same time as `NET_CARDS_ADS` |
| `NEXT_PUBLIC_CARDS_AD_PROVIDER` | `adsense` or `applixir` | `adsense` | Leave unset. `applixir` is for later and sends the player down the signed callback path (needs `NET_CARDS_AD_PACKS`, see LAUNCH-PREP-ADS.md) |
| `CARDS_AD_REWARDS_PER_DAY` | whole number 0 to 20 (0 turns the ad off) | 3 | Optional. The ONE daily cap of the ad (ADS-READY-1): the ticket route, the claim and the "ads left" of the lobby all read it. FAQ, help and odds page quote it |
| `CARDS_AD_PACKS_PER_DAY` | whole number 0 to 20 | unset | The old name of the same cap. It is read only while `CARDS_AD_REWARDS_PER_DAY` is unset, so a variable already set keeps working |
| `CARDS_AD_REWARD` | `shards` or `pack` | `shards` | Leave unset. `pack` is the emergency lever only: the routes call the pack grant of file 121 again (one ad, one pack). Use it only with trading and the Auction House off, because a pack from `pack` is not a kept pack. While it is pulled the fixed texts still say shards (hub terms, privacy line, FAQ shards answer, help data); the lobby, the odds page and the FAQ "Why are there ads?" answer follow the lever (owner, 2026-12-08) |
| `CARDS_AD_MIN_SECONDS` | whole number 5 to 120 | 15 | Optional. The shortest time between asking for the ad and being able to claim the reward. Google rewarded videos run 15 to 30 seconds, so 15 is the shortest real ad |
| `NEXT_PUBLIC_CARDS_BANNER_SLOT` | 6 to 20 digits | unset: no banner | Optional, the one banner on the binder pages, with a visible "Advertisement" label, 56 px below the page buttons (48 at least). Leave it unset at GO ADS CARDS until the owner has seen the fix (owner decision of 2026-12-08) |
| `NEXT_PUBLIC_CARDS_ADS_TEST` | `1` | off | Only while trying with Google's test mode |
| `NET_CARDS` | as before | | Unchanged |

Removed: `CARDS_ADS_PER_DAY` (it only counted the retired shard ad; `CARDS_AD_PACKS_PER_DAY` is the one cap now) and `CARDS_AD_SHARDS`. Replaced: `NEXT_PUBLIC_CARDS_ADSENSE_CLIENT` no longer exists. One variable now serves the verification tag, `/ads.txt` and the ad script. If you had set the old name, set `NEXT_PUBLIC_ADSENSE_PUB_ID` instead.

A malformed value (a bare `pub-...`, 15 or 17 digits, a letter, a space inside) is treated as not set: no tag, `/ads.txt` answers 404, no ad.

## What to do in AdSense, in order

1. Sign up for AdSense with the site address of the hub. Copy the Publisher ID (`ca-pub-...`).
2. Set `NEXT_PUBLIC_ADSENSE_PUB_ID` on the hub project and redeploy. Check: view source of the home page of the hub and find `<meta name="google-adsense-account" content="ca-pub-...">`, and open `/ads.txt`: one line, `google.com, pub-..., DIRECT, f08c47fec0942fa0`.
3. In AdSense, Sites: add the hub domain, choose the meta tag method (or ads.txt) and ask for the review. The site must be open to the public and not behind the private launch gate while Google crawls it.
4. Wait for the approval. Nothing else is needed from the code.
5. In AdSense, create the rewarded ad. Two options, both go through the same button:
   - the rewarded ad unit of AdSense (beta), if your account has it, or
   - H5 Games ads (the Ad Placement API, `adBreak` of type reward), which the code uses today.
   The code asks Google for a rewarded ad and shows the button only when Google says one is available. Check in the AdSense console that the unit is enabled for the hub domain.
6. In AdSense, Privacy and messaging: create the consent message (European regulations, and the UK and Switzerland), with the TCF option on and the ad vendors listed. This is the ONE consent tool. Do not add any other cookie banner. Publish the message.
7. Check the three names the code could not confirm against your console (listed in `UNCONFIRMED_FOR_OWNER` of `lib/cards/ads.ts`): the attribute that marks a request as for a user under the age of consent, the test-mode attribute, and the consent script address.
8. Try one ad with test mode (`NEXT_PUBLIC_CARDS_ADS_TEST=1` stays set for the whole trial), with an ordinary player account that you create yourself on the site. Do NOT use an admin account (listed in `ADMIN_USER_IDS`) or a Team account: the site shows them no ad at all (no banner, no button) and the ticket route refuses them, so the trial would show nothing. Branch previews are off since 2026-12-07 (owner decision VERCEL-BUDGET, `docs/o1/OWNER-VERCEL-BUDGET.md`): run the trial on a preview started by the project's Deploy Hook, or after the merge with `NET_CARDS_ADS` still off until the check. Then set `NET_CARDS_ADS=1` and `NEXT_PUBLIC_NET_CARDS_ADS=1`, redeploy, and try one ad with that same ordinary account: press the button, read the screen, press Watch, wait, check the 50 shards arrived (the Shards chip and the wallet show 50 kept shards, and no pack was added).
9. Remove `NEXT_PUBLIC_CARDS_ADS_TEST`.

No ad for an admin and none for a Team account, anywhere: `readAdsContext` answers `enabled: false` for any listed admin, second factor or not (owner decision of 2026-12-08: an admin's click on an ad is an invalid click; `lib/cards/ads-exclude.ts` reads the admin list for that one answer, which `admin-lock.static.test.ts` allows and pins), and for an active Team account (so the binder banner and the rewarded button are not drawn), and the ad ticket route answers `disabled` (409) to an admin. A Team account is stopped before that by the cards API guard (403 `editorial_account`, not 409: accepted by the owner on 2026-12-08, no ad either way).

Until step 4 is done, leave both ad switches off. With them off: no ad script, no consent script, no button, no banner, and the ticket and claim routes answer 404.

## How an ad gives 50 shards

AdSense gives no server callback on the web, so the server cannot see the ad. It does this instead:

1. The player presses "Watch an ad". This opens a screen: "Watch an ad, get 50 shards", "That's one pack. Shards from ads open packs, and the cards in those packs stay with you.", the line "2 of 3 ads left today", and a link to the odds of a pack (`/kpopcards/odds`). Nothing starts. "Not now" closes it.
2. The player presses "Watch the ad". The server issues a ticket (`POST /api/cards/ad/ticket`): a random single-use id, bound to the player, held in `cards_ad_tickets`. It refuses (limit) when the player already got the day's ads, so no ad is shown for nothing.
3. Google plays the ad. Only Google's `adViewed` event calls the claim (`POST /api/cards/ad/claim`). A dismissed ad, an error, a click, any other status calls nothing.
4. The server accepts the claim once only: the ticket must be the caller's own, at least `CARDS_AD_MIN_SECONDS` old (else answer `too_soon`, nothing spent), under 2 hours old, not used before, and within `CARDS_AD_REWARDS_PER_DAY` (else `CARDS_AD_PACKS_PER_DAY`) for the Paris day. The reward is 50 kept shards in the wallet, with no pack added to the stack (`cards_ad_shards_grant` of file 127; the amount is the SQL constant `cards_ad_reward()`, shown by `KC.AD_SHARDS`). A retry gets the first answer, never a second reward. With `CARDS_AD_REWARD=pack` the routes call the pack grant of file 121 instead.

Honest limit: the server cannot prove the ad played, only that a ticket was asked for, waited for and not reused. A player who skips the ad in the browser can still claim the shards after the delay, up to the daily cap. A signed callback closes this: AppLixir has one, and its path (`/api/cards/ad/ssv`, `NET_CARDS_AD_PACKS`) is kept, off. Say so if you want to move to it.

The older 25-shard ad (`POST /api/cards/ad/grant`) is retired: the route answers 404 whatever the flags, because it granted on the browser's word. The SQL function `cards_ad_grant` stays in the database, unused.

## Google's rules and where each is proved

All in `src/lib/cards/ads-rules.test.ts` (one test group per rule), plus `claim.routes.test.ts` for the server.

| Rule | How it is respected |
|---|---|
| Only official rewarded formats, never a reward for a normal ad or a click | The code only asks for `type: 'reward'`. Only `adViewed` claims. The banner and the consent code have no route to a reward |
| The player chooses to watch | The screen before every ad, with the link to the odds. One yes is good for one ad |
| Never an automatic start | Probing for an ad shows nothing and asks for no ticket; the ad starts only from the Watch button of the screen |
| Shards, packs and cards won by an ad are not tradeable or transferable | Kept shards open packs only (never a craft), and the cards of a pack opened with them are kept copies. There is nothing to block: the repo has no trade, gift or transfer. Friends are codes, wish lists and a ranking. A test fails if a route or a SQL function named for a trade, gift or transfer appears, or one that takes a second player |
| No incentive outside the game | A test fails on any copy that asks to watch or click ads to support the site. The ad is offered on the Cards pages only |

## Consent and age

- One consent tool: Google's (TCF, certified message of AdSense, script from Funding Choices). A test fails if another cookie or consent vendor appears in the code. The Google message loads on every visit of an ad-enabled page; you choose in AdSense who sees it. In the EEA, the UK, Switzerland and when the country is unknown, no ad request goes out before the message has an answer.
- Personalised ads only with consent: a request is personalised only when the message says yes to purposes 1, 3 and 4. In every other case (no answer, a refusal, a partial answer, a country with no message) the request is non personalised. This costs some revenue outside Europe and is the rule you asked for.
- No general teen or child tagging. The old rule (every US and unknown-country visitor tagged child-directed) is gone.
- A player the site KNOWS to be under 18 is tagged under age and never personalised. WHAT THE SITE KNOWS: nothing. There is no birth date, no age question at sign-up and no age range in the profile or the passport (the terms ask for 15 or older and a parent's yes under 18, as a promise, not a field). So today nobody is a known minor and nobody is tagged. The code is ready (`isKnownMinor`, `knownMinor` on the ads context, the tag, the non personalised mode); `playerKnownMinor` in `lib/cards/ads-server.ts` returns false until an age exists. A test fails if a birth or age column is ever added to the profile, to remind whoever adds it to wire this. Because no age is known, tell AdSense honestly in the account that the site is general audience, and keep the consent message and the non personalised default as the protection.
- The privacy page (lane LEGAL) says the same: Google AdSense, the TCF message, personalised only with consent, never for a known minor.

## One database change: file 127

One ad gives 50 shards (ADS-READY-1). The claim and the signed callback call `cards_ad_shards_grant` of `docs/pending-migrations/cards/127-trade-provenance.sql` (it reuses `cards_ad_tickets` and the transaction id `web:<ticket>`). Apply 127 BEFORE the merge and before the ad switches go on (backup first, then the Verify lines of the file): with 127 missing the claim route answers a server error and nothing is granted. Run it AFTER `docs/pending-migrations/multisite/launch/L41-l1-cards-craft-cost.sql` and `docs/pending-migrations/cards/128-admin-stats.sql`: a guard at the head of 127 stops it with a clear message, changing nothing, if either is missing. File 121 stays in the database: it is the `CARDS_AD_REWARD=pack` lever.
