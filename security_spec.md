# Firestore Security Specification

## 1. Access Control Model
- **Default Deny**: Every unmatched path is explicitly denied (`match /{document=**} { allow read, write: if false; }`).
- **Authentication**: All client reads and writes require verified Google authentication (`request.auth != null && request.auth.token.email_verified == true`).
- **Admin Bootstrap**: `sahusoumya467@gmail.com` (verified email) or an existing `/admins/$(request.auth.uid)` marker grants admin access.
- **PII & Location Isolation**:
  - `/users/{userId}`: Only the owning user (`userId == request.auth.uid`) or an admin can read/update. Self-registration strictly requires `role == 'viewer'`. Role changes by non-admins are rejected.
  - `/device_logins/{sessionId}`: Users can create sessions bound to their own `uid` and `userEmail`, update only heartbeat/location fields (`lastSeenAt`, `latitude`, `longitude`, `accuracy`, `status`, `branchScope`), and read/list only their own sessions (`resource.data.uid == request.auth.uid`). Admins can read/list all device login sessions across Nearby, Live Login, and Today Login maps, and delete stale records if needed.
  - `/admins/{userId}`: Client writes are unconditionally denied (`allow write: if false`). Only the user themselves (checking own admin status) or an admin can `get`; `list` is admin-only.

## 2. Invariants & Anti-Tampering ("Dirty Dozen")
1. Unauthenticated reads/writes to any collection are denied.
2. Unverified email tokens are denied.
3. Invalid document IDs (empty, > 128 chars, invalid characters) are rejected via `isValidId()`.
4. Extra/unexpected fields on create or update are rejected via `keys().hasOnly(...)`.
5. Missing required fields on create are rejected via `keys().hasAll(...)`.
6. Spoofing `uid` or `userEmail` to another user on create is rejected.
7. Mutating immutable fields (`uid`, `userEmail`, `createdAt`) on update is rejected.
8. Out-of-range GPS coordinates (`latitude` outside [-90, 90], `longitude` outside [-180, 180], negative or extreme `accuracy`) are rejected.
9. Invalid enums (`deviceType`, `status`, `role`) or malformed `loginDateKey` (non-`YYYY-MM-DD`) are rejected.
10. Backdated or future-dated timestamps are rejected (`createdAt == request.time`, `lastSeenAt == request.time`).
11. Privilege escalation (`role: 'admin'` on `/users/{uid}` create/update, or any write to `/admins/{uid}`) is rejected.
12. Cross-user `list` queries on `/device_logins` or `/users` by non-admin users are rejected (no blanket `allow list: if isSignedIn()`).
