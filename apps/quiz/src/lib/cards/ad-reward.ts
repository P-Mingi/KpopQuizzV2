// KpopCards, ADS-READY-1 (lane B): the two settings of a rewarded ad that both the server routes and the pages read, in one file with no Node import so a
// client bundle can hold it. What an ad gives: AD_SHARDS kept shards (PLAN-auction 1.2); the pack of file 121 stays only as the emergency lever.
//   CARDS_AD_REWARD            'shards' (default) or 'pack' (the routes call cards_ad_pack_grant of 121 again; trading and the Auction House off)
//   CARDS_AD_REWARDS_PER_DAY   whole number 0 to 20, default 3: the ONE daily cap; unset or malformed, CARDS_AD_PACKS_PER_DAY is read (the owner's variable)
import { AD_SHARDS, ADS_PER_DAY_DEFAULT, ADS_PER_DAY_MAX } from './rules';

export { AD_SHARDS };

export type AdReward = 'shards' | 'pack';

export interface AdRewardEnv {
  CARDS_AD_REWARD?: string | undefined;
  CARDS_AD_REWARDS_PER_DAY?: string | undefined;
  CARDS_AD_PACKS_PER_DAY?: string | undefined;
}

/** The SQL function each reward calls (both take the same arguments, see 121 and 127). */
export const AD_GRANT_FN: Readonly<Record<AdReward, string>> = { shards: 'cards_ad_shards_grant', pack: 'cards_ad_pack_grant' };

/** 'shards' unless CARDS_AD_REWARD is exactly 'pack' (case and spaces ignored). Anything else, a typo included, is the default: the lever can only be pulled on purpose. */
export const adRewardMode = (env: AdRewardEnv): AdReward => ((env.CARDS_AD_REWARD ?? '').trim().toLowerCase() === 'pack' ? 'pack' : 'shards');

const whole = (raw: string | undefined): number | null => (raw !== undefined && /^\s*\d{1,3}\s*$/.test(raw) ? Math.min(ADS_PER_DAY_MAX, Number(raw)) : null);

/** Rewarded ads a user can earn in a Paris day: CARDS_AD_REWARDS_PER_DAY, else CARDS_AD_PACKS_PER_DAY, else 3. 0 turns them off; at most 20. */
export function adRewardsPerDay(env: AdRewardEnv): number {
  return whole(env.CARDS_AD_REWARDS_PER_DAY) ?? whole(env.CARDS_AD_PACKS_PER_DAY) ?? ADS_PER_DAY_DEFAULT;
}
