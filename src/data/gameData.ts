import { DeckComposition, Language, NightSubPhase, OutcomeType, RoleDefinition, RoleId } from '../types/game';

export const SPLASH_HERO_IMAGE = '/src/assets/images/splash_moonlit_village_1797078192148.jpg';

export const ROLES: Record<RoleId, RoleDefinition> = {
  fortune_teller: {
    id: 'fortune_teller',
    image: '/src/assets/images/role_fortune_teller_1797078190854.jpg',
    teamKey: 'village',
    team: { de: 'Menschen-Team', en: 'Human Team' },
    japaneseName: '占い師',
    name: { de: 'Zauberer', en: 'Sorcerer' },
    subtitle: { de: '1. Nachtaktion · 10 Sek.', en: '1st Night Action · 10 sec' },
    nightOrder: 1,
    summary: {
      de: 'Darf in der Nacht entweder EINE andere Spielerkarte oder die ZWEI Karten in der Mitte ansehen.',
      en: 'May either view ONE other player’s card or TWO cards from the center.',
    },
    nightAction: {
      de: 'Öffne deine Augen. Schau dir entweder eine Karte eines Spielers oder die beiden verdeckten Karten in der Mitte an.',
      en: 'Open your eyes. Look at either one player’s card or both face-down cards in the center.',
    },
    tip: {
      de: 'Siehst du beide Werwölfe in der Mitte, wisst ihr, dass ein „Friedliches Dorf“ vorliegt — sofern der Phantomdieb nichts vertauscht.',
      en: 'If you spot both Werewolves in the center, you know the Peaceful Village Route is in play — unless the Phantom Thief changes things.',
    },
  },
  werewolf: {
    id: 'werewolf',
    image: '/src/assets/images/role_werewolf_1797078193076.jpg',
    teamKey: 'werewolf',
    team: { de: 'Werwolf-Team', en: 'Werewolf Team' },
    japaneseName: '人狼',
    name: { de: 'Werwolf', en: 'Werewolf' },
    subtitle: { de: '2. Nachtaktion · 10 Sek.', en: '2nd Night Action · 10 sec' },
    nightOrder: 2,
    summary: {
      de: 'Werwölfe kennen ihr Teammitglied. Verberge deine Identität und überlebe die Abstimmung.',
      en: 'Werewolves know who their teammate is. Hide your identity and lie swiftly to survive.',
    },
    nightAction: {
      de: 'Öffne deine Augen und finde heraus, wer sonst noch ein Wolf ist.',
      en: 'Open your eyes and find out who else is a Werewolf.',
    },
    tip: {
      de: 'Du darfst in der Diskussion frei lügen, um deine wahre Identität zu verbergen — Hauptsache, kein Werwolf wird gewählt.',
      en: 'You may lie freely during the day to hide your identity — as long as no Werewolf is voted out, your team wins.',
    },
  },
  phantom_thief: {
    id: 'phantom_thief',
    image: '/src/assets/images/role_phantom_thief_1797078193624.jpg',
    teamKey: 'village',
    team: { de: 'Menschen-Team (wechselt bei Tausch)', en: 'Human Team (swaps on exchange)' },
    japaneseName: '怪盗',
    name: { de: 'Phantomdieb', en: 'Phantom Thief' },
    subtitle: { de: '3. Nachtaktion · 10 Sek.', en: '3rd Night Action · 10 sec' },
    nightOrder: 3,
    summary: {
      de: 'Kann seine Karte heimlich mit der eines anderen Spielers tauschen und übernimmt dessen Team.',
      en: 'May secretly exchange their card with another player’s card during the night phase.',
    },
    nightAction: {
      de: 'Öffne deine Augen. Tausche deine Karte mit einer beliebigen verdeckten Karte und schau dir deine neue Karte nach dem Wechsel an.',
      en: 'Open your eyes. Swap your card with any face-down card and look at your new card after the exchange.',
    },
    tip: {
      de: 'Der ursprüngliche Werwolf erfährt nicht, dass seine Karte getauscht wurde — nutze diesen Wissensvorsprung clever!',
      en: 'The original Werewolf will not know their card was exchanged — use that hidden knowledge to your advantage.',
    },
  },
  villager: {
    id: 'villager',
    image: '/src/assets/images/role_villager_1797078194322.jpg',
    teamKey: 'village',
    team: { de: 'Menschen-Team', en: 'Human Team' },
    japaneseName: '村人',
    name: { de: 'Dorfbewohner', en: 'Villager' },
    subtitle: { de: 'Keine Spezialfähigkeit · Schläft', en: 'No special ability · Sleeps' },
    nightOrder: null,
    summary: {
      de: 'Hat keine besondere Fähigkeit, durchschaut aber am Tag die Lügen der Werwölfe.',
      en: 'Has no special ability, relying on sharp deduction to uncover Werewolf lies.',
    },
    nightAction: {
      de: 'Behalte deine Augen während der gesamten Nachtphase geschlossen. Finde am Tag gemeinsam heraus, wer lügt — aber pass auf, keinen Menschen zu treffen.',
      en: 'Keep your eyes closed throughout the entire night phase. During the day, expose the Werewolves without eliminating an innocent human.',
    },
    tip: {
      de: 'Wenn niemand ein Werwolf ist, führt euer Dorf gemeinsam zum „Friedlichen Dorf“.',
      en: 'If no player holds a Werewolf card, guide the group toward the Peaceful Village Route.',
    },
  },
};

