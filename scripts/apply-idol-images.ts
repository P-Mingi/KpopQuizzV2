import { createClient } from '@supabase/supabase-js';
import * as fs from 'fs';

// NETLINKS-1 (run O1, review fix): this script writes /idols/<file> photo paths with the service key, and public/idols is gone
// (SEO-2A A7-04). It stops here, before any read or write, until the owner lifts this guard.
console.error('apply-idol-images.ts is disabled: it writes /idols/ photo paths, which no longer exist (NETLINKS-1). Nothing was read or written.');
process.exit(1);

// Load env
const envContent = fs.readFileSync('.env.local', 'utf-8');
for (const line of envContent.split('\n')) {
  const t = line.trim();
  if (!t || t.startsWith('#')) continue;
  const i = t.indexOf('=');
  if (i > 0 && !process.env[t.slice(0, i)]) process.env[t.slice(0, i)] = t.slice(i + 1);
}

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

// ============================================================
// Idol name -> image path mapping
// Key: "IdolName|GroupContext" (group context helps disambiguate)
// ============================================================

const IDOL_IMAGE_MAP: Record<string, string> = {
  // BTS
  'RM|BTS': '/idols/RM BTS.jpg',
  'Jin|BTS': '/idols/Jin BTS.jpg',
  'Suga|BTS': '/idols/Suga BTS.jpg',
  'J-Hope|BTS': '/idols/J-Hope BTS.jpg',
  'Jimin|BTS': '/idols/Jimin BTS.jpg',
  'V|BTS': '/idols/V BTS.jpg',
  'Jungkook|BTS': '/idols/Jungkook BTS.jpg',
  // BLACKPINK
  'Jisoo|BLACKPINK': '/idols/Jisoo BLACKPINK.jpg',
  'Jennie|BLACKPINK': '/idols/Jennie BLACKPINK.jpg',
  'Rose|BLACKPINK': '/idols/Rose BLACKPINK.jpg',
  'Lisa|BLACKPINK': '/idols/Lisa BLACKPINK.jpg',
  // TWICE
  'Nayeon|TWICE': '/idols/Nayeon Twice.jpg',
  'Jeongyeon|TWICE': '/idols/Jeongyeon Twice.jpg',
  'Momo|TWICE': '/idols/Momo Twice.jpg',
  'Sana|TWICE': '/idols/Sana Twice.jpg',
  'Jihyo|TWICE': '/idols/Jihyo Twice.jpg',
  'Mina|TWICE': '/idols/Mina Twice.jpg',
  'Dahyun|TWICE': '/idols/Dahyun TWICE.jpg',
  'Chaeyoung|TWICE': '/idols/Chaeyoung Twice.jpg',
  'Tzuyu|TWICE': '/idols/Tzuyu Twice.jpg',
  // Stray Kids
  'Bang Chan|SKZ': '/idols/Bang Chan STRYKIDS.jpg',
  'Lee Know|SKZ': '/idols/Lee Know STAYKIDS.jpg',
  'Changbin|SKZ': '/idols/Changbin STRAYKIDS.jpg',
  'Hyunjin|SKZ': '/idols/Hyunjin STRAYKIDS.jpg',
  'Han|SKZ': '/idols/Han STRAYKIDS.jpg',
  'Felix|SKZ': '/idols/Felix STRAYKIDS.jpg',
  'Seungmin|SKZ': '/idols/Seungmin STRAYKIDS.jpg',
  'I.N|SKZ': '/idols/I.N stray kids.jpg',
  // SEVENTEEN
  'S.Coups|SVT': '/idols/S.Coups SEVENTEEN.jpg',
  'Jeonghan|SVT': '/idols/Jeonghan SEVENTEEN.jpg',
  'Joshua|SVT': '/idols/Joshua SEVENTEEN.jpg',
  'Jun|SVT': '/idols/Jun SEVENTEEN.jpg',
  'Hoshi|SVT': '/idols/Hoshi SEVENTEEN.jpg',
  'Wonwoo|SVT': '/idols/Wonwoo SEVENTEEN.jpg',
  'Woozi|SVT': '/idols/Woozi SEVENTEEN.jpg',
  'DK|SVT': '/idols/DK SEVENTEEN.jpg',
  'Mingyu|SVT': '/idols/Mingyu SEVENTEEN.jpg',
  'The8|SVT': '/idols/The8 SEVENTEEN.jpg',
  'Seungkwan|SVT': '/idols/Seungkwan SEVENTEEN.jpg',
  'Vernon|SVT': '/idols/Vernon SEVENTEEN.jpg',
  'Dino|SVT': '/idols/Dino SEVENTEEN.jpg',
  // aespa
  'Karina|AESPA': '/idols/Karina AESPA.jpg',
  'Giselle|AESPA': '/idols/Giselle AESPA.jpg',
  'Winter|AESPA': '/idols/Winter AESPA.jpg',
  'Ningning|AESPA': '/idols/Ningning AESPA.jpg',
  // NewJeans
  'Minji|NJ': '/idols/Minji NEWJEANS.jpg',
  'Hanni|NJ': '/idols/Hanni NEWJEANS.jpg',
  'Danielle|NJ': '/idols/Danielle NEWJEANS.jpg',
  'Haerin|NJ': '/idols/Haerin NEWJEANS.jpg',
  'Hyein|NJ': '/idols/Hyein NEWJEANS.jpg',
  // IVE
  'Yujin|IVE': '/idols/Yujin IVE.jpg',
  'Gaeul|IVE': '/idols/Gaeul IVE.jpg',
  'Rei|IVE': '/idols/Rei IVE.jpg',
  'Wonyoung|IVE': '/idols/Wonyoung IVE.jpg',
  'Liz|IVE': '/idols/Liz IVE.jpg',
  'Leeseo|IVE': '/idols/Leeseo IVE.jpg',
  // LE SSERAFIM
  'Sakura|LSF': '/idols/Sakura LESSERAFIM.jpg',
  'Chaewon|LSF': '/idols/Chaewon LESSERAFIM.jpg',
  'Yunjin|LSF': '/idols/Yunjin LESSERAFIM.jpg',
  'Kazuha|LSF': '/idols/Kazuha LESSERAFIM.jpg',
  'Eunchae|LSF': '/idols/Eunchae LESSERAFIM.jpg',
  // EXO
  'Xiumin|EXO': '/idols/Xiumin EXO.jpg',
  'Suho|EXO': '/idols/Suho EXO.jpg',
  'Lay|EXO': '/idols/Lay EXO.jpg',
  'Baekhyun|EXO': '/idols/Baekhyun EXO.jpg',
  'Chen|EXO': '/idols/Chen EXO.jpg',
  'Chanyeol|EXO': '/idols/Chanyeol EXO.jpg',
  'D.O.|EXO': '/idols/D.O. EXO.jpg',
  'Kai|EXO': '/idols/Kai EXO.jpg',
  'Sehun|EXO': '/idols/Sehun EXO.jpg',
  // ENHYPEN
  'Heeseung|ENH': '/idols/Heeseung ENHYPEN.jpg',
  'Jay|ENH': '/idols/Jay ENHYPEN.jpg',
  'Jake|ENH': '/idols/Jake ENHYPEN.jpg',
  'Sunghoon|ENH': '/idols/Sunghoon ENHYPEN.jpg',
  'Sunoo|ENH': '/idols/Sunoo ENHYPEN.jpg',
  'Jungwon|ENH': '/idols/Jungwon ENHYPEN.jpg',
  'Ni-ki|ENH': '/idols/Ni-ki ENHYPEN.jpg',
  // TXT
  'Soobin|TXT': '/idols/Soobin TXT.jpg',
  'Yeonjun|TXT': '/idols/Yeonjun TXT.jpg',
  'Beomgyu|TXT': '/idols/Beomgyu TXT.jpg',
  'Taehyun|TXT': '/idols/Taehyun TXT.jpg',
  'Huening Kai|TXT': '/idols/Huening Kai TXT.jpg',
  // ATEEZ
  'Hongjoong|ATZ': '/idols/Hongjoong ATEEZ.jpg',
  'Seonghwa|ATZ': '/idols/Seonghwa ATEEZ.jpg',
  'Yunho|ATZ': '/idols/Yunho ATEEZ.jpg',
  'Yeosang|ATZ': '/idols/Yeosang ATEEZ.jpg',
  'San|ATZ': '/idols/San ATEEZ.jpg',
  'Mingi|ATZ': '/idols/Mingi ATEEZ.jpg',
  'Wooyoung|ATZ': '/idols/Wooyoung ATEEZ.jpg',
  'Jongho|ATZ': '/idols/Jongho ATEEZ.jpg',
  // Red Velvet
  'Irene|RV': '/idols/Irene REDVELVET.jpg',
  'Seulgi|RV': '/idols/Seulgi REDVELVET.jpg',
  'Wendy|RV': '/idols/Wendy REDVELVET.jpg',
  'Joy|RV': '/idols/Joy REDVELVET.jpg',
  'Yeri|RV': '/idols/Yeri REDVELVET.jpg',
  // ITZY
  'Yeji|ITZY': '/idols/Yeji ITZY.jpg',
  'Lia|ITZY': '/idols/Lia ITZY.jpg',
  'Ryujin|ITZY': '/idols/Ryujin ITZY.jpg',
  'Chaeryeong|ITZY': '/idols/Chaeryeong ITZY.jpg',
  'Yuna|ITZY': '/idols/Yuna ITZY.jpg',
  // (G)I-DLE
  'Miyeon|IDLE': '/idols/Miyeon G-idle.jpg',
  'Minnie|IDLE': '/idols/Minnie G-IDLE.jpg',
  'Soyeon|IDLE': '/idols/Soyeon G-IDLE.jpg',
  'Yuqi|IDLE': '/idols/Yuqi G-IDLE.jpg',
  'Shuhua|IDLE': '/idols/Shuhua G-IDLE.jpg',
  // NCT 127
  'Taeyong|NCT127': '/idols/Taeyong NCT 127.jpg',
  'Taeil|NCT127': '/idols/Taeil NCT 127.jpg',
  'Johnny|NCT127': '/idols/Johnny NCT 127.jpg',
  'Yuta|NCT127': '/idols/Yuta NCT 127.jpg',
  'Doyoung|NCT127': '/idols/Doyoung NCT 127.jpg',
  'Jaehyun|NCT127': '/idols/Jaehyun NCT 127.jpg',
  'Jungwoo|NCT127': '/idols/Jungwoo NCT 127.jpg',
  'Mark|NCT127': '/idols/Mark NCT 127.jpg',
  'Haechan|NCT127': '/idols/Haechan NCT 127.jpg',
  // NCT Dream
  'Mark|NCTD': '/idols/Mark NCT DREAM.jpg',
  'Renjun|NCTD': '/idols/Renjun NCT DREAM.jpg',
  'Jeno|NCTD': '/idols/Jeno NCT DREAM.jpg',
  'Haechan|NCTD': '/idols/Haechan NCT DREAL.jpg',
  'Jaemin|NCTD': '/idols/Jaemin NCT DREAM.jpg',
  'Chenle|NCTD': '/idols/Chenle NCT DREAM.jpg',
  'Jisung|NCTD': '/idols/Jisung NCT DREAM.jpg',
  // SHINee
  'Onew|SHINEE': '/idols/Onew SHINEE.jpg',
  'Key|SHINEE': '/idols/Key SHINee.jpg',
  'Minho|SHINEE': '/idols/Minho SHINee.jpg',
  'Taemin|SHINEE': '/idols/Taemin SHINee.jpg',
  // NMIXX
  'Lily|NMIXX': '/idols/Lily NMIXX.jpg',
  'Haewon|NMIXX': '/idols/Haewon NMIXX.jpg',
  'Sullyoon|NMIXX': '/idols/Sullyoon NMIXX.jpg',
  'Bae|NMIXX': '/idols/Bae NMIXX.jpg',
  'Jiwoo|NMIXX': '/idols/Jiwoo NMIXX.jpg',
  'Kyujin|NMIXX': '/idols/Kyujin NMIXX.jpg',
  // GOT7
  'JB|GOT7': '/idols/JB GOT7.jpg',
  'Mark|GOT7': '/idols/Mark GOT7.jpg',
  'Jackson|GOT7': '/idols/Jackson GOT7.jpg',
  'Jinyoung|GOT7': '/idols/Jinyoung GOT7.jpg',
  'Youngjae|GOT7': '/idols/Youngjae GOT7.jpg',
  'BamBam|GOT7': '/idols/BamBam GOT7.jpg',
  'Yugyeom|GOT7': '/idols/Yugyeom GOT7.jpg',
  // MAMAMOO
  'Solar|MMM': '/idols/Solar MAMAMOO.jpg',
  'Moonbyul|MMM': '/idols/Moonbyul MAMAMOO.jpg',
  'Wheein|MMM': '/idols/Wheein MAMAMOO.jpg',
  'Hwasa|MMM': '/idols/Hwasa MAMAMOO.jpg',
  // TREASURE
  'Hyunsuk|TRS': '/idols/Hyunsuk Treasure.jpg',
  'Jihoon|TRS': '/idols/Jihoon Treasure.jpg',
  'Yoshi|TRS': '/idols/Yoshi Trasure.jpg',
  'Junkyu|TRS': '/idols/Junkyu Treasure.jpg',
  'Mashiho|TRS': '/idols/Mashiho Treasure.jpg',
  'Jaehyuk|TRS': '/idols/Jaehyuk Treasure.jpg',
  'Asahi|TRS': '/idols/Asahi Treasure.jpg',
  'Yedam|TRS': '/idols/Yedam Treasure.jpg',
  'Doyoung|TRS': '/idols/Doyoung Treasure.jpg',
  'Haruto|TRS': '/idols/Haruto Treasure.jpg',
  // BABYMONSTER
  'Ruka|BM': '/idols/Ruka BABYMONSTER.jpg',
  'Pharita|BM': '/idols/Pharita BABYMONSTER.jpg',
  'Asa|BM': '/idols/Asa BABYMONSTER.jpg',
  'Ahyeon|BM': '/idols/Ahyeon BABYMONSTER.jpg',
  'Rami|BM': '/idols/Rami BABYMONSTER.jpg',
  'Chiquita|BM': '/idols/Chiquita BABYMONSTER.jpg',
  'Haram|BM': '/idols/Haram BABYMONSTER.jpg',
};

