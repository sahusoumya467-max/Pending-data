# Firestore Security Specification

## Collections & Data Invariants
1. **`/live_devices/{deviceId}`**:
   - Anonymous, non-PII live device presence for visitors viewing the portal (including static GitHub Pages `https://sahusoumya467-max.github.io/Pending-data/` and preview links).
   - Every document must match `isValidId(deviceId)` (`^[a-zA-Z0-9_-]+$`, 6–128 chars) and `isValidLiveDevice(data)` with strict allowlisted keys (`deviceId`, `role`, `branchLabel`, `deviceType`, `browser`, `pageHost`, `status`, `openedAt`, `lastSeenAt`).
   - `openedAt` and `lastSeenAt` must equal server `request.time` on creation; `openedAt`, `deviceId`, `deviceType`, `browser`, and `pageHost` are immutable on update.
   - Terminal state locking: once `status` transitions from `online` to `offline`, no further updates are permitted.
   - List queries require `status == 'online'` and `limit <= 100` (or verified admin). Deletes are admin-only.
2. **`/users/{userId}`**:
   - Strictly PII-isolated (`isOwner(userId) || isAdmin()` with `email_verified == true`).
   - Role escalation blocked on create (`role == 'viewer'`) and owner update (`role == resource.data.role`).
3. **`/admins/{userId}`**:
   - Read restricted to owner or admin; client writes strictly forbidden (`allow write: if false`).
4. **Global Default-Deny**:
   - `match /{document=**} { allow read, write: if false; }` denies all other collections (including removed chat collections).

## Dirty Dozen Adversarial Payloads (All Must Fail with PERMISSION_DENIED)
1. Shadow field injection (`isAdmin: true`) on `/live_devices/{deviceId}` create.
2. Oversized `deviceId` (>128 chars) or invalid characters (`../evil`) on `/live_devices/{deviceId}`.
3. Spoofed client timestamp (`openedAt: Timestamp.fromMillis(0)`) on `/live_devices/{deviceId}` create.
4. Creating a live device with `status: 'offline'` instead of `'online'`.
5. Mutating immutable `pageHost` or `deviceType` during `/live_devices/{deviceId}` update.
6. Updating a terminal `offline` live device back to `online`.
7. Unbounded `list` query on `/live_devices` without `status == 'online'` or with `limit > 100`.
8. Non-admin `delete` on `/live_devices/{deviceId}`.
9. Unverified admin email spoof (`email: 'sahusoumya467@gmail.com'`, `email_verified: false`).
10. Cross-user PII read (`get /users/{otherUid}`) by non-admin.
11. Self-assigned admin role (`role: 'admin'`) on `/users/{uid}` create or owner update.
12. Read/write to removed `/chat_threads/{branchKey}` collection (caught by global default-deny).
