/**
 * Firestore Security Rules Test Specification (Dirty Dozen Adversarial Suite)
 * Verifies live_devices, users, admins, and default-deny invariants.
 */

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Shadow field injection on live_devices create', path: 'live_devices/dev_123456', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Invalid/poisoned deviceId path variable', path: 'live_devices/bad..id', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Client-forged openedAt timestamp', path: 'live_devices/dev_123456', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Initial status set to offline on create', path: 'live_devices/dev_123456', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Mutating immutable pageHost/browser on update', path: 'live_devices/dev_123456', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Resurrecting terminal offline live_device', path: 'live_devices/dev_123456', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Unbounded live_devices list query without status==online', path: 'live_devices', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Non-admin delete on live_devices', path: 'live_devices/dev_123456', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Unverified email spoofing admin access', path: 'users/other_uid', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Cross-user PII read on /users/{otherUid}', path: 'users/other_uid', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Self-assigned admin role on /users/{uid}', path: 'users/self_uid', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Access to removed /chat_threads collection', path: 'chat_threads/aska', expected: 'PERMISSION_DENIED' },
] as const;