export const ROLE_ORDER: RoleId[] = [
  'fortune_teller',
  'werewolf',
  'phantom_thief',
  'villager',
];

/**
 * Official Akihisa Okui One Night Werewolf (ワンナイト人狼) deck distribution:
 * Total cards = Players + 2 (1 per player + 2 face-down in center)
 * Always includes: 2 Werewolves, 1 Sorcerer (Zauberer), 1 Phantom Thief, and Villagers.
 */
export function getDeckComposition(playerCount: number): DeckComposition {
  const clamped = Math.max(2, Math.min(7, playerCount));
  const villagers = clamped - 2;
  return {
    playerCount: clamped,
    totalCards: clamped + 2,
    centerCards: 2,
    counts: {
      werewolf: 2,
      fortune_teller: 1,
      phantom_thief: 1,
      villager: villagers,
    },
  };
}

export const GUIDED_EXTRA_SECONDS = 8;

export interface NightPhaseConfig {
  id: NightSubPhase;
  roleId?: RoleId;
  durationSec: number;
  title: Record<Language, string>;
  subtitle: Record<Language, string>;
  spokenStart: Record<Language, string>;
  spokenStartShort: Record<Language, string>;
  spokenEnd: Record<Language, string>;
  actionHint: Record<Language, string>;
  shortHint: Record<Language, string>;
}

