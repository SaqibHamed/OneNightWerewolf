import { DeckComposition, Language, PhantomSecretRole, RoleId } from '../types/game';

/**
 * Physical One Night Werewolf cardset mapped to Gnosia Mode (no center cards):
 * Total physical deck = 2 Werewolves, 1 Sorcerer, 1 Phantom Thief, 4 Villagers (8 cards max).
 */
export function getGnosiaDeck(
  playerCount: number,
  gnosiaCount: number,
  hasEngineer = true,
  hasPhantom = true
): DeckComposition {
  const clampedPlayers = Math.max(1, Math.min(8, playerCount));
  // Physical cardset has only 4 Villagers -> 8 players requires 2 Gnosia (1 Gnosia only up to 7 players)
  const minGnosia = clampedPlayers >= 8 ? 2 : 1;
  const maxGnosia = clampedPlayers === 1 ? 1 : 2;
  const clampedGnosia = Math.max(minGnosia, Math.min(maxGnosia, gnosiaCount));

  const remaining = clampedPlayers - clampedGnosia;
  const minSpecials = Math.max(0, remaining - 4);
  const maxSpecials = Math.min(2, remaining);

  let engineer = hasEngineer ? 1 : 0;
  let phantom = hasPhantom ? 1 : 0;

  // Trim if more special roles than available slots
  if (engineer + phantom > maxSpecials) {
    if (phantom > 0 && engineer + phantom > maxSpecials) phantom = 0;
    if (engineer > 0 && engineer + phantom > maxSpecials) engineer = 0;
  }

  // Fill required specials so Villagers never exceed the 4 physical cards in the box
  if (engineer + phantom < minSpecials) {
    if (engineer === 0 && engineer + phantom < minSpecials) engineer = 1;
    if (phantom === 0 && engineer + phantom < minSpecials) phantom = 1;
  }

  const crewCount = Math.max(0, remaining - engineer - phantom);

  return {
    playerCount: clampedPlayers,
    totalCards: clampedPlayers,
    centerCards: 0,
    counts: {
      werewolf: clampedGnosia,
      fortune_teller: engineer,
      phantom_thief: phantom,
      villager: crewCount,
    },
  };
}

export interface GnosiaDigitalDeck {
  playerCount: number;
  gnosiaCount: number;
  engineerCount: number;
  doctorCount: number;
  guardianAngelCount: number;
  guardDutyCount: number;
  acFollowerCount: number;
  crewCount: number;
}

/**
 * Digital Gnosia Mode (QR-Code, no physical card limit):
 * Supports 1..12 players, 1..3 Gnosia, Engineer, Digital-only Doctor & Guard Duty (pair of 2), AND simultaneous Guardian Angel + AC Follower!
 */
export function getGnosiaDigitalDeck(
  playerCount: number,
  gnosiaCount: number,
  hasGuardianAngel: boolean,
  hasAcFollower: boolean,
  hasDoctor = true,
  hasGuardDuty = true,
  hasEngineer = true
): GnosiaDigitalDeck {
  const clampedPlayers = Math.max(1, Math.min(12, playerCount));
  const maxGnosia = clampedPlayers <= 1 ? 1 : clampedPlayers <= 5 ? 2 : 3;
  const clampedGnosia = Math.max(1, Math.min(maxGnosia, gnosiaCount));

  let remaining = clampedPlayers - clampedGnosia;
  const engineerCount = hasEngineer && remaining > 0 ? 1 : 0;
  remaining -= engineerCount;

  const doctorCount = hasDoctor && remaining > 0 ? 1 : 0;
  remaining -= doctorCount;

  const guardianAngelCount = hasGuardianAngel && remaining > 0 ? 1 : 0;
  remaining -= guardianAngelCount;

  const acFollowerCount = hasAcFollower && remaining > 0 ? 1 : 0;
  remaining -= acFollowerCount;

  // Guard Duty always spawns as a pair (2 players) so they can vouch for each other as guaranteed Humans
  const guardDutyCount = hasGuardDuty && remaining >= 2 ? 2 : 0;
  remaining -= guardDutyCount;

  const crewCount = Math.max(0, remaining);

  return {
    playerCount: clampedPlayers,
    gnosiaCount: clampedGnosia,
    engineerCount,
    doctorCount,
    guardianAngelCount,
    guardDutyCount,
    acFollowerCount,
    crewCount,
  };
}

