import { DeckComposition, Language, PhantomSecretRole, RoleId } from '../types/game';

/**
 * Physical One Night Werewolf cardset mapped to Gnosia Mode (no center cards):
 * Total physical deck = 2 Werewolves, 1 Sorcerer, 1 Phantom Thief, 4 Villagers (8 cards max).
 */
export function getGnosiaDeck(playerCount: number, gnosiaCount: number): DeckComposition {
  const clampedPlayers = Math.max(1, Math.min(8, playerCount));
  const maxGnosia = clampedPlayers === 1 ? 1 : 2;
  const clampedGnosia = Math.max(1, Math.min(maxGnosia, gnosiaCount));

  if (clampedPlayers === 1) {
    return {
      playerCount: 1,
      totalCards: 1,
      centerCards: 0,
      counts: { werewolf: 1, fortune_teller: 0, phantom_thief: 0, villager: 0 },
    };
  }
  if (clampedPlayers === 2) {
    const hasTwoGnosia = clampedGnosia === 2;
    return {
      playerCount: 2,
      totalCards: 2,
      centerCards: 0,
      counts: {
        werewolf: hasTwoGnosia ? 2 : 1,
        fortune_teller: 0,
        phantom_thief: hasTwoGnosia ? 0 : 1,
        villager: 0,
      },
    };
  }
  if (clampedPlayers === 3) {
    const hasTwoGnosia = clampedGnosia === 2;
    return {
      playerCount: 3,
      totalCards: 3,
      centerCards: 0,
      counts: {
        werewolf: hasTwoGnosia ? 2 : 1,
        fortune_teller: hasTwoGnosia ? 0 : 1,
        phantom_thief: 1,
        villager: 0,
      },
    };
  }

  const crewCount = Math.max(1, clampedPlayers - clampedGnosia - 2);

  return {
    playerCount: clampedPlayers,
    totalCards: clampedPlayers,
    centerCards: 0,
    counts: {
      werewolf: clampedGnosia,
      fortune_teller: 1,
      phantom_thief: 1,
      villager: crewCount,
    },
  };
}

export function rollSecretPhantomRole(): PhantomSecretRole {
  return Math.random() < 0.5 ? 'GUARDIAN_ANGEL' : 'AC_FOLLOWER';
}

export interface GnosiaRoleGuideEntry {
  id: string;
  cardId: RoleId;
  physicalCardName: Record<Language, string>;
  gnosiaRoleName: Record<Language, string>;
  team: Record<Language, string>;
  teamAccent: 'gold' | 'crimson' | 'cyan';
  description: Record<Language, string>;
}