export const NIGHT_SEQUENCE: NightPhaseConfig[] = [
  {
    id: 'NIGHT_FALL',
    durationSec: 5,
    title: {
      de: 'Die Nacht bricht herein',
      en: 'Night Phase Begins',
    },
    subtitle: {
      de: 'Alle Spieler schließen ihre Augen',
      en: 'All players close their eyes',
    },
    spokenStart: {
      de: 'Die Nachtphase beginnt. Alle Spieler schließen jetzt ihre Augen und legen die Hände locker auf den Tisch.',
      en: 'The night phase begins. All players, close your eyes now and keep still.',
    },
    spokenStartShort: {
      de: 'Alle schließen die Augen.',
      en: 'Everyone, close your eyes.',
    },
    spokenEnd: {
      de: '',
      en: '',
    },
    actionHint: {
      de: 'Alle halten die Augen geschlossen. Rollen mit Nachtaktion erwachen nacheinander.',
      en: 'Keep your eyes closed. Roles other than Villagers will wake up one by one.',
    },
    shortHint: {
      de: 'Alle schließen die Augen.',
      en: 'Everyone closes their eyes.',
    },
  },
  {
    id: 'FORTUNE_TELLER',
    roleId: 'fortune_teller',
    durationSec: 10,
    title: {
      de: 'Zaubererphase',
      en: 'Sorcerer Phase',
    },
    subtitle: {
      de: 'Schritt 1 von 3 · Blick ins Verborgene',
      en: 'Step 1 of 3 · Reveal the Hidden',
    },
    spokenStart: {
      de: 'Zauberer, öffne deine Augen. Schau dir entweder eine Karte eines Spielers oder die beiden verdeckten Karten in der Mitte an.',
      en: 'Sorcerer, open your eyes. Look at either one player’s card or both face-down cards in the center.',
    },
    spokenStartShort: {
      de: 'Zauberer, öffne deine Augen.',
      en: 'Sorcerer, open your eyes.',
    },
    spokenEnd: {
      de: 'Zauberer, schließe deine Augen.',
      en: 'Sorcerer, close your eyes.',
    },
    actionHint: {
      de: 'Öffne deine Augen. Schau dir entweder eine Karte eines Spielers oder die beiden verdeckten Karten in der Mitte an.',
      en: 'Open your eyes. Look at either one player’s card or both face-down cards in the center.',
    },
    shortHint: {
      de: 'Zauberer, öffne deine Augen.',
      en: 'Sorcerer, open your eyes.',
    },
  },
  {
    id: 'WEREWOLF',
    roleId: 'werewolf',
    durationSec: 10,
    title: {
      de: 'Werwolfphase',
      en: 'Werewolf Phase',
    },
    subtitle: {
      de: 'Schritt 2 von 3 · Blickkontakt der Wölfe',
      en: 'Step 2 of 3 · Eye Contact',
    },
    spokenStart: {
      de: 'Werwölfe, öffnet eure Augen und findet heraus, wer sonst noch ein Wolf ist.',
      en: 'Werewolves, open your eyes and find out who else is a Werewolf.',
    },
    spokenStartShort: {
      de: 'Werwölfe, öffnet eure Augen.',
      en: 'Werewolves, open your eyes.',
    },
    spokenEnd: {
      de: 'Werwölfe, schließt eure Augen.',
      en: 'Werewolves, close your eyes.',
    },
    actionHint: {
      de: 'Öffne deine Augen und finde heraus, wer sonst noch ein Wolf ist.',
      en: 'Open your eyes and find out who else is a Werewolf.',
    },
    shortHint: {
      de: 'Werwölfe, öffnet eure Augen.',
      en: 'Werewolves, open your eyes.',
    },
  },
  {
    id: 'PHANTOM_THIEF',
    roleId: 'phantom_thief',
    durationSec: 10,
    title: {
      de: 'Phantomdieb-Phase',
      en: 'Phantom Thief Phase',
    },
    subtitle: {
      de: 'Schritt 3 von 3 · Der heimliche Tausch',
      en: 'Step 3 of 3 · Secret Exchange',
    },
    spokenStart: {
      de: 'Phantomdieb, öffne deine Augen. Tausche deine Karte mit einer beliebigen verdeckten Karte und schau dir deine neue Karte nach dem Wechsel an.',
      en: 'Phantom Thief, open your eyes. Swap your card with any face-down card and look at your new card after the exchange.',
    },
    spokenStartShort: {
      de: 'Phantomdieb, öffne deine Augen.',
      en: 'Phantom Thief, open your eyes.',
    },
    spokenEnd: {
      de: 'Phantomdieb, schließe deine Augen.',
      en: 'Phantom Thief, close your eyes.',
    },
    actionHint: {
      de: 'Öffne deine Augen. Tausche deine Karte mit einer beliebigen verdeckten Karte und schau dir deine neue Karte nach dem Wechsel an.',
      en: 'Open your eyes. Swap your card with any face-down card and look at your new card after the exchange.',
    },
    shortHint: {
      de: 'Phantomdieb, öffne deine Augen.',
      en: 'Phantom Thief, open your eyes.',
    },
  },
];

export const OUTCOME_CONTENT: Record<
  OutcomeType,
  {
    title: Record<Language, string>;
    badge: Record<Language, string>;
    description: Record<Language, string>;
    summaryHeadline: Record<Language, string>;
    summaryBody: Record<Language, string>;
    accent: 'gold' | 'crimson' | 'emerald';
  }
