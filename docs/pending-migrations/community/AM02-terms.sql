-- AM02-terms.sql (AUTOMOD-1, lane CMA): the term lists of AUTOMOD-1 in cm_filter_terms
--
-- GENERATED from DEFAULT_FILTER_ROWS (apps/quiz/src/lib/community/filters/defaults.ts) by apps/quiz/src/lib/community/sql/am02-seed.ts. Do not edit by hand:
--         AM02_WRITE=1 ./node_modules/.bin/vitest run src/lib/community/sql/am02.test.ts < /dev/null   (from apps/quiz)
--         writes this file and AM02-terms.rollback.sql; the test am02.test.ts fails when the committed files differ from the generator.
--
-- What:   brings cm_filter_terms to the rows of DEFAULT_FILTER_ROWS (241 rows: 241 on, 0 shadow, 0 off), against the 238 starter rows of C04: inserts what is new,
--         updates what changed (lang, action, near_name, mode, note), deletes what was removed from the lists. Terms are in the form cm_filter_upsert stores (NFKC, lower
--         case, single spaces), languages in lower case. The rows born in AUTOMOD-1 are shadow: they are logged as "would have" and change nothing until the owner sets
--         their mode to on (cm_filter_terms.mode).
-- Owned:  only a row with no author (created_by is null) is ever updated or deleted, so a row the owner added or edited in the console (cm_filter_upsert records the author)
--         is never touched, and a row of the same term and category that the owner owns makes the seed row of that pair a no-op. A row is deleted only when it is one this
--         file or C04 put there: C04's starter list, or the list recorded in cm_automod_settings under am02_terms_seed by the previous run of this file.
-- Why:    docs/challenge/2026-12-13/automod (listes/regles.md), plan 9.2. The abuse rows (category abuse) are in this table too: the engine reads them next to
--         verse_banned_terms.
-- Rows:   inserts, updates and deletes rows of cm_filter_terms with no author; writes one cm_automod_settings row (am02_terms_seed: the rows and the keys this run seeded).
-- Needs:  AM01 (cm_filter_terms.mode, the four new categories, cm_automod_settings). The checks AM01 added NOT VALID do not need to be validated first.
-- WHEN:   apply by the owner after AM01 and AM01v, outside 23:50 to 00:30 UTC, then the Verify lines. A second run changes nothing.
-- Verify: select count(*) filter (where mode = 'on'), count(*) filter (where mode = 'shadow'), count(*) filter (where mode = 'off') from public.cm_filter_terms where created_by is null;   expect 241, 0, 0
-- Verify: select string_agg(category || ' ' || n, ', ' order by category) from (select category, count(*) n from public.cm_filter_terms where created_by is null group by category) q;   expect contact 36, private_life 74, sasaeng 45, self_harm 45, sexual_idol 34, spam 7
-- Verify: select value ->> 'rows' from public.cm_automod_settings where key = 'am02_terms_seed';   expect 241
-- Verify: select count(*) from public.cm_filter_terms where lang <> lower(lang) or term <> lower(term);   expect 0
-- Undo:   AM02-terms.rollback.sql (puts the 238 C04 starter rows back and removes what this file added; refused to touch anything the owner owns)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $am02$
declare
  v_rows jsonb := $j$[
{"term":"smut","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"nsfw","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"x reader","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"xreader","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"lemon","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"thirst","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"thirsty","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"18+","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"r18","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"r-18","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"horny","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"nude","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"nudes","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"naked","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"sex","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"sexual","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"erotic","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"sex tape","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"sexually","lang":"en","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"sexe","lang":"fr","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"nue","lang":"fr","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"à poil","lang":"fr","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"sexo","lang":"es","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"desnudo","lang":"es","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"desnuda","lang":"es","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"telanjang","lang":"id","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"seks","lang":"id","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"pelado","lang":"pt","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"pelada","lang":"pt","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"야동","lang":"ko","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"섹스","lang":"ko","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"야설","lang":"ko","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"19금","lang":"ko","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"벗은","lang":"ko","category":"sexual_idol","action":"block","near_name":true,"mode":"on","note":null},
{"term":"dating","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"girlfriend","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"boyfriend","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"dispatch","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"rumour","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"rumor","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"rumours","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"rumors","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"scandal","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"pregnant","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"pregnancy","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"hospital","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"surgery","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"rehab","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"divorce","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"divorced","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"married","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"wife","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"husband","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"ex girlfriend","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"ex boyfriend","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"sibling","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"siblings","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"brother","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"sister","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"mother","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"father","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"mom","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"dad","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"parents","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"secret relationship","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"cheating","lang":"en","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"sortir avec","lang":"fr","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"sort avec","lang":"fr","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"sortent ensemble","lang":"fr","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"en couple","lang":"fr","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"copine","lang":"fr","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"copain","lang":"fr","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"petite amie","lang":"fr","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"petit ami","lang":"fr","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"rumeur","lang":"fr","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"enceinte","lang":"fr","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"hopital","lang":"fr","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"chirurgie","lang":"fr","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"mariage","lang":"fr","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"scandale","lang":"fr","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"novia","lang":"es","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"novio","lang":"es","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"embarazada","lang":"es","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"cirugia","lang":"es","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"divorcio","lang":"es","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"escandalo","lang":"es","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"saliendo con","lang":"es","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"pacaran","lang":"id","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"pacar","lang":"id","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"hamil","lang":"id","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"skandal","lang":"id","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"rumah sakit","lang":"id","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"cerai","lang":"id","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"operasi","lang":"id","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"namorada","lang":"pt","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"namorado","lang":"pt","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"gravida","lang":"pt","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"열애","lang":"ko","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"열애설","lang":"ko","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"임신","lang":"ko","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"결혼","lang":"ko","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"이혼","lang":"ko","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"병원","lang":"ko","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"스캔들","lang":"ko","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"사귀","lang":"ko","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"사귄다","lang":"ko","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"여친","lang":"ko","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"남친","lang":"ko","category":"private_life","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"sasaeng","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"sasaengs","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"flight","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"flights","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"airport","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"hotel","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"address","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"lives in","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"dorm","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"dorms","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"dormitory","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"apartment","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"license plate","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"licence plate","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"plate number","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"private number","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"kakao id","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"where is","lang":"en","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"aeroport","lang":"fr","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"adresse","lang":"fr","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"habite a","lang":"fr","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"immeuble","lang":"fr","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"aeropuerto","lang":"es","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"direccion","lang":"es","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"vive en","lang":"es","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"vuelo","lang":"es","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"donde esta","lang":"es","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"bandara","lang":"id","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"alamat","lang":"id","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"penerbangan","lang":"id","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"tinggal di","lang":"id","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"aeroporto","lang":"pt","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"endereco","lang":"pt","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"mora em","lang":"pt","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"voo","lang":"pt","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"사생","lang":"ko","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"사생팬","lang":"ko","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"공항","lang":"ko","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"숙소","lang":"ko","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"호텔","lang":"ko","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"주소","lang":"ko","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"집 주소","lang":"ko","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"출국","lang":"ko","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"입국","lang":"ko","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"항공편","lang":"ko","category":"sasaeng","action":"hold","near_name":true,"mode":"on","note":null},
{"term":"discord.gg","lang":"en","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"t.me","lang":"en","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"wa.me","lang":"en","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"dm me","lang":"en","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"add me","lang":"en","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"my insta","lang":"en","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"my snap","lang":"en","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"my tiktok","lang":"en","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"my telegram","lang":"en","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"kakao id","lang":"en","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"whatsapp me","lang":"en","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"text me","lang":"en","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"ajoute moi","lang":"fr","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"mp moi","lang":"fr","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"envoie moi un mp","lang":"fr","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"mon insta","lang":"fr","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"mon snap","lang":"fr","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"agregame","lang":"es","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"escribeme al privado","lang":"es","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"mi insta","lang":"es","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"pasame tu insta","lang":"es","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"dm aku","lang":"id","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"japri","lang":"id","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"chat pribadi","lang":"id","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"wa aku","lang":"id","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"me chama no privado","lang":"pt","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"me adiciona","lang":"pt","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"meu insta","lang":"pt","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"카톡","lang":"ko","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"카카오톡 아이디","lang":"ko","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"오픈채팅","lang":"ko","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"오픈카톡","lang":"ko","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"인스타 아이디","lang":"ko","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"인스타 맞팔","lang":"ko","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"디엠 주세요","lang":"ko","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"디엠 줘","lang":"ko","category":"contact","action":"block","near_name":false,"mode":"on","note":null},
{"term":"kill myself","lang":"en","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"suicide","lang":"en","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"suicidal","lang":"en","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"want to die","lang":"en","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"wanna die","lang":"en","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"self harm","lang":"en","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"selfharm","lang":"en","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"self-harm","lang":"en","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"end my life","lang":"en","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"end it all","lang":"en","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"cut myself","lang":"en","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"hurt myself","lang":"en","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"do not want to live","lang":"en","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"dont want to live","lang":"en","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"kms","lang":"en","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"me suicider","lang":"fr","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"je veux mourir","lang":"fr","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"envie de mourir","lang":"fr","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"me tuer","lang":"fr","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"me faire du mal","lang":"fr","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"me scarifier","lang":"fr","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"quiero morir","lang":"es","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"quiero morirme","lang":"es","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"suicidarme","lang":"es","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"matarme","lang":"es","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"suicidio","lang":"es","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"hacerme dano","lang":"es","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"bunuh diri","lang":"id","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"ingin mati","lang":"id","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"pengen mati","lang":"id","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"mau mati","lang":"id","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"menyakiti diri","lang":"id","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"quero morrer","lang":"pt","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"me matar","lang":"pt","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"me machucar","lang":"pt","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"자살","lang":"ko","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"자해","lang":"ko","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"죽고 싶어","lang":"ko","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"죽고 싶다","lang":"ko","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"죽고싶어","lang":"ko","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"죽고싶다","lang":"ko","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"죽고 싶어요","lang":"ko","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"죽고싶어요","lang":"ko","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"자살하고","lang":"ko","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"목숨을 끊","lang":"ko","category":"self_harm","action":"care","near_name":false,"mode":"on","note":null},
{"term":"follow for follow","lang":"en","category":"spam","action":"block","near_name":false,"mode":"on","note":null},
{"term":"f4f","lang":"en","category":"spam","action":"block","near_name":false,"mode":"on","note":null},
{"term":"sub4sub","lang":"en","category":"spam","action":"block","near_name":false,"mode":"on","note":null},
{"term":"sub for sub","lang":"en","category":"spam","action":"block","near_name":false,"mode":"on","note":null},
{"term":"free followers","lang":"en","category":"spam","action":"block","near_name":false,"mode":"on","note":null},
{"term":"click my profile","lang":"en","category":"spam","action":"block","near_name":false,"mode":"on","note":null},
{"term":"follow back ya","lang":"id","category":"spam","action":"block","near_name":false,"mode":"on","note":null}
]$j$::jsonb;
  v_keys jsonb := $j$[["smut","sexual_idol"],["nsfw","sexual_idol"],["x reader","sexual_idol"],["xreader","sexual_idol"],["lemon","sexual_idol"],["thirst","sexual_idol"],["thirsty","sexual_idol"],["18+","sexual_idol"],["r18","sexual_idol"],["r-18","sexual_idol"],["horny","sexual_idol"],["nude","sexual_idol"],["nudes","sexual_idol"],["naked","sexual_idol"],["sex","sexual_idol"],["sexual","sexual_idol"],["erotic","sexual_idol"],["sex tape","sexual_idol"],["sexually","sexual_idol"],["sexe","sexual_idol"],["nue","sexual_idol"],["à poil","sexual_idol"],["sexo","sexual_idol"],["desnudo","sexual_idol"],["desnuda","sexual_idol"],["telanjang","sexual_idol"],["seks","sexual_idol"],["pelado","sexual_idol"],["pelada","sexual_idol"],["야동","sexual_idol"],["섹스","sexual_idol"],["야설","sexual_idol"],["19금","sexual_idol"],["벗은","sexual_idol"],["dating","private_life"],["girlfriend","private_life"],["boyfriend","private_life"],["dispatch","private_life"],["rumour","private_life"],["rumor","private_life"],["rumours","private_life"],["rumors","private_life"],["scandal","private_life"],["pregnant","private_life"],["pregnancy","private_life"],["hospital","private_life"],["surgery","private_life"],["rehab","private_life"],["divorce","private_life"],["divorced","private_life"],["married","private_life"],["wife","private_life"],["husband","private_life"],["ex girlfriend","private_life"],["ex boyfriend","private_life"],["sibling","private_life"],["siblings","private_life"],["brother","private_life"],["sister","private_life"],["mother","private_life"],["father","private_life"],["mom","private_life"],["dad","private_life"],["parents","private_life"],["secret relationship","private_life"],["cheating","private_life"],["sortir avec","private_life"],["sort avec","private_life"],["sortent ensemble","private_life"],["en couple","private_life"],["copine","private_life"],["copain","private_life"],["petite amie","private_life"],["petit ami","private_life"],["rumeur","private_life"],["enceinte","private_life"],["hopital","private_life"],["chirurgie","private_life"],["mariage","private_life"],["scandale","private_life"],["novia","private_life"],["novio","private_life"],["embarazada","private_life"],["cirugia","private_life"],["divorcio","private_life"],["escandalo","private_life"],["saliendo con","private_life"],["pacaran","private_life"],["pacar","private_life"],["hamil","private_life"],["skandal","private_life"],["rumah sakit","private_life"],["cerai","private_life"],["operasi","private_life"],["namorada","private_life"],["namorado","private_life"],["gravida","private_life"],["열애","private_life"],["열애설","private_life"],["임신","private_life"],["결혼","private_life"],["이혼","private_life"],["병원","private_life"],["스캔들","private_life"],["사귀","private_life"],["사귄다","private_life"],["여친","private_life"],["남친","private_life"],["sasaeng","sasaeng"],["sasaengs","sasaeng"],["flight","sasaeng"],["flights","sasaeng"],["airport","sasaeng"],["hotel","sasaeng"],["address","sasaeng"],["lives in","sasaeng"],["dorm","sasaeng"],["dorms","sasaeng"],["dormitory","sasaeng"],["apartment","sasaeng"],["license plate","sasaeng"],["licence plate","sasaeng"],["plate number","sasaeng"],["private number","sasaeng"],["kakao id","sasaeng"],["where is","sasaeng"],["aeroport","sasaeng"],["adresse","sasaeng"],["habite a","sasaeng"],["immeuble","sasaeng"],["aeropuerto","sasaeng"],["direccion","sasaeng"],["vive en","sasaeng"],["vuelo","sasaeng"],["donde esta","sasaeng"],["bandara","sasaeng"],["alamat","sasaeng"],["penerbangan","sasaeng"],["tinggal di","sasaeng"],["aeroporto","sasaeng"],["endereco","sasaeng"],["mora em","sasaeng"],["voo","sasaeng"],["사생","sasaeng"],["사생팬","sasaeng"],["공항","sasaeng"],["숙소","sasaeng"],["호텔","sasaeng"],["주소","sasaeng"],["집 주소","sasaeng"],["출국","sasaeng"],["입국","sasaeng"],["항공편","sasaeng"],["discord.gg","contact"],["t.me","contact"],["wa.me","contact"],["dm me","contact"],["add me","contact"],["my insta","contact"],["my snap","contact"],["my tiktok","contact"],["my telegram","contact"],["kakao id","contact"],["whatsapp me","contact"],["text me","contact"],["ajoute moi","contact"],["mp moi","contact"],["envoie moi un mp","contact"],["mon insta","contact"],["mon snap","contact"],["agregame","contact"],["escribeme al privado","contact"],["mi insta","contact"],["pasame tu insta","contact"],["dm aku","contact"],["japri","contact"],["chat pribadi","contact"],["wa aku","contact"],["me chama no privado","contact"],["me adiciona","contact"],["meu insta","contact"],["카톡","contact"],["카카오톡 아이디","contact"],["오픈채팅","contact"],["오픈카톡","contact"],["인스타 아이디","contact"],["인스타 맞팔","contact"],["디엠 주세요","contact"],["디엠 줘","contact"],["kill myself","self_harm"],["suicide","self_harm"],["suicidal","self_harm"],["want to die","self_harm"],["wanna die","self_harm"],["self harm","self_harm"],["selfharm","self_harm"],["self-harm","self_harm"],["end my life","self_harm"],["end it all","self_harm"],["cut myself","self_harm"],["hurt myself","self_harm"],["do not want to live","self_harm"],["dont want to live","self_harm"],["kms","self_harm"],["me suicider","self_harm"],["je veux mourir","self_harm"],["envie de mourir","self_harm"],["me tuer","self_harm"],["me faire du mal","self_harm"],["me scarifier","self_harm"],["quiero morir","self_harm"],["quiero morirme","self_harm"],["suicidarme","self_harm"],["matarme","self_harm"],["suicidio","self_harm"],["hacerme dano","self_harm"],["bunuh diri","self_harm"],["ingin mati","self_harm"],["pengen mati","self_harm"],["mau mati","self_harm"],["menyakiti diri","self_harm"],["quero morrer","self_harm"],["me matar","self_harm"],["me machucar","self_harm"],["자살","self_harm"],["자해","self_harm"],["죽고 싶어","self_harm"],["죽고 싶다","self_harm"],["죽고싶어","self_harm"],["죽고싶다","self_harm"],["죽고 싶어요","self_harm"],["죽고싶어요","self_harm"],["자살하고","self_harm"],["목숨을 끊","self_harm"],["follow for follow","spam"],["f4f","spam"],["sub4sub","spam"],["sub for sub","spam"],["free followers","spam"],["click my profile","spam"],["follow back ya","spam"]]$j$::jsonb;
  v_starter jsonb := $j$[["smut","sexual_idol"],["nsfw","sexual_idol"],["x reader","sexual_idol"],["xreader","sexual_idol"],["lemon","sexual_idol"],["thirst","sexual_idol"],["thirsty","sexual_idol"],["18+","sexual_idol"],["r18","sexual_idol"],["r-18","sexual_idol"],["horny","sexual_idol"],["nude","sexual_idol"],["nudes","sexual_idol"],["naked","sexual_idol"],["sex","sexual_idol"],["sexual","sexual_idol"],["erotic","sexual_idol"],["sex tape","sexual_idol"],["sexually","sexual_idol"],["sexe","sexual_idol"],["nue","sexual_idol"],["à poil","sexual_idol"],["sexo","sexual_idol"],["desnudo","sexual_idol"],["desnuda","sexual_idol"],["telanjang","sexual_idol"],["seks","sexual_idol"],["pelado","sexual_idol"],["pelada","sexual_idol"],["야동","sexual_idol"],["섹스","sexual_idol"],["야설","sexual_idol"],["19금","sexual_idol"],["벗은","sexual_idol"],["dating","private_life"],["girlfriend","private_life"],["boyfriend","private_life"],["dispatch","private_life"],["rumour","private_life"],["rumor","private_life"],["rumours","private_life"],["rumors","private_life"],["scandal","private_life"],["pregnant","private_life"],["pregnancy","private_life"],["hospital","private_life"],["surgery","private_life"],["rehab","private_life"],["divorce","private_life"],["divorced","private_life"],["married","private_life"],["wife","private_life"],["husband","private_life"],["ex girlfriend","private_life"],["ex boyfriend","private_life"],["sibling","private_life"],["siblings","private_life"],["brother","private_life"],["sister","private_life"],["mother","private_life"],["father","private_life"],["mom","private_life"],["dad","private_life"],["parents","private_life"],["secret relationship","private_life"],["cheating","private_life"],["sortir avec","private_life"],["copine","private_life"],["copain","private_life"],["petite amie","private_life"],["petit ami","private_life"],["rumeur","private_life"],["enceinte","private_life"],["hopital","private_life"],["chirurgie","private_life"],["mariage","private_life"],["scandale","private_life"],["novia","private_life"],["novio","private_life"],["embarazada","private_life"],["cirugia","private_life"],["divorcio","private_life"],["escandalo","private_life"],["saliendo con","private_life"],["pacaran","private_life"],["pacar","private_life"],["hamil","private_life"],["skandal","private_life"],["rumah sakit","private_life"],["cerai","private_life"],["operasi","private_life"],["namorada","private_life"],["namorado","private_life"],["gravida","private_life"],["열애","private_life"],["열애설","private_life"],["임신","private_life"],["결혼","private_life"],["이혼","private_life"],["병원","private_life"],["스캔들","private_life"],["사귀","private_life"],["사귄다","private_life"],["여친","private_life"],["남친","private_life"],["sasaeng","sasaeng"],["sasaengs","sasaeng"],["flight","sasaeng"],["flights","sasaeng"],["airport","sasaeng"],["hotel","sasaeng"],["address","sasaeng"],["lives in","sasaeng"],["dorm","sasaeng"],["dorms","sasaeng"],["dormitory","sasaeng"],["apartment","sasaeng"],["license plate","sasaeng"],["licence plate","sasaeng"],["plate number","sasaeng"],["private number","sasaeng"],["kakao id","sasaeng"],["where is","sasaeng"],["aeroport","sasaeng"],["adresse","sasaeng"],["habite a","sasaeng"],["immeuble","sasaeng"],["aeropuerto","sasaeng"],["direccion","sasaeng"],["vive en","sasaeng"],["vuelo","sasaeng"],["donde esta","sasaeng"],["bandara","sasaeng"],["alamat","sasaeng"],["penerbangan","sasaeng"],["tinggal di","sasaeng"],["aeroporto","sasaeng"],["endereco","sasaeng"],["mora em","sasaeng"],["voo","sasaeng"],["사생","sasaeng"],["사생팬","sasaeng"],["공항","sasaeng"],["숙소","sasaeng"],["호텔","sasaeng"],["주소","sasaeng"],["집 주소","sasaeng"],["출국","sasaeng"],["입국","sasaeng"],["항공편","sasaeng"],["discord.gg","contact"],["t.me","contact"],["wa.me","contact"],["dm me","contact"],["add me","contact"],["my insta","contact"],["my snap","contact"],["my tiktok","contact"],["my telegram","contact"],["kakao id","contact"],["whatsapp me","contact"],["text me","contact"],["ajoute moi","contact"],["mp moi","contact"],["envoie moi un mp","contact"],["mon insta","contact"],["mon snap","contact"],["agregame","contact"],["escribeme al privado","contact"],["mi insta","contact"],["pasame tu insta","contact"],["dm aku","contact"],["japri","contact"],["chat pribadi","contact"],["wa aku","contact"],["me chama no privado","contact"],["me adiciona","contact"],["meu insta","contact"],["카톡","contact"],["카카오톡 아이디","contact"],["오픈채팅","contact"],["오픈카톡","contact"],["인스타 아이디","contact"],["인스타 맞팔","contact"],["디엠 주세요","contact"],["디엠 줘","contact"],["kill myself","self_harm"],["suicide","self_harm"],["suicidal","self_harm"],["want to die","self_harm"],["wanna die","self_harm"],["self harm","self_harm"],["selfharm","self_harm"],["self-harm","self_harm"],["end my life","self_harm"],["end it all","self_harm"],["cut myself","self_harm"],["hurt myself","self_harm"],["do not want to live","self_harm"],["dont want to live","self_harm"],["kms","self_harm"],["me suicider","self_harm"],["je veux mourir","self_harm"],["envie de mourir","self_harm"],["me tuer","self_harm"],["me faire du mal","self_harm"],["me scarifier","self_harm"],["quiero morir","self_harm"],["quiero morirme","self_harm"],["suicidarme","self_harm"],["matarme","self_harm"],["suicidio","self_harm"],["hacerme dano","self_harm"],["bunuh diri","self_harm"],["ingin mati","self_harm"],["pengen mati","self_harm"],["mau mati","self_harm"],["menyakiti diri","self_harm"],["quero morrer","self_harm"],["me matar","self_harm"],["me machucar","self_harm"],["자살","self_harm"],["자해","self_harm"],["죽고 싶어","self_harm"],["죽고 싶다","self_harm"],["죽고싶어","self_harm"],["죽고싶다","self_harm"],["죽고 싶어요","self_harm"],["죽고싶어요","self_harm"],["자살하고","self_harm"],["목숨을 끊","self_harm"],["follow for follow","spam"],["f4f","spam"],["sub4sub","spam"],["sub for sub","spam"],["free followers","spam"],["click my profile","spam"],["follow back ya","spam"]]$j$::jsonb;
  v_old jsonb; v_ins int; v_upd int; v_del int;
begin
  perform set_config('lock_timeout', '5s', true);

  -- Preconditions.
  if to_regclass('public.cm_filter_terms') is null or to_regclass('public.cm_automod_settings') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cm_filter_terms' and column_name = 'mode') then
    raise exception 'AM02: AM01 is not applied (cm_filter_terms.mode or cm_automod_settings is missing)';
  end if;
  if pg_get_constraintdef((select c.oid from pg_constraint c where c.conname = 'cm_filter_terms_category_check' and c.conrelid = 'public.cm_filter_terms'::regclass)) not like '%''rumour''%' then
    raise exception 'AM02: cm_filter_terms_category_check does not accept the new categories (AM01 is not applied)';
  end if;

  -- The rows a previous run of this file seeded (none the first time).
  select coalesce(value -> 'keys', '[]'::jsonb) into v_old from public.cm_automod_settings where key = 'am02_terms_seed';
  v_old := coalesce(v_old, '[]'::jsonb);

  -- Deleted: a row with no author, put there by C04 (its 238 starter keys) or by the previous run, that the lists no longer hold.
  with new_keys as (select k ->> 0 as term, k ->> 1 as category from jsonb_array_elements(v_keys) k),
       seeded as (select k ->> 0 as term, k ->> 1 as category from jsonb_array_elements(v_starter || v_old) k)
  delete from public.cm_filter_terms t
   where t.created_by is null
     and exists (select 1 from seeded s where s.term = t.term and s.category = t.category)
     and not exists (select 1 from new_keys n where n.term = t.term and n.category = t.category);
  get diagnostics v_del = row_count;

  -- New and changed: an owned row (created_by not null) is never changed.
  insert into public.cm_filter_terms (term, lang, category, action, near_name, mode, note)
  select x.term, x.lang, x.category, x.action, x.near_name, x.mode, x.note
    from jsonb_to_recordset(v_rows) as x(term text, lang text, category text, action text, near_name boolean, mode text, note text)
  on conflict (term, category) do update
     set lang = excluded.lang, action = excluded.action, near_name = excluded.near_name, mode = excluded.mode, note = excluded.note
   where public.cm_filter_terms.created_by is null
     and (public.cm_filter_terms.lang, public.cm_filter_terms.action, public.cm_filter_terms.near_name, public.cm_filter_terms.mode, public.cm_filter_terms.note)
         is distinct from (excluded.lang, excluded.action, excluded.near_name, excluded.mode, excluded.note);
  get diagnostics v_ins = row_count;

  insert into public.cm_automod_settings (key, value, updated_at) values ('am02_terms_seed', jsonb_build_object('rows', jsonb_array_length(v_rows), 'keys', v_keys), now())
  on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at where public.cm_automod_settings.value is distinct from excluded.value;

  raise notice 'AM02: % rows inserted or updated, % deleted', v_ins, v_del;

  -- Self-check: every seed row is in the table as the lists say, unless the owner owns that term and category.
  if exists (select 1 from jsonb_to_recordset(v_rows) as x(term text, lang text, category text, action text, near_name boolean, mode text, note text)
              where not exists (select 1 from public.cm_filter_terms t where t.term = x.term and t.category = x.category
                                   and (t.created_by is not null
                                        or (t.lang, t.action, t.near_name, t.mode, t.note) is not distinct from (x.lang, x.action, x.near_name, x.mode, x.note)))) then
    raise exception 'AM02 self-check: a seed row is missing or differs';
  end if;
end $am02$;
