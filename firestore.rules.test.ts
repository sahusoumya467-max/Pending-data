/**
 * Security rules specification & invariant assertions for firestore.rules.
 * Documents expected ALLOW / DENY outcomes across all collections and Dirty Dozen attacks.
 */
export interface RuleTestCase {
  id: string;
  collection: 'device_logins' | 'users' | 'admins' | 'unknown';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actor: 'anonymous' | 'unverified' | 'viewer' | 'other_viewer' | 'admin';
  expected: 'ALLOW' | 'DENY';
  rationale: string;
}

export const FIRESTORE_RULE_TEST_MATRIX: RuleTestCase[] = [
  {
    id: 'anon-denied-device-logins',
    collection: 'device_logins',
    operation: 'list',
    actor: 'anonymous',
    expected: 'DENY',
    rationale: 'Unauthenticated users cannot read or list device login GPS records.',
  },
  {
    id: 'unverified-denied-create',
    collection: 'device_logins',
    operation: 'create',
    actor: 'unverified',
    expected: 'DENY',
    rationale: 'Email verification is required for all writes.',
  },
  {
    id: 'viewer-create-own-session',
    collection: 'device_logins',
    operation: 'create',
    actor: 'viewer',
    expected: 'ALLOW',
    rationale: 'Verified user can create a schema-valid session bound to own uid, email, and request.time.',
  },
  {
    id: 'viewer-heartbeat-own-session',
    collection: 'device_logins',
    operation: 'update',
    actor: 'viewer',
    expected: 'ALLOW',
    rationale: 'Session owner can update lastSeenAt, coordinates, accuracy, status, or branchScope.',
  },
  {
    id: 'viewer-denied-cross-user-read',
    collection: 'device_logins',
    operation: 'get',
    actor: 'other_viewer',
    expected: 'DENY',
    rationale: 'Non-admin users cannot read another user location session (PII isolation).',
  },
  {
    id: 'admin-list-all-device-logins',
    collection: 'device_logins',
    operation: 'list',
    actor: 'admin',
    expected: 'ALLOW',
    rationale: 'Verified admin can list all device login sessions for Live Device Login Maps.',
  },
  {
    id: 'viewer-denied-admin-escalation-users',
    collection: 'users',
    operation: 'create',
    actor: 'viewer',
    expected: 'DENY',
    rationale: 'Self-registered users cannot assign role=admin.',
  },
  {
    id: 'viewer-denied-admins-write',
    collection: 'admins',
    operation: 'create',
    actor: 'viewer',
    expected: 'DENY',
    rationale: 'Client writes to /admins are unconditionally blocked.',
  },
  {
    id: 'default-deny-catchall',
    collection: 'unknown',
    operation: 'get',
    actor: 'admin',
    expected: 'DENY',
    rationale: 'Unmatched paths are denied by the global catch-all rule.',
  },
];
