import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  GnosiaPlayerStatus,
  GnosiaWinner,
  PhantomSecretRole,
  PlayMode,
  RoleId,
} from '../types/game';

export type GnosiaRoomPhase =
  | 'LOBBY'
  | 'NIGHT'
  | 'MORNING'
  | 'DAY'
  | 'VOTING'
  | 'VOTE_TALLY'
  | 'POST_VOTE'
  | 'OUTCOME'
  | 'SUMMARY';

export type GnosiaRoomNightStep =
  | 'NONE'
  | 'NIGHT_FALL'
  | 'GUARD_DUTY'
  | 'ENGINEER'
  | 'DOCTOR'
  | 'PHANTOM_THIEF'
  | 'GNOSIA';

export type GnosiaCardSelection =
  | 'NONE'
  | RoleId
  | 'doctor'
  | 'guardian_angel'
  | 'guard_duty'
  | 'ac_follower';

export interface GnosiaRoomDoc {
  roomId: string;
  playMode: PlayMode;
  phase: GnosiaRoomPhase;
  nightStep: GnosiaRoomNightStep;
  cycle: number;
  playerCount: number;
  gnosiaCount: number;
  secretPhantomRole: PhantomSecretRole;
  hasGuardianAngel: boolean;
  hasAcFollower: boolean;
  hasDoctor: boolean;
  hasGuardDuty: boolean;
  voteRoundKey: string;
  voteCandidateIds: number[];
  lastMorningEliminated: string;
  lastColdSleepName: string;
  winner: 'NONE' | GnosiaWinner;
}

export interface GnosiaRoomPlayerDoc {
  slotId: number;
  name: string;
  deviceId: string;
  cardRole: GnosiaCardSelection;
  status: GnosiaPlayerStatus;
  nightActionCycle: number;
  nightTargetId: number;
}

export interface GnosiaRoomVoteDoc {
  voteRoundKey: string;
  voterSlotId: number;
  targetSlotId: number;
  deviceId: string;
}

const DEVICE_ID_KEY = 'gnosia_device_id_v1';

export function randomToken(prefix: string, length: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let out = prefix;
  const randomValues = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(randomValues);
    for (let i = 0; i < length; i++) {
      out += chars[randomValues[i] % chars.length];
    }
  } else {
    for (let i = 0; i < length; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  return out;
}

export function shuffleList<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    let rand = Math.random();
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      rand = buf[0] / (0xffffffff + 1);
    }
    const j = Math.floor(rand * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function generateRoomId(): string {
  return randomToken('gn_', 16);
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const created = randomToken('dev_', 16);
    window.localStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  } catch {
    return randomToken('dev_', 16);
  }
}

export function sanitizeName(raw: string, fallback: string): string {
  const trimmed = raw.trim().slice(0, 30);
  return trimmed.length > 0 ? trimmed : fallback.slice(0, 30);
}

export function getPublicJoinBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin;
  if (/^https:\/\/ais-dev-/i.test(origin)) {
    return origin.replace(/^https:\/\/ais-dev-/i, 'https://ais-pre-');
  }
  return origin;
}