export function rollSecretPhantomRole(): PhantomSecretRole {
  return Math.random() < 0.5 ? 'GUARDIAN_ANGEL' : 'AC_FOLLOWER';
}

export interface GnosiaRoleGuideEntry {
  id: string;
  cardId: RoleId;
  gnosiaIcon: 'gnosia' | 'engineer' | 'doctor' | 'guardian_angel' | 'guard_duty' | 'ac_follower' | 'crew';
  digitalOnly?: boolean;
  physicalCardName: Record<Language, string>;
  digitalTag: Record<Language, string>;
  gnosiaRoleName: Record<Language, string>;
  digitalRoleName: Record<Language, string>;
  team: Record<Language, string>;
  teamAccent: 'gold' | 'crimson' | 'cyan';
  description: Record<Language, string>;
  digitalDescription?: Record<Language, string>;
}

export const GNOSIA_ROLE_GUIDE: GnosiaRoleGuideEntry[] = [
  {
    id: 'gnosia',
    cardId: 'werewolf',
    gnosiaIcon: 'gnosia',
    physicalCardName: { de: 'Karte: Werwolf', en: 'Card: Werewolf' },
    digitalTag: { de: 'Gnosia-Rolle · Darf lügen', en: 'Gnosia Role · Can tell lies' },
    gnosiaRoleName: { de: 'Gnosia (Werwolf)', en: 'Gnosia (Werewolf)' },
    digitalRoleName: { de: 'Gnosia', en: 'Gnosia' },
    team: { de: 'Gnosia-Team', en: 'Gnosia Team' },
    teamAccent: 'crimson',
    description: {
      de: 'Kennt andere Werwölfe und eliminiert jede Nacht 1 Crewmitglied. Gewinnt, sobald es mindestens so viele Werwölfe wie Menschen gibt.',
      en: 'Knows fellow Werewolves and eliminates 1 Crew member each night. Wins once Gnosia equal or outnumber Humans.',
    },
    digitalDescription: {
      de: 'Kennt die anderen Gnosia, gibt sich als Mensch aus und eliminiert jede Nacht 1 Crewmitglied. Gewinnt, sobald es mindestens so viele Gnosia wie Menschen gibt.',
      en: 'Knows fellow Gnosia, poses as Human, and eliminates 1 Crew member each night. Wins once Gnosia equal or outnumber Humans.',
    },
  },
  {
    id: 'engineer',
    cardId: 'fortune_teller',
    gnosiaIcon: 'engineer',
    physicalCardName: { de: 'Karte: Zauberer', en: 'Card: Sorcerer' },
    digitalTag: { de: 'Menschliche Rolle', en: 'Human Role' },
    gnosiaRoleName: { de: 'Ingenieur', en: 'Engineer' },
    digitalRoleName: { de: 'Ingenieur', en: 'Engineer' },
    team: { de: 'Crew-Team', en: 'Crew Team' },
    teamAccent: 'gold',
    description: {
      de: 'Darf jede Nacht heimlich die Rolle von 1 lebenden Spieler prüfen, um herauszufinden, ob diese Person Gnosia oder Mensch ist.',
      en: 'Each night, secretly checks 1 living player to learn whether they are Gnosia or Human.',
    },
  },
  {
    id: 'doctor',
    cardId: 'fortune_teller',
    gnosiaIcon: 'doctor',
    digitalOnly: true,
    physicalCardName: { de: 'Nur Digitalmodus (QR)', en: 'Digital Mode Only (QR)' },
    digitalTag: { de: 'Menschliche Rolle · Digitalmodus', en: 'Human Role · Digital Mode' },
    gnosiaRoleName: { de: 'Doktor', en: 'Doctor' },
    digitalRoleName: { de: 'Doktor', en: 'Doctor' },
    team: { de: 'Crew-Team · Nur Digitalmodus', en: 'Crew Team · Digital Mode Only' },
    teamAccent: 'cyan',
    description: {
      de: 'Exklusive Rolle für den Digitalmodus: Prüft und meldet, ob Personen, die per Abstimmung in den Kälteschlaf geschickt wurden, Mensch oder Gnosia waren.',
      en: 'Digital Mode exclusive: Confirms and reports whether players put into Cold Sleep were Human or Gnosia.',
    },
  },
  {
    id: 'guard_duty',
    cardId: 'villager',
    gnosiaIcon: 'guard_duty',
    digitalOnly: true,
    physicalCardName: { de: 'Nur Digitalmodus (QR · 2×)', en: 'Digital Mode Only (QR · 2×)' },
    digitalTag: { de: 'Menschliche Rolle · Immer zu zweit', en: 'Human Role · Always a Pair (2×)' },
    gnosiaRoleName: { de: 'Wachdienst (Guard Duty)', en: 'Guard Duty' },
    digitalRoleName: { de: 'Wachdienst (Guard Duty)', en: 'Guard Duty' },
    team: { de: 'Crew-Team · Nur Digitalmodus', en: 'Crew Team · Digital Mode Only' },
    teamAccent: 'cyan',
    description: {
      de: 'Zwei Spieler sind Wachdienst und kennen sich ab Nacht 0! Pflicht: Sie müssen sich in der ersten Nacht bzw. zu Spielbeginn als Wachdienst melden, um sich gegenseitig als garantierte Menschen zu bestätigen — andernfalls verlieren sie diesen Beweis.',
      en: 'Two players share Guard Duty and recognize each other on Night 0! Mandatory: They must declare themselves as Guard Duty on the first night / start so they can vouch for each other as guaranteed Humans.',
    },
  },
  {
    id: 'phantom_guardian_angel',
    cardId: 'phantom_thief',
    gnosiaIcon: 'guardian_angel',
    physicalCardName: {
      de: 'Karte: Phantomdieb (Zufallsrolle 1 von 2)',
      en: 'Card: Phantom Thief (Random Role 1 of 2)',
    },
    digitalTag: { de: 'Menschliche Rolle', en: 'Human Role' },
    gnosiaRoleName: {
      de: 'Schutzengel (Phantomdieb)',
      en: 'Guardian Angel (Phantom Thief)',
    },
    digitalRoleName: {
      de: 'Schutzengel',
      en: 'Guardian Angel',
    },
    team: {
      de: 'Crew-Team',
      en: 'Crew Team',
    },
    teamAccent: 'cyan',
    description: {
      de: 'Als Schutzengel wählst du jede Nacht heimlich 1 aktiven Spieler (nicht dich selbst), der vor dem Gnosia-Angriff dieser Nacht geschützt wird.',
      en: 'As Guardian Angel, secretly protect 1 active player each night (not yourself) from the Gnosia attack.',
    },
  },
  {
    id: 'phantom_ac_follower',
    cardId: 'phantom_thief',
    gnosiaIcon: 'ac_follower',
    physicalCardName: {
      de: 'Karte: Phantomdieb (Zufallsrolle 2 von 2)',
      en: 'Card: Phantom Thief (Random Role 2 of 2)',
    },
    digitalTag: { de: 'Gnosia-Helfer · Darf lügen', en: 'Gnosia Ally · Can tell lies' },
    gnosiaRoleName: {
      de: 'AC-Anhänger (Phantomdieb)',
      en: 'AC Follower (Phantom Thief)',
    },
    digitalRoleName: {
      de: 'AC-Anhänger',
      en: 'AC Follower',
    },
    team: {
      de: 'Gnosia-Team',
      en: 'Gnosia Team',
    },
    teamAccent: 'crimson',
    description: {
      de: 'Du darfst lügen — dein Job ist es, Verwirrung zu stiften! Als AC-Anhänger bist du selbst ein Mensch (Ingenieur & Doktor sehen dich als Mensch), spielst aber heimlich für die Gnosia: Behaupte z. B. falsche Rollen oder Befunde, um die Crew abzulenken und mit den Gnosia zu gewinnen.',
      en: 'You are allowed to lie — your job is to sow confusion! As AC Follower, you scan as Human to the Engineer & Doctor, but secretly play for the Gnosia: fake roles or scan reports during debates to mislead the Crew and win with the Gnosia.',
    },
  },
  {
    id: 'crew',
    cardId: 'villager',
    gnosiaIcon: 'crew',
    physicalCardName: { de: 'Karte: Dorfbewohner', en: 'Card: Villager' },
    digitalTag: { de: 'Menschliche Rolle', en: 'Human Role' },
    gnosiaRoleName: { de: 'Crew', en: 'Crew Member' },
    digitalRoleName: { de: 'Crew', en: 'Crew Member' },
    team: { de: 'Crew-Team', en: 'Crew Team' },
    teamAccent: 'gold',
    description: {
      de: 'Keine Nachtaktion. Entlarvt tagsüber die Gnosia in der Diskussion und schickt sie per Abstimmung in den Kälteschlaf.',
      en: 'No night ability. Expose the Gnosia during daytime debates and vote them into Cold Sleep.',
    },
  },
];

