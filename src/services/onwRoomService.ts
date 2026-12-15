import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase';
import { Language, OutcomeType, RoleId } from '../types/game';
import { tr } from '../utils/i18n';
import {
  getOrCreateDeviceId,
  randomToken,
  sanitizeName,
} from './gnosiaRoomService';

export type OnwRoomPhase =
  | 'LOBBY'
  | 'DEALT'
  | 'NIGHT'
  | 'DAWN'
  | 'DAY'
  | 'VOTING'
  | 'SUMMARY';

export type OnwRoomNightStep =
  | 'NONE'
  | 'NIGHT_FALL'
  | 'FORTUNE_TELLER'
  | 'WEREWOLF'
  | 'PHANTOM_THIEF'
  | 'INTERMISSION';

export type OnwRoleSelection = 'NONE' | RoleId;

export interface OnwRoomDoc {
  roomId: string;
  phase: OnwRoomPhase;
  nightStep: OnwRoomNightStep;
  playerCount: number;
  roundNumber: number;
  centerRoles: RoleId[];
  thiefActorSlotId: number;
  thiefSwapSlotId: number;
  seerDone: boolean;
  outcome: 'NONE' | OutcomeType;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OnwRoomPlayerDoc {
  slotId: number;
  name: string;
  deviceId: string;
  initialRole: OnwRoleSelection;
  ready: boolean;
  joinedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OnwRoomVoteDoc {
  roundNumber: number;
  voterSlotId: number;
  targetSlotId: number; // 0 = Peaceful Village (no one), 1..7 = player slotId
  deviceId: string;
  createdAt?: Timestamp;
}

export interface OnwVoteDetail {
  voterSlotId: number;
  voterName: string;
  targetSlotId: number;
  targetName: string;
}

export interface OnwTargetTally {
  targetSlotId: number; // 0 = Peaceful Village
  targetName: string;
  count: number;
  voters: string[];
  eliminated: boolean;
}

export interface OnwDigitalEvaluation {
  outcome: OutcomeType;
  finalRoles: Record<number, RoleId>;
  initialRoles: Record<number, RoleId>;
  centerRoles: RoleId[];
  thiefActorSlotId: number;
  thiefSwapSlotId: number;
  eliminatedSlotIds: number[];
  voteDetails: OnwVoteDetail[];
  tallies: OnwTargetTally[];
  noWerewolfAmongPlayers: boolean;
}

const ONW_ROOMS_COLLECTION = 'onw_rooms';

export function generateOnwRoomId(): string {
  return randomToken('onw_', 16);
}

export async function createOnwRoom(
  roomId: string,
  playerCount: number,
  roundNumber = 1
): Promise<void> {
  const clampedCount = Math.max(2, Math.min(7, playerCount));
  const ref = doc(db, ONW_ROOMS_COLLECTION, roomId);
  await setDoc(ref, {
    roomId,
    phase: 'LOBBY',
    nightStep: 'NONE',
    playerCount: clampedCount,
    roundNumber: Math.max(1, Math.min(99, roundNumber)),
    centerRoles: [],
    thiefActorSlotId: 0,
    thiefSwapSlotId: 0,
    seerDone: false,
    outcome: 'NONE',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function updateOnwRoom(
  roomId: string,
  patch: Partial<
    Pick<
      OnwRoomDoc,
      | 'phase'
      | 'nightStep'
      | 'playerCount'
      | 'roundNumber'
      | 'centerRoles'
      | 'thiefActorSlotId'
      | 'thiefSwapSlotId'
      | 'seerDone'
      | 'outcome'
    >
  >
): Promise<void> {
  const ref = doc(db, ONW_ROOMS_COLLECTION, roomId);
  await updateDoc(ref, {
    ...patch,
    updatedAt: serverTimestamp(),
  });
}

export async function joinOnwRoom(
  roomId: string,
  rawName: string
): Promise<OnwRoomPlayerDoc> {
  const deviceId = getOrCreateDeviceId();
  const name = sanitizeName(rawName, '');
  if (!name) {
    throw new Error('NAME_REQUIRED');
  }

  const roomRef = doc(db, ONW_ROOMS_COLLECTION, roomId);
  const roomSnap = await getDoc(roomRef);
  if (!roomSnap.exists()) {
    throw new Error('ROOM_NOT_FOUND');
  }
  const room = roomSnap.data() as OnwRoomDoc;

  const playersCol = collection(db, ONW_ROOMS_COLLECTION, roomId, 'players');
  const existingSnap = await getDocs(query(playersCol, limit(7)));
  const existingPlayers = existingSnap.docs.map((d) => d.data() as OnwRoomPlayerDoc);

  // Re-join same device -> update name cleanly
  const mine = existingPlayers.find((p) => p.deviceId === deviceId);
  if (mine) {
    const myRef = doc(db, ONW_ROOMS_COLLECTION, roomId, 'players', String(mine.slotId));
    await updateDoc(myRef, {
      name,
      updatedAt: serverTimestamp(),
    });
    return { ...mine, name };
  }

  // Find next free slot 1..playerCount
  const usedSlots = new Set(existingPlayers.map((p) => p.slotId));
  let freeSlot = -1;
  for (let s = 1; s <= room.playerCount; s++) {
    if (!usedSlots.has(s)) {
      freeSlot = s;
      break;
    }
  }
  if (freeSlot === -1) {
    throw new Error('ROOM_FULL');
  }

  const slotRef = doc(db, ONW_ROOMS_COLLECTION, roomId, 'players', String(freeSlot));
  const payload = {
    slotId: freeSlot,
    name,
    deviceId,
    initialRole: 'NONE' as OnwRoleSelection,
    ready: false,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(slotRef, payload);

  return {
    slotId: freeSlot,
    name,
    deviceId,
    initialRole: 'NONE',
    ready: false,
  };
}

export async function updateOnwPlayerByHost(
  roomId: string,
  slotId: number,
  patch: Partial<Pick<OnwRoomPlayerDoc, 'name' | 'initialRole' | 'ready'>>
): Promise<void> {
  const ref = doc(db, ONW_ROOMS_COLLECTION, roomId, 'players', String(slotId));
  await updateDoc(ref, {
    ...patch,
    updatedAt: serverTimestamp(),
  });
}

export async function markOnwPlayerReady(
  roomId: string,
  slotId: number,
  ready = true
): Promise<void> {
  const ref = doc(db, ONW_ROOMS_COLLECTION, roomId, 'players', String(slotId));
  await updateDoc(ref, {
    ready,
    updatedAt: serverTimestamp(),
  });
}

export async function submitOnwSeerDone(roomId: string): Promise<void> {
  await updateOnwRoom(roomId, { seerDone: true });
}

export async function submitOnwThiefSwap(
  roomId: string,
  thiefActorSlotId: number,
  thiefSwapSlotId: number
): Promise<void> {
  await updateOnwRoom(roomId, {
    thiefActorSlotId,
    thiefSwapSlotId,
  });
}

export async function castOnwVote(
  roomId: string,
  roundNumber: number,
  voterSlotId: number,
  targetSlotId: number
): Promise<void> {
  const deviceId = getOrCreateDeviceId();
  const voteId = `r${roundNumber}_p${voterSlotId}`;
  const ref = doc(db, ONW_ROOMS_COLLECTION, roomId, 'votes', voteId);
  await setDoc(ref, {
    roundNumber,
    voterSlotId,
    targetSlotId,
    deviceId,
    createdAt: serverTimestamp(),
  });
}

export function subscribeOnwRoom(
  roomId: string,
  onData: (room: OnwRoomDoc | null) => void,
  onError?: (err: Error) => void
): () => void {
  const ref = doc(db, ONW_ROOMS_COLLECTION, roomId);
  return onSnapshot(
    ref,
    (snap) => {
      onData(snap.exists() ? (snap.data() as OnwRoomDoc) : null);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeOnwPlayers(
  roomId: string,
  onData: (players: OnwRoomPlayerDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const colRef = collection(db, ONW_ROOMS_COLLECTION, roomId, 'players');
  const q = query(colRef, limit(7));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as OnwRoomPlayerDoc)
        .sort((a, b) => a.slotId - b.slotId);
      onData(list);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeOnwVotes(
  roomId: string,
  onData: (votes: OnwRoomVoteDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const colRef = collection(db, ONW_ROOMS_COLLECTION, roomId, 'votes');
  const q = query(colRef, limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as OnwRoomVoteDoc);
      onData(list);
    },
    (err) => {
      onError?.(err);
    }
  );
}

/**
 * Pure official Akihisa Okui One Night Werewolf (ワンナイト人狼) evaluation:
 * - Applies Phantom Thief swap (if thiefActorSlotId > 0 and thiefSwapSlotId > 0)
 * - Tallies votes (targetSlotId = 0 means Peaceful Village / No execution)
 * - If all players get at most 1 vote (1-1-1 tie) OR Peaceful Village wins -> nobody eliminated
 * - Otherwise, player(s) tied for highest votes (>= 2) are eliminated
 * - If >= 1 Werewolf is among players:
 *     - At least 1 Werewolf eliminated -> WEREWOLVES_DEFEATED (Human Team wins)
 *     - No Werewolf eliminated -> WEREWOLVES_WIN (Werewolf Team wins)
 * - If 0 Werewolves are among players (both in center):
 *     - Nobody eliminated -> PEACEFUL_VILLAGE (Human Team wins)
 *     - At least 1 innocent eliminated -> WEREWOLVES_WIN (Human Team loses)
 */
export function computeOnwEvaluation(
  room: OnwRoomDoc,
  players: OnwRoomPlayerDoc[],
  votes: OnwRoomVoteDoc[],
  lang: Language
): OnwDigitalEvaluation {
  const initialRoles: Record<number, RoleId> = {};
  const finalRoles: Record<number, RoleId> = {};
  const nameBySlot: Record<number, string> = {};

  players.forEach((p) => {
    const role: RoleId = p.initialRole === 'NONE' ? 'villager' : p.initialRole;
    initialRoles[p.slotId] = role;
    finalRoles[p.slotId] = role;
    nameBySlot[p.slotId] = p.name;
  });

  if (
    room.thiefActorSlotId > 0 &&
    room.thiefSwapSlotId > 0 &&
    finalRoles[room.thiefActorSlotId] &&
    finalRoles[room.thiefSwapSlotId]
  ) {
    const tmp = finalRoles[room.thiefActorSlotId];
    finalRoles[room.thiefActorSlotId] = finalRoles[room.thiefSwapSlotId];
    finalRoles[room.thiefSwapSlotId] = tmp;
  }

  const peacefulLabel = tr(lang, {
    de: 'Friedliches Dorf (Niemand)',
    en: 'Peaceful Village (No One)',
    fr: 'Village Paisible (Personne)',
    ja: '平和村（誰も選ばない）',
    it: 'Villaggio Pacifico (Nessuno)',
    es: 'Aldea Pacífica (Nadie)',
  });
  const roundVotes = votes.filter((v) => v.roundNumber === room.roundNumber);

  const voteDetails: OnwVoteDetail[] = roundVotes
    .map((v) => ({
      voterSlotId: v.voterSlotId,
      voterName: nameBySlot[v.voterSlotId] ?? `#${v.voterSlotId}`,
      targetSlotId: v.targetSlotId,
      targetName:
        v.targetSlotId === 0
          ? peacefulLabel
          : nameBySlot[v.targetSlotId] ?? `#${v.targetSlotId}`,
    }))
    .sort((a, b) => a.voterSlotId - b.voterSlotId);

  const votersByTarget = new Map<number, string[]>();
  voteDetails.forEach((vd) => {
    const list = votersByTarget.get(vd.targetSlotId) ?? [];
    list.push(vd.voterName);
    votersByTarget.set(vd.targetSlotId, list);
  });

  const peacefulVotes = votersByTarget.get(0)?.length ?? 0;
  let maxPlayerVotes = 0;
  players.forEach((p) => {
    const c = votersByTarget.get(p.slotId)?.length ?? 0;
    if (c > maxPlayerVotes) maxPlayerVotes = c;
  });

  let eliminatedSlotIds: number[] = [];
  const isAllSingleVoteTie = maxPlayerVotes === 1 && peacefulVotes === 0 && roundVotes.length >= 2;

  if (maxPlayerVotes > 0 && peacefulVotes <= maxPlayerVotes && !isAllSingleVoteTie) {
    if (maxPlayerVotes >= 2 || roundVotes.length === 1) {
      eliminatedSlotIds = players
        .filter((p) => (votersByTarget.get(p.slotId)?.length ?? 0) === maxPlayerVotes)
        .map((p) => p.slotId);
    }
  }

  const eliminatedSet = new Set(eliminatedSlotIds);

  const tallies: OnwTargetTally[] = [];
  if (peacefulVotes > 0) {
    tallies.push({
      targetSlotId: 0,
      targetName: peacefulLabel,
      count: peacefulVotes,
      voters: votersByTarget.get(0) ?? [],
      eliminated: false,
    });
  }
  players.forEach((p) => {
    const voters = votersByTarget.get(p.slotId) ?? [];
    if (voters.length > 0) {
      tallies.push({
        targetSlotId: p.slotId,
        targetName: p.name,
        count: voters.length,
        voters,
        eliminated: eliminatedSet.has(p.slotId),
      });
    }
  });
  tallies.sort((a, b) => b.count - a.count || a.targetSlotId - b.targetSlotId);

  const werewolvesAmongPlayers = players.filter((p) => finalRoles[p.slotId] === 'werewolf');
  const noWerewolfAmongPlayers = werewolvesAmongPlayers.length === 0;
  const eliminatedWerewolf = eliminatedSlotIds.some((id) => finalRoles[id] === 'werewolf');

  let outcome: OutcomeType;
  if (noWerewolfAmongPlayers) {
    outcome = eliminatedSlotIds.length === 0 ? 'PEACEFUL_VILLAGE' : 'WEREWOLVES_WIN';
  } else {
    outcome = eliminatedWerewolf ? 'WEREWOLVES_DEFEATED' : 'WEREWOLVES_WIN';
  }

  return {
    outcome,
    finalRoles,
    initialRoles,
    centerRoles: room.centerRoles,
    thiefActorSlotId: room.thiefActorSlotId,
    thiefSwapSlotId: room.thiefSwapSlotId,
    eliminatedSlotIds,
    voteDetails,
    tallies,
    noWerewolfAmongPlayers,
  };
}