export async function createGnosiaRoom(params: {
  roomId: string;
  playMode: PlayMode;
  playerCount: number;
  gnosiaCount: number;
  secretPhantomRole: PhantomSecretRole;
  hasGuardianAngel: boolean;
  hasAcFollower: boolean;
  hasDoctor: boolean;
  hasGuardDuty: boolean;
}): Promise<void> {
  const path = `gnosia_rooms/${params.roomId}`;
  try {
    await setDoc(doc(db, 'gnosia_rooms', params.roomId), {
      roomId: params.roomId,
      playMode: params.playMode,
      phase: 'LOBBY',
      nightStep: 'NONE',
      cycle: 0,
      playerCount: Math.max(1, Math.min(12, params.playerCount)),
      gnosiaCount: Math.max(1, Math.min(3, params.gnosiaCount)),
      secretPhantomRole: params.secretPhantomRole,
      hasGuardianAngel: params.hasGuardianAngel,
      hasAcFollower: params.hasAcFollower,
      hasDoctor: params.hasDoctor,
      hasGuardDuty: params.hasGuardDuty,
      voteRoundKey: '',
      voteCandidateIds: [],
      lastMorningEliminated: '',
      lastColdSleepName: '',
      winner: 'NONE',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGnosiaRoom(
  roomId: string,
  patch: Partial<Omit<GnosiaRoomDoc, 'roomId'>>
): Promise<void> {
  const path = `gnosia_rooms/${roomId}`;
  const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };

  if (patch.playMode !== undefined) cleanPatch.playMode = patch.playMode;
  if (patch.phase !== undefined) cleanPatch.phase = patch.phase;
  if (patch.nightStep !== undefined) cleanPatch.nightStep = patch.nightStep;
  if (patch.cycle !== undefined) cleanPatch.cycle = Math.max(0, Math.min(50, patch.cycle));
  if (patch.playerCount !== undefined) {
    cleanPatch.playerCount = Math.max(1, Math.min(12, patch.playerCount));
  }
  if (patch.gnosiaCount !== undefined) {
    cleanPatch.gnosiaCount = Math.max(1, Math.min(3, patch.gnosiaCount));
  }
  if (patch.secretPhantomRole !== undefined) cleanPatch.secretPhantomRole = patch.secretPhantomRole;
  if (patch.hasGuardianAngel !== undefined) cleanPatch.hasGuardianAngel = patch.hasGuardianAngel;
  if (patch.hasAcFollower !== undefined) cleanPatch.hasAcFollower = patch.hasAcFollower;
  if (patch.hasDoctor !== undefined) cleanPatch.hasDoctor = patch.hasDoctor;
  if (patch.hasGuardDuty !== undefined) cleanPatch.hasGuardDuty = patch.hasGuardDuty;
  if (patch.voteRoundKey !== undefined) {
    cleanPatch.voteRoundKey = patch.voteRoundKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  }
  if (patch.voteCandidateIds !== undefined) {
    cleanPatch.voteCandidateIds = patch.voteCandidateIds
      .filter((id) => Number.isInteger(id) && id >= 1 && id <= 12)
      .slice(0, 12);
  }
  if (patch.lastMorningEliminated !== undefined) {
    cleanPatch.lastMorningEliminated = patch.lastMorningEliminated.slice(0, 40);
  }
  if (patch.lastColdSleepName !== undefined) {
    cleanPatch.lastColdSleepName = patch.lastColdSleepName.slice(0, 40);
  }
  if (patch.winner !== undefined) cleanPatch.winner = patch.winner;

  try {
    await updateDoc(doc(db, 'gnosia_rooms', roomId), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function joinGnosiaRoom(params: {
  roomId: string;
  playerCount: number;
  name: string;
  deviceId: string;
}): Promise<number> {
  const playersPath = `gnosia_rooms/${params.roomId}/players`;
  try {
    const snap = await getDocs(query(collection(db, playersPath), limit(12)));
    const existingPlayers: GnosiaRoomPlayerDoc[] = [];
    snap.forEach((docSnap) => {
      existingPlayers.push(docSnap.data() as GnosiaRoomPlayerDoc);
    });

    const alreadySeated = existingPlayers.find((p) => p.deviceId === params.deviceId);
    if (alreadySeated) {
      const safeName = sanitizeName(params.name, alreadySeated.name);
      await updateDoc(doc(db, playersPath, String(alreadySeated.slotId)), {
        name: safeName,
        updatedAt: serverTimestamp(),
      });
      return alreadySeated.slotId;
    }

    const usedSlots = new Set(existingPlayers.map((p) => p.slotId));
    let freeSlot: number | null = null;
    for (let i = 1; i <= params.playerCount; i++) {
      if (!usedSlots.has(i)) {
        freeSlot = i;
        break;
      }
    }

    if (freeSlot === null) {
      throw new Error('ROOM_FULL');
    }

    const safeName = sanitizeName(params.name, `Spieler ${freeSlot}`);
    await setDoc(doc(db, playersPath, String(freeSlot)), {
      slotId: freeSlot,
      name: safeName,
      deviceId: params.deviceId,
      cardRole: 'NONE',
      status: 'ALIVE',
      nightActionCycle: 0,
      nightTargetId: 0,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return freeSlot;
  } catch (error) {
    if (error instanceof Error && error.message === 'ROOM_FULL') {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, playersPath);
  }
}

export async function updatePlayerCardRole(
  roomId: string,
  slotId: number,
  cardRole: GnosiaCardSelection
): Promise<void> {
  const path = `gnosia_rooms/${roomId}/players/${slotId}`;
  try {
    await updateDoc(doc(db, 'gnosia_rooms', roomId, 'players', String(slotId)), {
      cardRole,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitPlayerNightTarget(
  roomId: string,
  slotId: number,
  cycle: number,
  targetSlotId: number
): Promise<void> {
  const path = `gnosia_rooms/${roomId}/players/${slotId}`;
  try {
    await updateDoc(doc(db, 'gnosia_rooms', roomId, 'players', String(slotId)), {
      nightActionCycle: Math.max(0, Math.min(50, cycle)),
      nightTargetId: Math.max(0, Math.min(12, targetSlotId)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateRoomPlayerByHost(
  roomId: string,
  slotId: number,
  patch: {
    status?: GnosiaPlayerStatus;
    name?: string;
    cardRole?: GnosiaCardSelection;
    nightActionCycle?: number;
    nightTargetId?: number;
  }
): Promise<void> {
  const path = `gnosia_rooms/${roomId}/players/${slotId}`;
  const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.status !== undefined) cleanPatch.status = patch.status;
  if (patch.name !== undefined) cleanPatch.name = sanitizeName(patch.name, `Spieler ${slotId}`);
  if (patch.cardRole !== undefined) cleanPatch.cardRole = patch.cardRole;
  if (patch.nightActionCycle !== undefined) cleanPatch.nightActionCycle = patch.nightActionCycle;
  if (patch.nightTargetId !== undefined) cleanPatch.nightTargetId = patch.nightTargetId;

  try {
    await updateDoc(doc(db, 'gnosia_rooms', roomId, 'players', String(slotId)), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function castSmartphoneVote(params: {
  roomId: string;
  voteRoundKey: string;
  voterSlotId: number;
  targetSlotId: number;
  deviceId: string;
}): Promise<void> {
  const voteId = `${params.voteRoundKey}_p${params.voterSlotId}`;
  const path = `gnosia_rooms/${params.roomId}/votes/${voteId}`;
  try {
    await setDoc(doc(db, 'gnosia_rooms', params.roomId, 'votes', voteId), {
      voteRoundKey: params.voteRoundKey,
      voterSlotId: params.voterSlotId,
      targetSlotId: params.targetSlotId,
      deviceId: params.deviceId,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeRoom(
  roomId: string,
  onData: (room: GnosiaRoomDoc | null) => void,
  onError?: (error: Error) => void
): () => void {
  const path = `gnosia_rooms/${roomId}`;
  return onSnapshot(
    doc(db, 'gnosia_rooms', roomId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      onData(snapshot.data() as GnosiaRoomDoc);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  );
}

export function subscribeRoomPlayers(
  roomId: string,
  onData: (players: GnosiaRoomPlayerDoc[]) => void,
  onError?: (error: Error) => void
): () => void {
  const path = `gnosia_rooms/${roomId}/players`;
  const q = query(collection(db, path), limit(12));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: GnosiaRoomPlayerDoc[] = [];
      snapshot.forEach((docSnap) => {
        list.push(docSnap.data() as GnosiaRoomPlayerDoc);
      });
      list.sort((a, b) => a.slotId - b.slotId);
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export function subscribeRoomVotes(
  roomId: string,
  voteRoundKey: string,
  onData: (votes: GnosiaRoomVoteDoc[]) => void,
  onError?: (error: Error) => void
): () => void {
  const path = `gnosia_rooms/${roomId}/votes`;
  const q = query(
    collection(db, path),
    where('voteRoundKey', '==', voteRoundKey),
    limit(12)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: GnosiaRoomVoteDoc[] = [];
      snapshot.forEach((docSnap) => {
        list.push(docSnap.data() as GnosiaRoomVoteDoc);
      });
      onData(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}