// Flat lookup by name only (for cases where group context is unknown/ambiguous).
// Picks the first match - works for unique names.
const FLAT_MAP: Record<string, string> = {};
for (const [key, val] of Object.entries(IDOL_IMAGE_MAP)) {
  const name = key.split('|')[0];
  if (!FLAT_MAP[name]) FLAT_MAP[name] = val;
}

// Game slug -> group context mapping for name-all games
const GAME_GROUP_CTX: Record<string, string> = {
  'name-all-bts': 'BTS',
  'name-all-blackpink': 'BLACKPINK',
  'name-all-twice': 'TWICE',
  'name-all-stray-kids': 'SKZ',
  'name-all-seventeen': 'SVT',
  'name-all-aespa': 'AESPA',
  'name-all-newjeans': 'NJ',
  'name-all-ive': 'IVE',
  'name-all-le-sserafim': 'LSF',
  'name-all-exo': 'EXO',
  'name-all-enhypen': 'ENH',
  'name-all-txt': 'TXT',
  'name-all-ateez': 'ATZ',
  'name-all-red-velvet': 'RV',
  'name-all-itzy': 'ITZY',
  'name-all-gidle': 'IDLE',
  'name-all-nct-127': 'NCT127',
  'name-all-nct-dream': 'NCTD',
  'name-all-shinee': 'SHINEE',
  'name-all-nmixx': 'NMIXX',
  'name-all-got7': 'GOT7',
  'name-all-mamamoo': 'MMM',
  'name-all-treasure': 'TRS',
  'name-all-babymonster': 'BM',
};