export const GNOSIA_ROLE_GUIDE: GnosiaRoleGuideEntry[] = [
  {
    id: 'gnosia',
    cardId: 'werewolf',
    physicalCardName: { de: 'Karte: Werwolf', en: 'Card: Werewolf' },
    gnosiaRoleName: { de: 'Gnosia (Werwolf)', en: 'Gnosia (Werewolf)' },
    team: { de: 'Gnosia-Team', en: 'Gnosia Team' },
    teamAccent: 'crimson',
    description: {
      de: 'Kennt andere Werwölfe und eliminiert jede Nacht 1 Crewmitglied. Gewinnt, sobald es mindestens so viele Werwölfe wie Menschen gibt.',
      en: 'Knows fellow Werewolves and eliminates 1 Crew member each night. Wins once Gnosia equal or outnumber Humans.',
    },
  },
  {
    id: 'engineer',
    cardId: 'fortune_teller',
    physicalCardName: { de: 'Karte: Zauberer', en: 'Card: Sorcerer' },
    gnosiaRoleName: { de: 'Engineer', en: 'Engineer' },
    team: { de: 'Crew-Team', en: 'Crew Team' },
    teamAccent: 'gold',
    description: {
      de: 'Darf jede Nacht heimlich die Karte von 1 lebenden Spieler prüfen, um herauszufinden, ob diese Person Werwolf oder Mensch ist.',
      en: 'Each night, secretly checks 1 living player’s card to learn whether they are a Werewolf or Human.',
    },
  },
  {
    id: 'phantom_guardian_angel',
    cardId: 'phantom_thief',
    physicalCardName: {
      de: 'Karte: Phantom Thief (Zufallsrolle 1 von 2)',
      en: 'Card: Phantom Thief (Random Role 1 of 2)',
    },
    gnosiaRoleName: {
      de: 'Phantom Thief — Guardian Angel',
      en: 'Phantom Thief — Guardian Angel',
    },
    team: {
      de: 'Crew-Team · Geheim per Zufall gewählt',
      en: 'Crew Team · Secretly chosen at random',
    },
    teamAccent: 'cyan',
    description: {
      de: 'Die Karte heißt weiterhin „Phantom Thief“, damit niemand weiß, welche Rolle aktiv ist. Als Guardian Angel wählst du jede Nacht heimlich 1 aktiven Spieler (nicht dich selbst), der vor dem Werwolf-Angriff dieser Nacht geschützt wird.',
      en: 'The card stays named “Phantom Thief” so nobody knows which role is active. As Guardian Angel, secretly protect 1 active player each night (not yourself) from the Werewolf attack.',
    },
  },
  {
    id: 'phantom_ac_follower',
    cardId: 'phantom_thief',
    physicalCardName: {
      de: 'Karte: Phantom Thief (Zufallsrolle 2 von 2)',
      en: 'Card: Phantom Thief (Random Role 2 of 2)',
    },
    gnosiaRoleName: {
      de: 'Phantom Thief — AC Follower',
      en: 'Phantom Thief — AC Follower',
    },
    team: {
      de: 'Gnosia-Team · Geheim per Zufall gewählt',
      en: 'Gnosia Team · Secretly chosen at random',
    },
    teamAccent: 'crimson',
    description: {
      de: 'Die Karte heißt weiterhin „Phantom Thief“. Als AC Follower bist du selbst ein Mensch (und wirst vom Engineer als Mensch erkannt), spielst aber heimlich für die Werwölfe — du kennst sie nicht, stiftest tagsüber Verwirrung, lügst oder gibst dich als falscher Engineer aus und gewinnst nur mit ihnen.',
      en: 'The card stays named “Phantom Thief”. As AC Follower, you are Human (scanned as Human by the Engineer), but secretly help the Werewolves win — you don’t know who they are, so lie, bluff as Engineer, and sow chaos during debates.',
    },
  },
  {
    id: 'crew',
    cardId: 'villager',
    physicalCardName: { de: 'Karte: Dorfbewohner', en: 'Card: Villager' },
    gnosiaRoleName: { de: 'Crew', en: 'Crew' },
    team: { de: 'Crew-Team', en: 'Crew Team' },
    teamAccent: 'gold',
    description: {
      de: 'Keine Nachtaktion. Entlarvt tagsüber die Werwölfe in der Diskussion und schickt sie per Abstimmung in den Cold Sleep.',
      en: 'No night ability. Expose the Werewolves during daytime debates and vote them into Cold Sleep.',
    },
  },
];

