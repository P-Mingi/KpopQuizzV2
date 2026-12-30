// Ported as is from the validated prototype docs/chantier/pulse-proto/hangul.html (Korean reread by the owner on 26/12).
// Never add or change a Korean string here: it goes back to the owner first. Closed list: nothing comes from idols.name_hangul.

export interface Word { ko: string; en: string; roman: string }
export interface WordLesson { title: string; words: Word[] }

export const WORD_LESSONS: readonly WordLesson[] = [
  {
    title: 'Say hello',
    words: [
      { ko: '안녕하세요', en: 'hello (polite)', roman: 'annyeonghaseyo' },
      { ko: '안녕', en: 'hi or bye (to friends)', roman: 'annyeong' },
      { ko: '감사합니다', en: 'thank you (polite)', roman: 'gamsahamnida' },
      { ko: '고마워', en: 'thanks (to friends)', roman: 'gomawo' },
      { ko: '네', en: 'yes', roman: 'ne' },
      { ko: '아니요', en: 'no', roman: 'aniyo' },
    ],
  },
  {
    title: 'Music',
    words: [
      { ko: '노래', en: 'song', roman: 'norae' },
      { ko: '춤', en: 'dance', roman: 'chum' },
      { ko: '가수', en: 'singer', roman: 'gasu' },
      { ko: '무대', en: 'stage', roman: 'mudae' },
      { ko: '음악', en: 'music', roman: 'eumak' },
      { ko: '팬', en: 'fan', roman: 'paen' },
    ],
  },
  {
    title: 'Words in love songs',
    words: [
      { ko: '사랑', en: 'love', roman: 'sarang' },
      { ko: '사랑해', en: 'I love you', roman: 'saranghae' },
      { ko: '마음', en: 'heart, feelings', roman: 'maeum' },
      { ko: '꿈', en: 'dream', roman: 'kkum' },
      { ko: '별', en: 'star', roman: 'byeol' },
      { ko: '밤', en: 'night', roman: 'bam' },
    ],
  },
  {
    title: 'You and me',
    words: [
      { ko: '나', en: 'I, me (casual)', roman: 'na' },
      { ko: '너', en: 'you (casual)', roman: 'neo' },
      { ko: '우리', en: 'we, us', roman: 'uri' },
      { ko: '친구', en: 'friend', roman: 'chingu' },
      { ko: '사람', en: 'person', roman: 'saram' },
      { ko: '이름', en: 'name', roman: 'ireum' },
    ],
  },
  {
    title: 'Group life',
    words: [
      { ko: '멤버', en: 'member', roman: 'membeo' },
      { ko: '리더', en: 'leader', roman: 'rideo' },
      { ko: '막내', en: 'the youngest', roman: 'mangnae' },
      { ko: '연습생', en: 'trainee', roman: 'yeonseupsaeng' },
      { ko: '데뷔', en: 'debut', roman: 'debwi' },
      { ko: '컴백', en: 'comeback', roman: 'keombaek' },
    ],
  },
  {
    title: 'Family words',
    words: [
      { ko: '오빠', en: 'older brother (a woman says it)', roman: 'oppa' },
      { ko: '언니', en: 'older sister (a woman says it)', roman: 'eonni' },
      { ko: '형', en: 'older brother (a man says it)', roman: 'hyeong' },
      { ko: '누나', en: 'older sister (a man says it)', roman: 'nuna' },
      { ko: '동생', en: 'younger brother or sister', roman: 'dongsaeng' },
      { ko: '선배', en: 'someone who started before you', roman: 'seonbae' },
    ],
  },
  {
    title: 'At the concert',
    words: [
      { ko: '콘서트', en: 'concert', roman: 'konseoteu' },
      { ko: '응원봉', en: 'lightstick', roman: 'eungwonbong' },
      { ko: '앙코르', en: 'encore', roman: 'angkoreu' },
      { ko: '박수', en: 'applause', roman: 'baksu' },
      { ko: '표', en: 'ticket', roman: 'pyo' },
      { ko: '사진', en: 'photo', roman: 'sajin' },
    ],
  },
  {
    title: 'One to six',
    words: [
      { ko: '하나', en: 'one', roman: 'hana' },
      { ko: '둘', en: 'two', roman: 'dul' },
      { ko: '셋', en: 'three', roman: 'set' },
      { ko: '넷', en: 'four', roman: 'net' },
      { ko: '다섯', en: 'five', roman: 'daseot' },
      { ko: '여섯', en: 'six', roman: 'yeoseot' },
    ],
  },
  {
    title: 'Cheer them on',
    words: [
      { ko: '최고', en: 'the best', roman: 'choego' },
      { ko: '파이팅', en: 'you can do it!', roman: 'paiting' },
      { ko: '대박', en: 'wow, amazing', roman: 'daebak' },
      { ko: '진짜', en: 'really', roman: 'jinjja' },
      { ko: '예뻐', en: 'pretty', roman: 'yeppeo' },
      { ko: '멋있어', en: 'cool, good-looking', roman: 'meosisseo' },
    ],
  },
  {
    title: 'Time',
    words: [
      { ko: '오늘', en: 'today', roman: 'oneul' },
      { ko: '내일', en: 'tomorrow', roman: 'naeil' },
      { ko: '어제', en: 'yesterday', roman: 'eoje' },
      { ko: '지금', en: 'now', roman: 'jigeum' },
      { ko: '아침', en: 'morning', roman: 'achim' },
      { ko: '시간', en: 'time', roman: 'sigan' },
    ],
  },
];