// This or That subtitle -> group context mapping
const TOT_GROUP_CTX: Record<string, string> = {
  'BTS': 'BTS', 'BLACKPINK': 'BLACKPINK', 'TWICE': 'TWICE',
  'Stray Kids': 'SKZ', 'SEVENTEEN': 'SVT', 'aespa': 'AESPA',
  'NewJeans': 'NJ', 'IVE': 'IVE', 'LE SSERAFIM': 'LSF',
  'EXO': 'EXO', 'ENHYPEN': 'ENH', 'TXT': 'TXT', 'ATEEZ': 'ATZ',
  'Red Velvet': 'RV', 'ITZY': 'ITZY', '(G)I-DLE': 'IDLE',
  'NCT 127': 'NCT127', 'NCT Dream': 'NCTD', 'SHINee': 'SHINEE',
  'NMIXX': 'NMIXX', 'GOT7': 'GOT7', 'MAMAMOO': 'MMM',
  'TREASURE': 'TRS', 'BABYMONSTER': 'BM', 'ASTRO': 'ASTRO',
  // For "position" style subtitles in group-specific categories
  'Leader, Main rapper': 'BTS', 'Visual, Vocal': 'BTS',
  'Lead rapper, Producer': 'BTS', 'Main dancer, Rapper': 'BTS',
  'Main dancer, Vocal': 'BTS', 'Main vocal, Center': 'BTS',
  'Visual, Vocal, Center': 'BLACKPINK', 'Rapper, Vocal, Center': 'BLACKPINK',
  'Main vocal': 'BLACKPINK', 'Main dancer, Rapper': 'BLACKPINK',
};

