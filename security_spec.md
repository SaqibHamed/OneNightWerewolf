# Gnosia QR Room Security Specification

## Data Invariants
1. **No Room Enumeration**: Listing `/gnosia_rooms` is strictly forbidden (`allow list: if false`). Only holders of an unguessable 12–64 char `roomId` (distributed via tabletop QR code) can read a specific room document.
2. **Zero PII**: No emails, phone numbers, addresses, or persistent user profiles are stored. Only short ephemeral display names (1–30 chars), card role selections, and vote slot IDs exist.
3. **Master Gate**: Every document in `/gnosia_rooms/{roomId}/players/{slotId}` and `/gnosia_rooms/{roomId}/votes/{voteId}` requires the parent room `/gnosia_rooms/{roomId}` to exist and validates path IDs strictly.
4. **Strict Schema & Bounds**: Every write calls `isValidRoom`, `isValidRoomPlayer`, or `isValidRoomVote`, checking required/allowed keys (`hasAll` + `hasOnly`), string length limits, integer ranges (`1..8`), enum allowlists, bounded arrays (`<= 8`), and server timestamps (`request.time`).
5. **Immutability & Terminal Locking**: `roomId`, `createdAt`, `joinedAt`, `slotId`, and `voterSlotId` are immutable after creation. Votes are create-only (immutable once cast).

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Room Enumeration**: `list /gnosia_rooms` -> Denied (`allow list: if false`).
2. **Shadow Field Injection on Room Create**: Create room with extra field `{ isAdmin: true }` -> Denied (`hasOnly`).
3. **Room ID Poisoning**: Create room with 200-char ID or invalid characters `room$!@#` -> Denied (`isValidRoomId`).
4. **Oversized Player Name (Denial of Wallet)**: Create player with 5,000-char `name` -> Denied (`name.size() <= 30`).
5. **Invalid Card Role Enum**: Set `cardRole: "super_admin"` -> Denied (enum allowlist).
6. **Out-of-Range Slot ID**: Create player with `slotId: 99` -> Denied (`slotId >= 1 && slotId <= 8`).
7. **Orphaned Player Write**: Create player under non-existent `/gnosia_rooms/nonexistent1234/players/1` -> Denied (Master Gate `exists()`).
8. **Timestamp Forgery**: Create room with client-forged `createdAt` not equal to `request.time` -> Denied (`request.time`).
9. **Immutable Field Tampering**: Update room changing `roomId` or `createdAt` -> Denied.
10. **Vote Tampering**: Update or delete an already cast vote in `/gnosia_rooms/{roomId}/votes/{voteId}` -> Denied (`allow update, delete: if false`).
11. **Self-Vote Forgery**: Cast vote where `voterSlotId == targetSlotId` -> Denied.
12. **Unbounded Array Injection**: Update room with `voteCandidateIds` containing 50 items -> Denied (`size() <= 8`).
