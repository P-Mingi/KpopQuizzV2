// The course sounds: MeloTTS (MIT), made once on the owner's Mac from the prototype texts, mono mp3 in public/learn/voice/. No service is
// called. File names and takes come from docs/chantier/voix/melotts/manifest.json, which holds the takes the owner chose (19 retakes and 6
// pitch-fixed letters). A text with no entry has no Listen button, never a replacement sound.

export const SOUND_BASE = '/learn/voice/';

/** Texts whose sound exists but must not play: the owner has not chosen a take yet (음악, second round of 26/12). */
export const SOUNDS_ON_HOLD: readonly string[] = ['음악'];

/** Korean text (a letter stands for the letter said with ㅏ, or with ㅇ for a vowel) to its file. Number lessons have no sounds yet. */
export const SOUND_FILES: Readonly<Record<string, string>> = {
  'ㅁ': 's-b9c8.mp3', 'ㅗ': 's-c624.mp3', 'ㅏ': 's-c544.mp3', 'ㅅ': 's-c0ac.mp3',
  'ㄴ': 's-b098.mp3', 'ㅣ': 's-c774.mp3', 'ㅇ': 's-c544.mp3', 'ㅈ': 's-c790.mp3',
  'ㅜ': 's-c6b0.mp3', 'ㄹ': 's-b77c.mp3', 'ㅠ': 's-c720.mp3', 'ㅑ': 's-c57c.mp3',
  'ㄱ': 's-ac00.mp3', 'ㅓ': 's-c5b4.mp3', 'ㅕ': 's-c5ec.mp3', 'ㅡ': 's-c73c.mp3',
  'ㅎ': 's-d558.mp3', 'ㄷ': 's-b2e4.mp3', 'ㅛ': 's-c694.mp3', 'ㅂ': 's-bc14.mp3',
  'ㅔ': 's-c5d0.mp3', 'ㅖ': 's-c608.mp3', 'ㅋ': 's-ce74.mp3', 'ㅌ': 's-d0c0.mp3',
  'ㅐ': 's-c560.mp3', 'ㅍ': 's-d30c.mp3', 'ㅊ': 's-cc28.mp3', 'ㅉ': 's-c9dc.mp3',
  'ㅟ': 's-c704.mp3', 'ㅞ': 's-c6e8.mp3', 'ㅝ': 's-c6cc.mp3', 'ㅘ': 's-c640.mp3',
  'ㅢ': 's-c758.mp3', 'ㅆ': 's-c2f8.mp3', 'ㄲ': 's-ae4c.mp3', 'ㄸ': 's-b530.mp3',
  'ㅃ': 's-be60.mp3', 모모: 's-baa8-baa8.mp3', 모: 's-baa8.mp3', 마: 's-b9c8.mp3',
  사나: 's-c0ac-b098.mp3', 사: 's-c0ac.mp3', 나: 's-b098.mp3', 노: 's-b178.mp3',
  미나: 's-bbf8-b098.mp3', 미사모: 's-bbf8-c0ac-baa8.mp3', 미: 's-bbf8.mp3', 아: 's-c544.mp3',
  시: 's-c2dc.mp3', 지수: 's-c9c0-c218.mp3', 수지: 's-c218-c9c0.mp3', 지: 's-c9c0.mp3',
  수: 's-c218.mp3', 주: 's-c8fc.mp3', 리사: 's-b9ac-c0ac.mp3', 리아: 's-b9ac-c544.mp3',
  리: 's-b9ac.mp3', 라: 's-b77c.mp3', 유나: 's-c720-b098.mp3', 아이유: 's-c544-c774-c720.mp3',
  샤이니: 's-c0e4-c774-b2c8.mp3', 유: 's-c720.mp3', 샤: 's-c0e4.mp3', 야: 's-c57c.mp3',
  거미: 's-ac70-bbf8.mp3', 이서: 's-c774-c11c.mp3', 여자: 's-c5ec-c790.mp3', 거: 's-ac70.mp3',
  여: 's-c5ec.mp3', 서: 's-c11c.mp3', 진: 's-c9c4.mp3', 지민: 's-c9c0-bbfc.mp3',
  민지: 's-bbfc-c9c0.mp3', 유진: 's-c720-c9c4.mp3', 민: 's-bbfc.mp3', 산: 's-c0b0.mp3',
  슬기: 's-c2ac-ae30.mp3', 가을: 's-ac00-c744.mp3', 슬: 's-c2ac.mp3', 기: 's-ae30.mp3',
  은: 's-c740.mp3', 다현: 's-b2e4-d604.mp3', 지효: 's-c9c0-d6a8.mp3', 나연: 's-b098-c5f0.mp3',
  다: 's-b2e4.mp3', 현: 's-d604.mp3', 효: 's-d6a8.mp3', 수빈: 's-c218-be48.mp3',
  정연: 's-c815-c5f0.mp3', 성훈: 's-c131-d6c8.mp3', 빈: 's-be48.mp3', 정: 's-c815.mp3',
  방: 's-bc29.mp3', 제니: 's-c81c-b2c8.mp3', 로제: 's-b85c-c81c.mp3', 예지: 's-c608-c9c0.mp3',
  제: 's-c81c.mp3', 예: 's-c608.mp3', 레: 's-b808.mp3', 카리나: 's-ce74-b9ac-b098.mp3',
  사쿠라: 's-c0ac-cfe0-b77c.mp3', 태연: 's-d0dc-c5f0.mp3', 카: 's-ce74.mp3', 태: 's-d0dc.mp3',
  해: 's-d574.mp3', 에스파: 's-c5d0-c2a4-d30c.mp3', 채영: 's-cc44-c601.mp3', 은채: 's-c740-cc44.mp3',
  파: 's-d30c.mp3', 채: 's-cc44.mp3', 찬: 's-cc2c.mp3', 정국: 's-c815-ad6d.mp3',
  블랙핑크: 's-be14-b799-d551-d06c.mp3', 국: 's-ad6d.mp3', 악: 's-c545.mp3', 박: 's-bc15.mp3',
  레드벨벳: 's-b808-b4dc-bca8-bcb3.mp3', 제이홉: 's-c81c-c774-d649.mp3', 아일릿: 's-c544-c77c-b9bf.mp3', 벳: 's-bcb3.mp3',
  홉: 's-d649.mp3', 벨: 's-bca8.mp3', 쯔위: 's-cbd4-c704.mp3', 뷔: 's-bdd4.mp3',
  휘인: 's-d718-c778.mp3', 쯔: 's-cbd4.mp3', 위: 's-c704.mp3', 휘: 's-d718.mp3',
  웬디: 's-c6ec-b514.mp3', 화사: 's-d654-c0ac.mp3', 원영: 's-c6d0-c601.mp3', 웬: 's-c6ec.mp3',
  원: 's-c6d0.mp3', 화: 's-d654.mp3', 원희: 's-c6d0-d76c.mp3', 있지: 's-c788-c9c0.mp3',
  희승: 's-d76c-c2b9.mp3', 희: 's-d76c.mp3', 있: 's-c788.mp3', 싸: 's-c2f8.mp3',
  트와이스: 's-d2b8-c640-c774-c2a4.mp3', 방탄소년단: 's-bc29-d0c4-c18c-b144-b2e8.mp3', 르세라핌: 's-b974-c138-b77c-d54c.mp3', '스트레이 키즈': 's-c2a4-d2b8-b808-c774-0020-d0a4-c988.mp3',
  세븐틴: 's-c138-be10-d2f4.mp3', 트: 's-d2b8.mp3', 와: 's-c640.mp3', 빠: 's-be60.mp3',
  안녕하세요: 's-c548-b155-d558-c138-c694.mp3', 안녕: 's-c548-b155.mp3', 감사합니다: 's-ac10-c0ac-d569-b2c8-b2e4.mp3', 고마워: 's-ace0-b9c8-c6cc.mp3',
  네: 's-b124.mp3', 아니요: 's-c544-b2c8-c694.mp3', 노래: 's-b178-b798.mp3', 춤: 's-cda4.mp3',
  가수: 's-ac00-c218.mp3', 무대: 's-bb34-b300.mp3', 팬: 's-d32c.mp3', 사랑: 's-c0ac-b791.mp3',
  사랑해: 's-c0ac-b791-d574.mp3', 마음: 's-b9c8-c74c.mp3', 꿈: 's-afc8.mp3', 별: 's-bcc4.mp3',
  밤: 's-bc24.mp3', 너: 's-b108.mp3', 우리: 's-c6b0-b9ac.mp3', 친구: 's-ce5c-ad6c.mp3',
  사람: 's-c0ac-b78c.mp3', 이름: 's-c774-b984.mp3', 멤버: 's-ba64-bc84.mp3', 리더: 's-b9ac-b354.mp3',
  막내: 's-b9c9-b0b4.mp3', 연습생: 's-c5f0-c2b5-c0dd.mp3', 데뷔: 's-b370-bdd4.mp3', 컴백: 's-cef4-bc31.mp3',
  오빠: 's-c624-be60.mp3', 언니: 's-c5b8-b2c8.mp3', 형: 's-d615.mp3', 누나: 's-b204-b098.mp3',
  동생: 's-b3d9-c0dd.mp3', 선배: 's-c120-bc30.mp3', 콘서트: 's-cf58-c11c-d2b8.mp3', 응원봉: 's-c751-c6d0-bd09.mp3',
  앙코르: 's-c559-cf54-b974.mp3', 박수: 's-bc15-c218.mp3', 표: 's-d45c.mp3', 사진: 's-c0ac-c9c4.mp3',
  하나: 's-d558-b098.mp3', 둘: 's-b458.mp3', 셋: 's-c14b.mp3', 넷: 's-b137.mp3',
  다섯: 's-b2e4-c12f.mp3', 여섯: 's-c5ec-c12f.mp3', 최고: 's-cd5c-ace0.mp3', 파이팅: 's-d30c-c774-d305.mp3',
  대박: 's-b300-bc15.mp3', 진짜: 's-c9c4-c9dc.mp3', 예뻐: 's-c608-bed0.mp3', 멋있어: 's-ba4b-c788-c5b4.mp3',
  오늘: 's-c624-b298.mp3', 내일: 's-b0b4-c77c.mp3', 어제: 's-c5b4-c81c.mp3', 지금: 's-c9c0-ae08.mp3',
  아침: 's-c544-ce68.mp3', 시간: 's-c2dc-ac04.mp3',
};

export function soundUrl(text: string): string | null {
  return Object.hasOwn(SOUND_FILES, text) ? SOUND_BASE + SOUND_FILES[text] : null;
}