function resolveImage(name: string, groupHint: string): string | null {
  const ctx = TOT_GROUP_CTX[groupHint] ?? groupHint;
  return IDOL_IMAGE_MAP[`${name}|${ctx}`] ?? FLAT_MAP[name] ?? null;
}

// ============================================================
// 1. Update name-all-members games
// ============================================================

async function updateNameAllGames() {
  console.log('\n=== Updating Name All Members games ===\n');

  const { data: games } = await supabase
    .from('games')
    .select('id, slug, content')
    .eq('game_type', 'name_all_members');

  if (!games?.length) {
    console.log('  No name-all-members games found.');
    return;
  }

  let updated = 0;
  for (const game of games) {
    const ctx = GAME_GROUP_CTX[game.slug];
    if (!ctx) continue;

    const content = game.content as { members: { name: string; photo_url: string | null }[] };
    let changed = false;

    for (const member of content.members) {
      const img = IDOL_IMAGE_MAP[`${member.name}|${ctx}`];
      if (img && member.photo_url !== img) {
        member.photo_url = img;
        changed = true;
      }
    }

    if (changed) {
      const { error } = await supabase
        .from('games')
        .update({ content })
        .eq('id', game.id);

      if (error) {
        console.error(`  Failed to update "${game.slug}": ${error.message}`);
      } else {
        const count = content.members.filter(m => m.photo_url).length;
        console.log(`  Updated "${game.slug}" - ${count}/${content.members.length} members have photos`);
        updated++;
      }
    }
  }

  console.log(`\n  Updated ${updated}/${games.length} games.`);
}