> = {
  WEREWOLVES_DEFEATED: {
    title: {
      de: 'Werwölfe besiegt',
      en: 'Werewolves Defeated',
    },
    badge: {
      de: 'Menschen-Team gewinnt',
      en: 'Human Team Wins',
    },
    description: {
      de: 'Mindestens ein Werwolf wurde in der Abstimmung enttarnt — damit gewinnt das Menschen-Team (auch wenn ein zweiter Wolf überlebt).',
      en: 'At least one Werewolf was caught in the vote — the Human Team wins (even if a second Werewolf survives).',
    },
    summaryHeadline: {
      de: 'Das Menschen-Team gewinnt!',
      en: 'Human Team Wins!',
    },
    summaryBody: {
      de: 'Mindestens ein Werwolf wurde durch kluge Diskussion entlarvt. Alle Spieler des Menschen-Teams triumphieren in dieser Nacht.',
      en: 'Sharp deduction exposed at least one Werewolf before night fell. Every player on the Human Team wins this round.',
    },
    accent: 'gold',
  },
  WEREWOLVES_WIN: {
    title: {
      de: 'Werwölfe gewinnen',
      en: 'Werewolf Team Wins',
    },
    badge: {
      de: 'Werwolf-Team gewinnt / Menschen verlieren',
      en: 'Werewolf Team Wins / Humans Lose',
    },
    description: {
      de: 'Kein Werwolf wurde gewählt (alle Wölfe unter den Spielern überleben) — oder es gab keinen Werwolf und ein Unschuldiger wurde verbannt.',
      en: 'No Werewolf was caught (all Werewolves among the players survive) — or no Werewolf existed and an innocent player was voted out.',
    },
    summaryHeadline: {
      de: 'Die Werwölfe entkommen in die Nacht!',
      en: 'Werewolves Survive the Night!',
    },
    summaryBody: {
      de: 'Täuschung und Zweifel haben gesiegt: Kein Werwolf wurde enttarnt (oder ein unschuldiger Mensch wurde trotz friedlichem Dorf verbannt).',
      en: 'Deception carried the day: no Werewolf was caught, or an innocent villager was eliminated with no Werewolf present.',
    },
    accent: 'crimson',
  },
  PEACEFUL_VILLAGE: {
    title: {
      de: 'Friedliches Dorf',
      en: 'Peaceful Village',
    },
    badge: {
      de: 'Friedliches Dorf · Menschen gewinnen',
      en: 'Peaceful Village Route · Human Team Wins',
    },
    description: {
      de: 'Kein Werwolf war unter den Spielern und niemand wurde gewählt — alle überleben.',
      en: 'There was no Werewolf among the players and no player was killed.',
    },
    summaryHeadline: {
      de: 'Friedliches Dorf — Alle überleben!',
      en: 'Peaceful Village — Human Team Wins!',
    },
    summaryBody: {
      de: 'Beide Werwolf-Karten lagen verdeckt in der Tischmitte und das Dorf hat sich gegen eine Verbannung entschieden. Gemeinsamer Sieg für das Menschen-Team!',
      en: 'Both Werewolf cards rested in the center and the village chose peace. A unanimous victory for the Human Team!',
    },
    accent: 'emerald',
  },
};