export const GNOSIA_COPY = {
  de: {
    modeTitle: 'Gnosia-Modus',
    modeSubtitle: 'Mehrtägige Zyklen mit geheimer Phantomdieb-Rolle (Schutzengel / AC-Anhänger)',
    setupPlayers: 'Spieleranzahl',
    setupGnosiaCount: 'Anzahl Gnosia',
    setupDiscussionTime: 'Diskussionszeit',
    setupVoteMode: 'Abstimmung',
    voteModePointing: 'Zeigefinger',
    voteModePointingSub: '5s Countdown & Zeigen',
    voteModeAnonymous: 'Gerät weitergeben',
    voteModeAnonymousSub: 'Anonyme Abstimmung',
    voteModeQr: 'QR-Code (Handys)',
    voteModeQrSub: 'Live auf eigenem Handy',
    setupDeckTitle: 'Kartenset (ohne Mitte)',
    secretRuleNote:
      'Die Karte „Phantomdieb“ wird zu Spielbeginn geheim per Zufall als Schutzengel ODER AC-Anhänger bestimmt — die Rolle bleibt geheim.',
    continueToDeal: 'Weiter zum Austeilen',
    dealTitle: 'Karten austeilen & Spieler',
    dealSubtitle:
      'Jeder Spieler erhält 1 verdeckte Karte (keine Karten in der Mitte). Optional könnt ihr Spielernamen anpassen.',
    startNightZero: 'Nacht 0 starten (Rollen erwachen)',
    nightZeroTitle: 'Nacht 0 — Erwachen',
    nightTitle: (cycle: number) => `Nacht ${cycle}`,
    dayTitle: (cycle: number) => `Tag ${cycle} — Diskussion`,
    voteTitle: (cycle: number) => `Tag ${cycle} — Kälteschlaf`,
    morningTitle: (cycle: number) => `Morgenbericht · Tag ${cycle}`,
    aliveLabel: 'Aktiv',
    coldSleepLabel: 'Kälteschlaf',
    eliminatedLabel: 'Eliminiert',
    btnColdSleepVote: 'Abstimmen (Kälteschlaf)',
    selectColdSleepPrompt: 'Wer erhielt die meisten Stimmen und geht in den Kälteschlaf?',
    noColdSleepOption: 'Gleichstand / Niemand in den Kälteschlaf',
    confirmColdSleep: 'In den Kälteschlaf schicken',
    continueToNight: (cycle: number) => `Weiter zu Nacht ${cycle}`,
    endGameNow: 'Spiel beenden & auflösen',
    guardianAngelName: 'Schutzengel',
    guardianAngelTeam: 'Crew-Team',
    guardianAngelDesc:
      'Schütze jede Nacht 1 aktiven Spieler vor einem Gnosia-Angriff (du darfst nicht dich selbst schützen).',
    acFollowerName: 'AC-Anhänger',
    acFollowerTeam: 'Gnosia-Team',
    acFollowerDesc:
      'Du darfst lügen — dein Job ist es, Verwirrung zu stiften! Du spielst für die Gnosia und gewinnst mit ihnen (auch wenn du sie nicht kennst). Behaupte tagsüber z. B. falsche Rollen oder Befunde — nachts hast du keine Aktion.',
    gnosiaAttackPrompt: 'Wählt 1 aktiven Spieler, der heute Nacht eliminiert wird:',
    guardianProtectPrompt: 'Wähle 1 aktiven Spieler, den du heute Nacht schützt:',
    acDummyPrompt: 'Tarn-Auswahl (hat keine Wirkung — täuscht Geräusche vor):',
    engineerNightPrompt: 'Schau dir heimlich die Karte von 1 aktivem Spieler an.',
    doctorNightPrompt: 'Prüfe geheim auf deinem Handy, ob die in den Kälteschlaf geschickte Person Mensch oder Gnosia war.',
    guardDutyZeroPrompt: 'Pflicht in Nacht 0: Erkennt euren Wachdienst-Partner und meldet in der ersten Nacht / direkt zu Beginn, dass ihr Wachdienst seid — nur so könnt ihr euch als sichere Menschen bestätigen!',
    gnosiaZeroPrompt: 'Öffnet eure Augen und erkennt eure Gnosia-Partner. In Nacht 0 gibt es noch keinen Angriff.',
    phantomZeroPrompt: 'Merke dir deine geheime Rolle für diese gesamte Runde!',
    morningEliminated: (name: string) => `${name} wurde letzte Nacht von den Gnosia eliminiert!`,
    morningProtected: 'Niemand wurde letzte Nacht eliminiert — die Nacht blieb ruhig!',
    morningNightZero: 'Nun sind wir bereit — alle kennen ihre Rollen!',
    startDayBtn: (cycle: number) => `Tag ${cycle} starten`,
    whoWonTitle: 'Wer hat diese Gnosia-Runde gewonnen?',
    crewWinsBtn: 'Crew gewinnt',
    crewWinsDesc: 'Alle Gnosia wurden erfolgreich in den Kälteschlaf geschickt.',
    gnosiaWinsBtn: 'Gnosia gewinnen',
    gnosiaWinsDesc: 'Es gibt mindestens so viele Gnosia wie Crewmitglieder (inkl. AC-Anhänger-Hilfe).',
    secretRevealLabel: 'Geheime Phantomdieb-Rolle dieser Runde:',
    logTitle: 'Rundenverlauf',
    replayGnosia: 'Neue Gnosia-Runde',
    backToSetup: 'Einstellungen ändern',
    minUnit: 'Min',
    skipPhase: 'Weiter',
    closeEyesHeading: 'Augen schließen',
    closeEyesSub: 'Übergang · 5s Pause',
    anonHandoffTitle: 'Gerät weitergeben an',
    anonHandoffBtn: (name: string) => `${name} — Stimme abgeben`,
    anonBallotPrompt: (name: string) => `${name}, wähle geheim jemanden für den Kälteschlaf:`,
    anonConfirmVote: 'Stimme geheim bestätigen',
    anonProgress: (current: number, total: number) => `Stimme ${current} von ${total}`,
    anonRunoffBadge: 'Stichwahl',
    anonTallyTitle: (cycle: number) => `Tag ${cycle} — Abstimmungsergebnis`,
    anonVotesUnit: (n: number) => (n === 1 ? '1 Stimme' : `${n} Stimmen`),
    anonClearWinner: (name: string) => `${name} hat die meisten Stimmen erhalten!`,
    anonTieHeading: 'Gleichstand bei der Abstimmung!',
    anonStartRunoff: 'Stichwahl starten',
    anonSendToColdSleep: (name: string) => `${name} in den Kälteschlaf schicken`,
    anonSwitchManual: 'Direkt auswählen',
  },
  en: {
    modeTitle: 'Gnosia Mode',
    modeSubtitle: 'Multi-cycle rounds with secret Phantom Thief role (Guardian Angel / AC Follower)',
    setupPlayers: 'Player Count',
    setupGnosiaCount: 'Gnosia Count',
    setupDiscussionTime: 'Discussion Time',
    setupVoteMode: 'Voting',
    voteModePointing: 'Pointing',
    voteModePointingSub: '5s Countdown & Point',
    voteModeAnonymous: 'Pass the Screen',
    voteModeAnonymousSub: 'Anonymous Vote',
    voteModeQr: 'QR Code (Phones)',
    voteModeQrSub: 'Live on Each Phone',
    setupDeckTitle: 'Cardset (No Center)',
    secretRuleNote:
      'The “Phantom Thief” card is secretly randomized at game start as either Guardian Angel OR AC Follower — the card name stays hidden.',
    continueToDeal: 'Continue to Dealing',
    dealTitle: 'Deal Cards & Players',
    dealSubtitle:
      'Deal 1 face-down card to each player (no center cards). Optionally edit player names below.',
    startNightZero: 'Start Night 0 (Roles Awaken)',
    nightZeroTitle: 'Night 0 — Awakening',
    nightTitle: (cycle: number) => `Night ${cycle}`,
    dayTitle: (cycle: number) => `Day ${cycle} — Discussion`,
    voteTitle: (cycle: number) => `Day ${cycle} — Cold Sleep`,
    morningTitle: (cycle: number) => `Morning Report · Day ${cycle}`,
    aliveLabel: 'Active',
    coldSleepLabel: 'Cold Sleep',
    eliminatedLabel: 'Eliminated',
    btnColdSleepVote: 'Vote (Cold Sleep)',
    selectColdSleepPrompt: 'Who received the most votes and enters Cold Sleep?',
    noColdSleepOption: 'Tie / Nobody enters Cold Sleep',
    confirmColdSleep: 'Send to Cold Sleep',
    continueToNight: (cycle: number) => `Proceed to Night ${cycle}`,
    endGameNow: 'End Game & Reveal',
    guardianAngelName: 'Guardian Angel',
    guardianAngelTeam: 'Crew Team',
    guardianAngelDesc:
      'Protect 1 active player from a Gnosia attack each night (you cannot protect yourself).',
    acFollowerName: 'AC Follower',
    acFollowerTeam: 'Gnosia Team',
    acFollowerDesc:
      'You are allowed to lie — your job is to sow confusion! You play for the Gnosia and win alongside them (even though you don’t know who they are). Bluff roles or reports during the day — you have no night action.',
    gnosiaAttackPrompt: 'Select 1 active player to eliminate tonight:',
    guardianProtectPrompt: 'Select 1 active player to protect tonight:',
    acDummyPrompt: 'Cover selection (no effect — hides audio/timing cues):',
    engineerNightPrompt: 'Secretly inspect 1 active player’s physical card.',
    doctorNightPrompt: 'Secretly check on your phone whether the person put into Cold Sleep was Human or Gnosia.',
    guardDutyZeroPrompt: 'Mandatory on Night 0: Recognize your Guard Duty partner and declare yourselves as Guard Duty right away so you can vouch for each other as guaranteed Humans!',
    gnosiaZeroPrompt: 'Open your eyes and recognize your fellow Gnosia. No attack happens on Night 0.',
    phantomZeroPrompt: 'Memorize your secret role for this entire round!',
    morningEliminated: (name: string) => `${name} was eliminated by the Gnosia overnight!`,
    morningProtected: 'Nobody was eliminated last night — the ship stayed quiet!',
    morningNightZero: 'Now we are ready — everyone knows their roles!',
    startDayBtn: (cycle: number) => `Start Day ${cycle}`,
    whoWonTitle: 'Who Won This Gnosia Round?',
    crewWinsBtn: 'Crew Wins',
    crewWinsDesc: 'All Gnosia have been sent into Cold Sleep.',
    gnosiaWinsBtn: 'Gnosia Win',
    gnosiaWinsDesc: 'Gnosia equal or outnumber the remaining Crew.',
    secretRevealLabel: 'Secret Phantom Thief role this round:',
    logTitle: 'Cycle Log',
    replayGnosia: 'New Gnosia Round',
    backToSetup: 'Change Settings',
    minUnit: 'min',
    skipPhase: 'Next',
    closeEyesHeading: 'Close Your Eyes',
    closeEyesSub: 'Transition · 5s Timeout',
    anonHandoffTitle: 'Pass the Screen to',
    anonHandoffBtn: (name: string) => `${name} — Cast Vote`,
    anonBallotPrompt: (name: string) => `${name}, secretly choose someone for Cold Sleep:`,
    anonConfirmVote: 'Confirm Secret Vote',
    anonProgress: (current: number, total: number) => `Vote ${current} of ${total}`,
    anonRunoffBadge: 'Runoff Vote',
    anonTallyTitle: (cycle: number) => `Day ${cycle} — Vote Results`,
    anonVotesUnit: (n: number) => (n === 1 ? '1 vote' : `${n} votes`),
    anonClearWinner: (name: string) => `${name} received the most votes!`,
    anonTieHeading: 'The vote is tied!',
    anonStartRunoff: 'Start Runoff Vote',
    anonSendToColdSleep: (name: string) => `Send ${name} to Cold Sleep`,
    anonSwitchManual: 'Select Manually',
  },
} as const;
