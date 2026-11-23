# Firestore Security Specification (Chat & Live Device Presence)

## 1. Access Control Model
- **Default Deny**: Global catch-all denies all unmatched paths (`match /{document=**} { allow read, write: if false; }`).
- **Verified Authentication**: All client reads and writes require verified Google Auth (`request.auth != null && request.auth.token.email_verified == true`).
- **Admin Bootstrap**: `sahusoumya467@gmail.com` (verified email) or an existing `/admins/$(request.auth.uid)` marker grants Master/Admin Firestore access across all branch threads and live devices.
- **Collection Rules**:
  - `/chat_threads/{branchKey}`: Thread owner (`resource.data.ownerUid == request.auth.uid`) or Admin can `get`, `list`, and `update` preview fields (`lastMessage`, `lastSenderRole`, `lastSenderLabel`, `updatedAt`). Authenticated users can create a thread bound to their own `ownerUid`.
  - `/chat_threads/{branchKey}/messages/{messageId}`: Master Gate (`get()` on parent `/chat_threads/$(branchKey)`) verifies the caller is either the parent thread's `ownerUid` or an Admin before allowing `get`/`create`. List queries enforce `resource.data.senderUid == request.auth.uid || isAdmin()` without O(n) `get()` lookups.
  - `/live_devices/{deviceId}`: Device owner (`resource.data.uid == request.auth.uid`) or Admin can read, list, create, and update heartbeat/status fields (`role`, `branchLabel`, `status`, `lastSeenAt`).
  - `/users/{userId}`: Strict PII isolation (`isOwner(userId) || isAdmin()`), self-registration forced to `role == 'viewer'`.
  - `/admins/{userId}`: Client writes strictly `false`.

## 2. Dirty Dozen Invariants
1. Unauthenticated access to any path is denied.
2. Unverified email accounts are denied.
3. Invalid IDs (`branchKey`, `messageId`, `deviceId`, `userId`) are rejected by `isValidId()` / `isValidBranchKey()`.
4. Shadow/extra fields are rejected by `keys().hasOnly(...)`.
5. Missing required fields are rejected by `keys().hasAll(...)`.
6. Spoofing `ownerUid`, `senderUid`, or `uid` to another user is rejected.
7. Oversized messages (> 1000 chars) or labels (> 80 chars) are rejected.
8. Mutating immutable fields (`createdAt`, `openedAt`, `ownerUid`, `uid`, `branchKey`) on update is rejected.
9. Backdated/forged timestamps are rejected via `request.time` equality.
10. Privilege escalation (`role: 'admin'` on `/users` or writing `/admins`) is rejected.
11. Cross-user `list` queries on `/chat_threads`, `/messages`, `/live_devices`, or `/users` by non-admins are rejected.
12. Creating a message in a thread owned by another user (unless Admin) is rejected by the Master Gate parent `get()` check.