export const GNOSIA_COPY = {
  de: {
    modeTitle: 'Gnosia Modus',
    modeSubtitle: 'Mehrtägige Zyklen mit geheimer Phantom-Thief-Rolle (Guardian Angel / AC Follower)',
    setupPlayers: 'Spieleranzahl',
    setupGnosiaCount: 'Anzahl Gnosia',
    setupDiscussionTime: 'Diskussionszeit',
    setupVoteMode: 'Abstimmung',
    voteModePointing: 'Zeigefinger',
    voteModePointingSub: '5s Countdown & Zeigen',
    voteModeAnonymous: 'Pass the Screen',
    voteModeAnonymousSub: 'Anonyme Abstimmung',
    voteModeQr: 'QR-Code (Handys)',
    voteModeQrSub: 'Live auf eigenem Handy',
    setupDeckTitle: 'Kartenset (ohne Mitte)',
    secretRuleNote:
      'Die Karte „Phantom Thief“ wird zu Spielbeginn geheim per Zufall als Guardian Angel ODER AC Follower bestimmt — der Name bleibt geheim.',
    continueToDeal: 'Weiter zum Austeilen',
    dealTitle: 'Karten austeilen & Spieler',
    dealSubtitle:
      'Jeder Spieler erhält 1 verdeckte Karte (keine Karten in der Mitte). Optional könnt ihr Spielernamen anpassen.',
    startNightZero: 'Nacht 0 starten (Rollen erwachen)',
    nightZeroTitle: 'Nacht 0 — Erwachen',
    nightTitle: (cycle: number) => `Nacht ${cycle}`,
    dayTitle: (cycle: number) => `Tag ${cycle} — Diskussion`,
    voteTitle: (cycle: number) => `Tag ${cycle} — Cold Sleep`,
    morningTitle: (cycle: number) => `Morgenbericht · Tag ${cycle}`,
    aliveLabel: 'Aktiv',
    coldSleepLabel: 'Cold Sleep',
    eliminatedLabel: 'Eliminiert',
    btnColdSleepVote: 'Abstimmen (Cold Sleep)',
    selectColdSleepPrompt: 'Wer erhielt die meisten Stimmen und geht in den Cold Sleep?',
    noColdSleepOption: 'Gleichstand / Niemand in Cold Sleep',
    confirmColdSleep: 'In Cold Sleep schicken',
    continueToNight: (cycle: number) => `Weiter zu Nacht ${cycle}`,
    endGameNow: 'Spiel beenden & auflösen',
    guardianAngelName: 'Guardian Angel',
    guardianAngelTeam: 'Crew-Team',
    guardianAngelDesc:
      'Schütze jede Nacht 1 aktiven Spieler vor einem Gnosia-Angriff (du darfst nicht dich selbst schützen).',
    acFollowerName: 'AC Follower',
    acFollowerTeam: 'Gnosia-Team',
    acFollowerDesc:
      'Du spielst für die Gnosia und gewinnst mit ihnen — aber du kennst sie nicht. Tippe zur Tarnung beliebig oder warte ab.',
    gnosiaAttackPrompt: 'Wählt 1 aktiven Spieler, der heute Nacht eliminiert wird:',
    guardianProtectPrompt: 'Wähle 1 aktiven Spieler, den du heute Nacht schützt:',
    acDummyPrompt: 'Tarn-Auswahl (hat keine Wirkung — täuscht Geräusche vor):',
    engineerNightPrompt: 'Schau dir heimlich die Karte von 1 aktivem Spieler an.',
    gnosiaZeroPrompt: 'Öffnet eure Augen und erkennt eure Gnosia-Partner. In Nacht 0 gibt es noch keinen Angriff.',
    phantomZeroPrompt: 'Merke dir deine geheime Rolle für diese gesamte Runde!',
    morningEliminated: (name: string) => `${name} wurde letzte Nacht von den Gnosia eliminiert!`,
    morningProtected: 'Niemand wurde letzte Nacht eliminiert — die Nacht blieb ruhig!',
    morningNightZero: 'Nun sind wir bereit — alle kennen ihre Rollen!',
    startDayBtn: (cycle: number) => `Tag ${cycle} starten`,
    whoWonTitle: 'Wer hat diese Gnosia-Runde gewonnen?',
    crewWinsBtn: 'Crew gewinnt',
    crewWinsDesc: 'Alle Gnosia wurden erfolgreich in den Cold Sleep geschickt.',
    gnosiaWinsBtn: 'Gnosia gewinnen',
    gnosiaWinsDesc: 'Es gibt mindestens so viele Gnosia wie Crewmitglieder (inkl. AC Follower-Hilfe).',
    secretRevealLabel: 'Geheime Phantom-Thief-Rolle dieser Runde:',
    logTitle: 'Rundenverlauf',
    replayGnosia: 'Neue Gnosia-Runde',
    backToSetup: 'Einstellungen ändern',
    minUnit: 'Min',
    skipPhase: 'Weiter',
    closeEyesHeading: 'Augen schließen',
    closeEyesSub: 'Übergang · 5s Pause',
    anonHandoffTitle: 'Gerät weitergeben an',
    anonHandoffBtn: (name: string) => `${name} — Stimme abgeben`,
    anonBallotPrompt: (name: string) => `${name}, wähle geheim jemanden für den Cold Sleep:`,
    anonConfirmVote: 'Stimme geheim bestätigen',
    anonProgress: (current: number, total: number) => `Stimme ${current} von ${total}`,
    anonRunoffBadge: 'Stichwahl',
    anonTallyTitle: (cycle: number) => `Tag ${cycle} — Abstimmungsergebnis`,
    anonVotesUnit: (n: number) => (n === 1 ? '1 Stimme' : `${n} Stimmen`),
    anonClearWinner: (name: string) => `${name} hat die meisten Stimmen erhalten!`,
    anonTieHeading: 'Gleichstand bei der Abstimmung!',
    anonStartRunoff: 'Stichwahl starten',
    anonSendToColdSleep: (name: string) => `${name} in Cold Sleep schicken`,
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
      'You win alongside the Gnosia — without knowing who they are. Tap any button as cover or wait quietly.',
    gnosiaAttackPrompt: 'Select 1 active player to eliminate tonight:',
    guardianProtectPrompt: 'Select 1 active player to protect tonight:',
    acDummyPrompt: 'Cover selection (no effect — hides audio/timing cues):',
    engineerNightPrompt: 'Secretly inspect 1 active player’s physical card.',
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