export const UI_COPY = {
  de: {
    brand: 'One Night Werewolf',
    navRoles: 'Rollen',
    navLayout: 'Kartenlayout',
    navFullscreen: 'Vollbild',
    navExitFullscreen: 'Vollbild aus',
    navSoundOn: 'Ton an',
    navSoundOff: 'Ton aus',
    splashKicker: 'Akihisa Okui · ワンナイト人狼 · 3–7 Spieler · 10 Min',
    splashHeadline: 'Eine Nacht. Ein Urteil.',
    splashSub:
      'Steuere Karten-Setup, Nachtphasen (10s), Glockenschlag, Sprachansagen und den 5-Minuten-Tagtimer direkt am Tisch.',
    btnStart: 'Starten',
    btnGuidedStart: 'Geführter Start',
    btnTestBell: 'Glockenschlag testen',
    splashMeta: 'Ab 10 Jahren · 3–7 Spieler · Physische Karten + App-Spielleiter',
    setupTitle: 'Spieleranzahl wählen',
    setupSub: 'Wähle 3 bis 7 Spieler. Die App zeigt das exakte Kartenset für euer physisches Deck.',
    guidedStepLabel: (step: number, total: number) => `Geführte Einrichtung · Schritt ${step} von ${total}`,
    playersUnit: 'Spieler',
    cardsTotalLabel: 'Karten gesamt',
    cardsPlayersLabel: 'Spielerkarten',
    cardsCenterLabel: 'Mitte (verdeckt)',
    deckCompositionTitle: 'Kartenset für diese Runde',
    continueToDeal: 'Weiter zum Austeilen',
    back: 'Zurück',
    dealTitle: 'Karten austeilen & Aufbau',
    dealSub: 'Teilt jedem Spieler 1 Karte verdeckt aus und legt 2 Karten verdeckt in die Tischmitte.',
    layoutHeading: 'Kartenlayout',
    layoutLegendPlayers: 'Spielerkarten (verdeckt)',
    layoutLegendCenter: '2 Karten in der Mitte (verdeckt)',
    layoutRule1: '1. Mischt das angezeigte Kartenset gründlich verdeckt.',
    layoutRule2: '2. Legt 2 Karten verdeckt nebeneinander in die Tischmitte.',
    layoutRule3: '3. Jeder zieht 1 Karte, schaut sie heimlich an und legt sie verdeckt vor sich ab.',
    confirmCheckbox: 'Alle Spieler haben ihre Karte gezogen, heimlich angesehen und wieder verdeckt abgelegt.',
    btnStartNight: 'Nachtphase starten',
    btnReadyCheck: 'Karten gezogen — Weiter',
    guidedStep3Title: 'Ton & Nachtvorbereitung',
    guidedStep3Sub: 'Legt das Tablet oder Gerät gut hörbar an den Tisch. Beim Start ertönt ein Glockenschlag und die Stimme führt durch Zauberer, Werwölfe und Phantomdieb.',
    nightAudioTip: 'Sprachansagen & Glockenschlag bereit',
    nightOrderSummary: 'Ablauf: Zauberer → Werwölfe → Phantomdieb → Glockenschlag',
    addTenSec: '+10s verlängern',
    pause: 'Pause',
    resume: 'Fortsetzen',
    nextPhase: 'Weiter',
    repeatVoice: 'Ansage wiederholen',
    nightRemaining: 'Verbleibend',
    dawnTitle: 'Der Morgen graut',
    dawnSub: 'Der Hahn kräht — Alle Spieler öffnen jetzt ihre Augen!',
    dawnPrompt: 'Wichtig: Niemand darf jetzt noch Karten ansehen (auch nicht die eigene!) bis nach der Abstimmung. Bestätigt zum Start der 5-Minuten-Diskussion.',
    btnStartDay: 'Tagphase starten (5:00)',
    dayTitle: 'Tagphase — Diskussion',
    daySub: 'Ihr habt 5 Minuten Zeit zu besprechen, wer der Werwolf ist. Niemand darf Karten ansehen! Werwölfe dürfen lügen.',
    btnZeroTime: 'Zeit auf 0 setzen (Abstimmen)',
    btnVoteNow: 'Ergebnis auswählen',
    dayTimeUp: 'Zeit abgelaufen — Abstimmung!',
    dayTimeUpSub: 'Alle zeigen gleichzeitig auf die Person, die verbannt werden soll (oder entscheiden sich für ein Friedliches Dorf).',
    outcomeTitle: 'Wer hat diese Nacht gewonnen?',
    outcomeSub: 'Deckt die Karte der gewählten Person (oder die Mitte bei Friedlichem Dorf) auf und wählt das Ergebnis.',
    voteCountdownBtn: '3-2-1 Abstimmungs-Countdown',
    summaryReplay: 'Neue Runde spielen',
    summaryChangePlayers: 'Spielerzahl ändern',
    sessionRecord: 'Heutige Sitzung',
    roundsLabel: 'Runden',
    villageWinsLabel: 'Menschen',
    werewolfWinsLabel: 'Werwölfe',
    peacefulLabel: 'Friedlich',
    rolesDrawerTitle: 'Rollen & Regeln',
    rolesDrawerSub: 'Akihisa Okui · Illustratorin: Emiko Hayashi',
    rolesWinConditions: 'Abstimmung & Siegbedingungen',
    winVillage: 'Menschen-Team gewinnt: Mindestens 1 Werwolf wird gewählt (auch bei Gleichstand mit einem Dorfbewohner).',
    winWerewolf: 'Werwolf-Team gewinnt: Mindestens 1 Werwolf ist im Spiel und KEIN Werwolf wird gewählt.',
    winNoWolfFail: 'Menschen verlieren (Niemand gewinnt): Kein Werwolf im Spiel, aber mindestens 1 Spieler wird gewählt.',
    winPeaceful: 'Friedliches Dorf: Kein Werwolf im Spiel und niemand wird gewählt → Menschen gewinnen!',
    close: 'Schließen',
    soundMutedHint: 'Ton ist stummgeschaltet',
    phaseDurationSetting: 'Zeit pro Nachtrolle',
  },
  en: {
    brand: 'One Night Werewolf',
    navRoles: 'Roles',
    navLayout: 'Layout',
    navFullscreen: 'Fullscreen',
    navExitFullscreen: 'Exit Fullscreen',
    navSoundOn: 'Sound On',
    navSoundOff: 'Sound Off',
    splashKicker: 'Akihisa Okui · ワンナイト人狼 · 3–7 Players · 10 Min',
    splashHeadline: 'One Night. One Verdict.',
    splashSub:
      'Run card setup, 10-second night turns, temple bell chimes, voice prompts, and the 5-minute day debate right at your table.',
    btnStart: 'Start',
    btnGuidedStart: 'Guided Start',
    btnTestBell: 'Test Bell Chime',
    splashMeta: 'Ages 10+ · 3–7 Players · Companion for physical cards',
    setupTitle: 'Select Player Count',
    setupSub: 'Choose 3 to 7 players. The companion shows the exact physical cardset for your group.',
    guidedStepLabel: (step: number, total: number) => `Guided Setup · Step ${step} of ${total}`,
    playersUnit: 'Players',
    cardsTotalLabel: 'Total Cards',
    cardsPlayersLabel: 'Player Cards',
    cardsCenterLabel: 'Center Cards',
    deckCompositionTitle: 'Cardset for This Round',
    continueToDeal: 'Continue to Dealing',
    back: 'Back',
    dealTitle: 'Deal Cards & Table Layout',
    dealSub: 'Deal 1 card face-down to each player and place 2 cards face-down in the center of the table.',
    layoutHeading: 'Card Layout View',
    layoutLegendPlayers: 'Player cards (face-down)',
    layoutLegendCenter: '2 center cards (face-down)',
    layoutRule1: '1. Thoroughly shuffle the exact cardset listed for your group.',
    layoutRule2: '2. Place 2 face-down cards side-by-side in the center of the table.',
    layoutRule3: '3. Each player draws 1 card, looks at it carefully in secret, and sets it face-down.',
    confirmCheckbox: 'All players have drawn their card, checked it secretly, and placed it face-down.',
    btnStartNight: 'Start Night Phase',
    btnReadyCheck: 'Cards Drawn — Continue',
    guidedStep3Title: 'Audio & Night Readiness',
    guidedStep3Sub: 'Place the tablet or device where everyone can hear it. A bell chime opens the night and guides Sorcerer, Werewolves, and Phantom Thief.',
    nightAudioTip: 'Voice prompts & bell chimes ready',
    nightOrderSummary: 'Order: Sorcerer → Werewolves → Phantom Thief → Dawn Bell',
    addTenSec: '+10s Extend',
    pause: 'Pause',
    resume: 'Resume',
    nextPhase: 'Next',
    repeatVoice: 'Repeat Prompt',
    nightRemaining: 'Remaining',
    dawnTitle: 'Dawn Breaks',
    dawnSub: 'The rooster crows — all players open their eyes now!',
    dawnPrompt: 'Remember: No one may view any card (not even their own!) until after the vote. Confirm when ready to begin the 5-minute discussion.',
    btnStartDay: 'Start Day Phase (5:00)',
    dayTitle: 'Day Phase — Discussion',
    daySub: 'Take 5 minutes to discuss who might be a Werewolf. No peeking at cards! Werewolves may lie to hide their identity.',
    btnZeroTime: 'Set Time to 0 (Vote Now)',
    btnVoteNow: 'Select Outcome',
    dayTimeUp: 'Time Is Up — Vote Phase!',
    dayTimeUpSub: 'Everyone votes simultaneously on who should be eliminated (or agrees on Peaceful Village).',
    outcomeTitle: 'How Did the Night End?',
    outcomeSub: 'Reveal the voted player’s card (or the center for Peaceful Village) and choose the round result.',
    voteCountdownBtn: '3-2-1 Point Countdown',
    summaryReplay: 'Play Again',
    summaryChangePlayers: 'Change Players',
    sessionRecord: 'Tonight’s Session',
    roundsLabel: 'Rounds',
    villageWinsLabel: 'Humans',
    werewolfWinsLabel: 'Werewolves',
    peacefulLabel: 'Peaceful',
    rolesDrawerTitle: 'Roles & Rules',
    rolesDrawerSub: 'Akihisa Okui · Illustrator: Emiko Hayashi',
    rolesWinConditions: 'Vote & Victory Conditions',
    winVillage: 'Human Team wins: At least 1 Werewolf is voted out (even in a tie with a villager).',
    winWerewolf: 'Werewolf Team wins: At least 1 Werewolf is in play and NO Werewolf is voted out.',
    winNoWolfFail: 'Human Team loses (no winner): No Werewolf is in play, yet at least 1 player gets voted out.',
    winPeaceful: 'Peaceful Village Route: No Werewolf and no player gets voted out → Human Team wins!',
    close: 'Close',
    soundMutedHint: 'Audio is currently muted',
    phaseDurationSetting: 'Night Turn Length',
  },
} as const;
