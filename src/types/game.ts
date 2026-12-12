export type Language = 'de' | 'en';

export type GameScreen =
  | 'SPLASH'
  | 'SETUP'
  | 'DEAL_AND_LAYOUT'
  | 'NIGHT'
  | 'DAWN_CONFIRM'
  | 'DAY'
  | 'OUTCOME'
  | 'SUMMARY';

export type NightSubPhase =
  | 'NIGHT_FALL'
  | 'FORTUNE_TELLER'
  | 'WEREWOLF'
  | 'PHANTOM_THIEF';

export type RoleId = 'fortune_teller' | 'werewolf' | 'phantom_thief' | 'villager';

export type OutcomeType = 'WEREWOLVES_DEFEATED' | 'WEREWOLVES_WIN' | 'PEACEFUL_VILLAGE';

export interface RoleDefinition {
  id: RoleId;
  image: string;
  team: {
    de: string;
    en: string;
  };
  teamKey: 'village' | 'werewolf';
  japaneseName: string;
  name: {
    de: string;
    en: string;
  };
  subtitle: {
    de: string;
    en: string;
  };
  nightOrder: number | null;
  summary: {
    de: string;
    en: string;
  };
  nightAction: {
    de: string;
    en: string;
  };
  tip: {
    de: string;
    en: string;
  };
}

export interface DeckComposition {
  playerCount: number;
  totalCards: number;
  centerCards: number;
  counts: Record<RoleId, number>;
}

export type GameMode = 'ONE_NIGHT' | 'GNOSIA';

export type PlayMode = 'PHYSICAL' | 'DIGITAL';

export type PhantomSecretRole = 'GUARDIAN_ANGEL' | 'AC_FOLLOWER';

export type GnosiaPlayerStatus = 'ALIVE' | 'COLD_SLEEP' | 'ELIMINATED';

export interface GnosiaPlayer {
  id: number;
  name: string;
  status: GnosiaPlayerStatus;
}

export type GnosiaWinner = 'CREW' | 'GNOSIA';

export type GnosiaVoteMode = 'POINTING' | 'ANONYMOUS' | 'QR_PHONE';

export interface GnosiaCycleLogEntry {
  cycle: number;
  phase: 'COLD_SLEEP' | 'NIGHT_KILL' | 'NIGHT_QUIET';
  text: string;
}

export interface SessionStats {
  roundsPlayed: number;
  villageWins: number;
  werewolfWins: number;
  peacefulVillage: number;
}