// ============================================================
// 2. Update This or That items
// ============================================================

async function updateTotItems() {
  console.log('\n=== Updating This or That items ===\n');

  // Get idol-type categories
  const { data: cats } = await supabase
    .from('tot_categories')
    .select('id, title, type')
    .eq('type', 'idol');

  if (!cats?.length) {
    console.log('  No idol-type categories found.');
    return;
  }

  const catIds = cats.map(c => c.id);

  const { data: items } = await supabase
    .from('tot_items')
    .select('id, name, subtitle, image_url')
    .in('category_id', catIds);

  if (!items?.length) {
    console.log('  No items found.');
    return;
  }

  let updated = 0;
  for (const item of items) {
    const img = resolveImage(item.name, item.subtitle ?? '');
    if (img && item.image_url !== img) {
      const { error } = await supabase
        .from('tot_items')
        .update({ image_url: img })
        .eq('id', item.id);

      if (!error) updated++;
    }
  }

  console.log(`  Updated ${updated}/${items.length} idol items with images.`);
}

// ============================================================
// 3. Update intruder quiz options
// ============================================================

async function updateIntruderQuizzes() {
  console.log('\n=== Updating intruder quiz option images ===\n');

  const { data: quizzes } = await supabase
    .from('quizzes')
    .select('id, title, slug, questions')
    .eq('quiz_type', 'intruder');

  if (!quizzes?.length) {
    console.log('  No intruder quizzes found.');
    return;
  }

  let updated = 0;
  for (const quiz of quizzes) {
    const questions = quiz.questions as {
      question: string;
      options: { label: string; image_url: string | null }[];
      correct: number;
      fun_fact: string;
    }[];

    let changed = false;
    for (const q of questions) {
      for (const opt of q.options) {
        // Extract idol name from label (handle "Name (Group)" format)
        const nameMatch = opt.label.match(/^([^(]+)/);
        const idolName = nameMatch ? nameMatch[1].trim() : opt.label;
        const img = FLAT_MAP[idolName];
        if (img && opt.image_url !== img) {
          opt.image_url = img;
          changed = true;
        }
      }
    }

    if (changed) {
      const { error } = await supabase
        .from('quizzes')
        .update({ questions })
        .eq('id', quiz.id);

      if (error) {
        console.error(`  Failed "${quiz.title}": ${error.message}`);
      } else {
        console.log(`  Updated "${quiz.title}"`);
        updated++;
      }
    }
  }

  console.log(`\n  Updated ${updated}/${quizzes.length} intruder quizzes.`);
}

// ============================================================
// 4. Update image quiz questions (guess the idol)
// ============================================================

async function updateImageQuizzes() {
  console.log('\n=== Updating image quiz questions ===\n');

  const { data: quizzes } = await supabase
    .from('quizzes')
    .select('id, title, slug, questions')
    .eq('quiz_type', 'image');

  if (!quizzes?.length) {
    console.log('  No image quizzes found.');
    return;
  }

  // Only update "guess the idol" quizzes, not album/company/childhood quizzes
  const idolQuizSlugs = [
    'can-you-name-these-male-kpop-idols',
  ];

  let updated = 0;
  for (const quiz of quizzes) {
    if (!idolQuizSlugs.includes(quiz.slug)) continue;

    const questions = quiz.questions as {
      question: string;
      image_url: string | null;
      options: string[];
      correct: number;
      fun_fact: string;
    }[];

    let changed = false;
    for (const q of questions) {
      const correctIdol = q.options[q.correct];
      const img = FLAT_MAP[correctIdol];
      if (img && q.image_url !== img) {
        q.image_url = img;
        changed = true;
      }
    }

    if (changed) {
      const { error } = await supabase
        .from('quizzes')
        .update({ questions })
        .eq('id', quiz.id);

      if (error) {
        console.error(`  Failed "${quiz.title}": ${error.message}`);
      } else {
        console.log(`  Updated "${quiz.title}"`);
        updated++;
      }
    }
  }

  console.log(`\n  Updated ${updated} image quizzes.`);
}

// ============================================================
// 5. Update expanded games (name_all_idols, name_all_groups)
// ============================================================

async function updateExpandedGames() {
  console.log('\n=== Updating expanded games (name_all_idols, name_all_groups) ===\n');

  const { data: games } = await supabase
    .from('games')
    .select('id, slug, game_type, content')
    .in('game_type', ['name_all_idols', 'name_all_groups']);

  if (!games?.length) {
    console.log('  No expanded games found.');
    return;
  }

  // Group name -> IDOL_IMAGE_MAP context mapping
  const GROUP_TO_CTX: Record<string, string> = {
    'BTS': 'BTS', 'BLACKPINK': 'BLACKPINK', 'TWICE': 'TWICE',
    'Stray Kids': 'SKZ', 'SEVENTEEN': 'SVT', 'aespa': 'AESPA',
    'NewJeans': 'NJ', 'IVE': 'IVE', 'LE SSERAFIM': 'LSF',
    'EXO': 'EXO', 'ENHYPEN': 'ENH', 'TXT': 'TXT', 'ATEEZ': 'ATZ',
    'Red Velvet': 'RV', 'ITZY': 'ITZY', '(G)I-DLE': 'IDLE',
    'NCT 127': 'NCT127', 'NCT Dream': 'NCTD', 'SHINee': 'SHINEE',
    'NMIXX': 'NMIXX', 'GOT7': 'GOT7', 'MAMAMOO': 'MMM',
    'TREASURE': 'TRS', 'BABYMONSTER': 'BM',
  };

  // Group images for name_all_groups games
  const GROUP_IMAGES: Record<string, string> = {
    'Stray Kids': '/idols/Stray Kids.jpg', 'ATEEZ': '/idols/ATEEZ.jpg',
    'TXT': '/idols/TXT.jpg', 'ENHYPEN': '/idols/ENHYPEN.jpg',
    'aespa': '/idols/Aespa.jpg', 'IVE': '/idols/IVE.jpg',
    'NewJeans': '/idols/NewJeans.jpg', 'LE SSERAFIM': '/idols/LE SSERAFIM.jpg',
    'ITZY': '/idols/ITZY.jpg', '(G)I-DLE': '/idols/(G)I-DLE.jpg',
    'NMIXX': '/idols/NMIXX.jpg', 'TREASURE': '/idols/TREASURE.jpg',
    'Kep1er': '/idols/Kep1er.jpg', 'NCT Dream': '/idols/NCT Dream.jpg',
    'RIIZE': '/idols/RIIZE.jpg', 'BTS': '/idols/BTS.jpg',
    'BLACKPINK': '/idols/BLACKPINK.jpg', 'TWICE': '/idols/TWICE.jpg',
    'EXO': '/idols/EXO.jpg', 'SEVENTEEN': '/idols/SEVENTEEN.jpg',
    'Red Velvet': '/idols/Red Velvet.jpg', 'GOT7': '/idols/GOT7.jpg',
    'MAMAMOO': '/idols/MAMAMOO.jpg', 'NCT 127': '/idols/NCT 127.jpg',
    'SHINee': '/idols/SHINee.jpg', "Girls' Generation": "/idols/Girls' Generation.jpg",
    'Super Junior': '/idols/Super Junior.jpg', 'BIGBANG': '/idols/BIGBANG.jpg',
    '2NE1': '/idols/2NE1.jpg', 'f(x)': '/idols/f(x).jpg',
    '2PM': '/idols/2PM.jpg', 'Wonder Girls': '/idols/Wonder Girls.jpg',
    'BABYMONSTER': '/idols/BABYMONSTER.jpg', 'BOYNEXTDOOR': '/idols/BOYNEXTDOOR.jpg',
  };

  let updated = 0;
  for (const game of games) {
    const content = game.content as { items: { name: string; group?: string; image_url?: string | null }[] };
    if (!content.items) continue;

    let changed = false;
    for (const item of content.items) {
      let img: string | null = null;

      if (game.game_type === 'name_all_groups') {
        img = GROUP_IMAGES[item.name] ?? null;
      } else if (item.group) {
        const ctx = GROUP_TO_CTX[item.group];
        if (ctx) {
          img = IDOL_IMAGE_MAP[`${item.name}|${ctx}`] ?? FLAT_MAP[item.name] ?? null;
        } else {
          img = FLAT_MAP[item.name] ?? null;
        }
      }

      if (img && item.image_url !== img) {
        item.image_url = img;
        changed = true;
      }
    }

    if (changed) {
      const { error } = await supabase
        .from('games')
        .update({ content })
        .eq('id', game.id);

      if (error) {
        console.error(`  Failed to update "${game.slug}": ${error.message}`);
      } else {
        const count = content.items.filter(i => i.image_url).length;
        console.log(`  Updated "${game.slug}" - ${count}/${content.items.length} items have images`);
        updated++;
      }
    } else {
      const count = content.items.filter(i => i.image_url).length;
      if (count < content.items.length) {
        console.log(`  "${game.slug}" - ${count}/${content.items.length} items have images (no new matches)`);
      }
    }
  }

  console.log(`\n  Updated ${updated}/${games.length} expanded games.`);
}

// ============================================================
// 6. Update song games with MV thumbnails
// ============================================================

// YouTube video ID -> thumbnail URL helper
function ytThumb(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

// Song name (lowercase) -> YouTube MV video ID
// Key format: "song_title|artist" (both lowercase, stripped of special chars)
const MV_THUMBNAILS: Record<string, string> = {
  // ---- TWICE ----
  'cheer up|twice': ytThumb('c7rCyll5AeY'),
  'tt|twice': ytThumb('ePpPVE-GGJw'),
  'fancy|twice': ytThumb('kOHB85vDuow'),
  'what is love?|twice': ytThumb('i0p1bmr0EmE'),
  'what is love|twice': ytThumb('i0p1bmr0EmE'),
  'feel special|twice': ytThumb('3ymwOvzhwHs'),
  'like ooh-ahh|twice': ytThumb('0rtV5esQT6U'),
  'likey|twice': ytThumb('V2hlQkVJZhE'),
  'dance the night away|twice': ytThumb('Fm5iP0S1z9w'),
  'yes or yes|twice': ytThumb('mAKsZ26SabY'),
  'i cant stop me|twice': ytThumb('CM4CkVFmTds'),
  // ---- BTS ----
  'dynamite|bts': ytThumb('gdZLi9oWNZg'),
  'butter|bts': ytThumb('WMweEpGlu_U'),
  'boy with luv|bts': ytThumb('XsX3ATc3FbA'),
  'spring day|bts': ytThumb('xEeFrLSkMm8'),
  'fake love|bts': ytThumb('7C2z4GqqS5E'),
  'dna|bts': ytThumb('MBdVXkSdhwU'),
  'blood sweat & tears|bts': ytThumb('hmE9f-TEutc'),
  'idol|bts': ytThumb('pBuZEGYXA6E'),
  'fire|bts': ytThumb('4ujQOR2DMFM'),
  'mic drop|bts': ytThumb('kTlv5_Bs8aw'),
  'black swan|bts': ytThumb('0lapF4DQPKQ'),
  'on|bts': ytThumb('mPVDGOVjRQ0'),
  // ---- BLACKPINK ----
  'ddu-du ddu-du|blackpink': ytThumb('YQA0sFl44Fw'),
  'how you like that|blackpink': ytThumb('ioNng23DkIM'),
  'kill this love|blackpink': ytThumb('2S24-y0Ij3Y'),
  'lovesick girls|blackpink': ytThumb('dyI2lDO6Hmc'),
  'pink venom|blackpink': ytThumb('gQlMMD8auMs'),
  'shut down|blackpink': ytThumb('POe9SOEKotk'),
  'boombayah|blackpink': ytThumb('bwmSjveL3Lc'),
  "as if its your last|blackpink": ytThumb('Amq-qlqbjYA'),
  'playing with fire|blackpink': ytThumb('9pdj4iJD08s'),
  'whistle|blackpink': ytThumb('dISNgvVpWlo'),
  'ice cream|blackpink': ytThumb('vRXZj0DzXIA'),
  'pretty savage|blackpink': ytThumb('F8c8f2nK82w'),
  'ready for love|blackpink': ytThumb('x8dBx4JSIMY'),
  // ---- aespa ----
  'next level|aespa': ytThumb('4TWR90KJl84'),
  'supernova|aespa': ytThumb('pHeVCnYhSJE'),
  'savage|aespa': ytThumb('WPdWvnAAurg'),
  'black mamba|aespa': ytThumb('ZeerrnuLi5E'),
  'spicy|aespa': ytThumb('Os_heh8ILOQ'),
  // ---- Stray Kids ----
  'gods menu|stray kids': ytThumb('TQTlCHxyuu8'),
  'maniac|stray kids': ytThumb('OvioeS1ZZ7o'),
  'back door|stray kids': ytThumb('X-uJtV8ScYk'),
  'thunderous|stray kids': ytThumb('EaswWiwKVz8'),
  'miroh|stray kids': ytThumb('Dab4EENTW5I'),
  'district 9|stray kids': ytThumb('u6unJQownW4'),
  'my pace|stray kids': ytThumb('pok5yDw77uM'),
  'case 143|stray kids': ytThumb('jk1oSs1kPYQ'),
  's-class|stray kids': ytThumb('JUL03YIYaBk'),
  'hellevator|stray kids': ytThumb('AdfIfFGCqgo'),
  'venom|stray kids': ytThumb('pM-jnEMOwVo'),
  // ---- NewJeans ----
  'hype boy|newjeans': ytThumb('11cta61wi0g'),
  'super shy|newjeans': ytThumb('ArmDp-zijuc'),
  'ditto|newjeans': ytThumb('pSUydWEqKwE'),
  'attention|newjeans': ytThumb('js1CtxSY38I'),
  'omg|newjeans': ytThumb('sVTy_wmn5SU'),
  // ---- SEVENTEEN ----
  'dont wanna cry|seventeen': ytThumb('zEkg4GBQumc'),
  "don't wanna cry|seventeen": ytThumb('zEkg4GBQumc'),
  'super|seventeen': ytThumb('x-y3YHp_UPY'),
  'very nice|seventeen': ytThumb('J-wFp43XOrA'),
  'maestro|seventeen': ytThumb('dRHfKjMwGYM'),
  'hot|seventeen': ytThumb('grdxnviP2JE'),
  'left & right|seventeen': ytThumb('HdZdxocqID8'),
  'thanks|seventeen': ytThumb('ShPZ-3eCmQc'),
  'adore u|seventeen': ytThumb('9rUFQJrCT7M'),
  'hit|seventeen': ytThumb('F9CrRG6j2SM'),
  'oh my!|seventeen': ytThumb('_5PELxP8Udg'),
  // ---- IVE ----
  'i am|ive': ytThumb('6ZUIwj3FgUY'),
  'eleven|ive': ytThumb('NKOv2jFw7Xo'),
  'love dive|ive': ytThumb('Y8JFxS1HlDo'),
  'after like|ive': ytThumb('F0B7HDiY-10'),
  'kitsch|ive': ytThumb('dDpHHCbBekY'),
  'baddie|ive': ytThumb('8-kVN-_FbWI'),
  // ---- LE SSERAFIM ----
  'fearless|le sserafim': ytThumb('4vbDFu0PUew'),
  // ---- ITZY ----
  'dalla dalla|itzy': ytThumb('pNfTK39k55U'),
  // ---- (G)I-DLE ----
  'tomboy|(g)i-dle': ytThumb('Jh4QFaPmdss'),
  'queencard|(g)i-dle': ytThumb('7BDhkvfDago'),
  // ---- ENHYPEN ----
  'given-taken|enhypen': ytThumb('nQ6wLuYvGd4'),
  'bite me|enhypen': ytThumb('wXFLzODIdUI'),
  // ---- ATEEZ ----
  'guerrilla|ateez': ytThumb('2HcVZm_4qAI'),
  'bouncy|ateez': ytThumb('0jVBKcCnEZY'),
  // ---- TXT ----
  'crown|txt': ytThumb('W3iSnIMIF7w'),
  'anti-romantic|txt': ytThumb('LYAn5M3BQIY'),
};

async function updateSongGames() {
  console.log('\n=== Updating song games with MV thumbnails ===\n');

  const { data: games } = await supabase
    .from('games')
    .select('id, slug, game_type, content')
    .in('game_type', ['name_all_songs', 'name_top_songs']);

  if (!games?.length) {
    console.log('  No song games found.');
    return;
  }

  let updated = 0;
  for (const game of games) {
    const content = game.content as {
      items: { name: string; artist?: string; image_url?: string | null }[];
      artist?: string;
    };
    if (!content.items) continue;

    // Artist from content level or item level
    const gameArtist = content.artist?.toLowerCase() ?? '';

    let changed = false;
    for (const item of content.items) {
      const artist = (item.artist ?? gameArtist).toLowerCase();
      const songName = item.name.toLowerCase();

      // Try exact match, then without special chars
      const key = `${songName}|${artist}`;
      const thumb = MV_THUMBNAILS[key] ?? null;

      if (thumb && item.image_url !== thumb) {
        item.image_url = thumb;
        changed = true;
      }
    }

    if (changed) {
      const { error } = await supabase
        .from('games')
        .update({ content })
        .eq('id', game.id);

      if (error) {
        console.error(`  Failed to update "${game.slug}": ${error.message}`);
      } else {
        const count = content.items.filter(i => i.image_url).length;
        console.log(`  Updated "${game.slug}" - ${count}/${content.items.length} songs have MV thumbnails`);
        updated++;
      }
    } else {
      const count = content.items.filter(i => i.image_url).length;
      const total = content.items.length;
      if (count < total) {
        const missing = content.items.filter(i => !i.image_url).map(i => i.name);
        console.log(`  "${game.slug}" - ${count}/${total} (missing: ${missing.join(', ')})`);
      }
    }
  }

  console.log(`\n  Updated ${updated}/${games.length} song games.`);
}

// ============================================================
// Main
// ============================================================

async function main() {
  console.log('Applying idol images to existing database records...');

  await updateNameAllGames();
  await updateExpandedGames();
  await updateSongGames();
  await updateTotItems();
  await updateIntruderQuizzes();
  await updateImageQuizzes();

  console.log('\nDone!');
}

main().catch(err => {
  console.error('Fatal:', err);
  process.exit(1);
});
