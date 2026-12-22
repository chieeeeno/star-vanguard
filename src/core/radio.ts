import type { RadioMessage } from './types';

export const RADIO_SCRIPT: Record<string, RadioMessage> = {
  mission_start: {
    id: 'mission_start',
    speaker: 'overlord',
    callsign: 'AWACS OVERLORD',
    text: 'Vanguard-1、紅蓮の渓谷へ侵入。敵防衛網を突破し軌道エレベーターへ向かえ！',
    duration: 4.5,
  },
  barrel_roll_tip: {
    id: 'barrel_roll_tip',
    speaker: 'falcon',
    callsign: 'WING-2 FALCON',
    text: '敵の弾幕が厚いぞ！バレルロールでレーザーを弾き返せ！',
    duration: 4.0,
  },
  phase2_ascent: {
    id: 'phase2_ascent',
    speaker: 'overlord',
    callsign: 'AWACS OVERLORD',
    text: '渓谷突破を確認！アフターバーナー全開、成層圏を駆け上がれ！',
    duration: 4.5,
  },
  ace_incoming: {
    id: 'ace_incoming',
    speaker: 'viper',
    callsign: 'WING-3 VIPER',
    text: '高機動反応あり！敵エース機だ、マルチロックミサイルで仕留めろ！',
    duration: 4.2,
  },
  all_range_engage: {
    id: 'all_range_engage',
    speaker: 'overlord',
    callsign: 'AWACS OVERLORD',
    text: '軌道要塞 AEGIS を捕捉！オールレンジモードへ移行、360度空戦開始！',
    duration: 5.0,
  },
  boss_taunt: {
    id: 'boss_taunt',
    speaker: 'boss',
    callsign: 'AEGIS-01 AI',
    text: '侵入機を確認。外周シールド発生器4基、迎撃システム全開。',
    duration: 4.4,
  },
  boss_shields_down: {
    id: 'boss_shields_down',
    speaker: 'falcon',
    callsign: 'WING-2 FALCON',
    text: 'やったぞ、シールドが完全に落ちた！中央コアに全火力を叩き込め！',
    duration: 4.8,
  },
  boundary_warning: {
    id: 'boundary_warning',
    speaker: 'overlord',
    callsign: 'AWACS OVERLORD',
    text: '作戦空域の境界だ！旋回して要塞エリアへ戻れ！',
    duration: 2.8,
  },
  mission_clear: {
    id: 'mission_clear',
    speaker: 'overlord',
    callsign: 'AWACS OVERLORD',
    text: 'AEGIS 撃破を確認！見事なフライトだった、Vanguard-1！全機帰投せよ！',
    duration: 5.5,
  },
};
