export interface RuleTestCase {
  id: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actor: 'anonymous' | 'unverified' | 'owner' | 'other_user' | 'admin';
  expected: 'ALLOW' | 'DENY';
  rationale: string;
}

export const FIRESTORE_RULE_TEST_MATRIX: RuleTestCase[] = [
  {
    id: 'anon-denied-threads',
    path: '/chat_threads/aska',
    operation: 'get',
    actor: 'anonymous',
    expected: 'DENY',
    rationale: 'Unauthenticated clients cannot read chat threads.',
  },
  {
    id: 'owner-create-own-thread',
    path: '/chat_threads/aska',
    operation: 'create',
    actor: 'owner',
    expected: 'ALLOW',
    rationale: 'Verified user can initialize a branch thread bound to own ownerUid and request.time.',
  },
  {
    id: 'other-user-denied-message-create',
    path: '/chat_threads/aska/messages/msg_1',
    operation: 'create',
    actor: 'other_user',
    expected: 'DENY',
    rationale: 'Master Gate parent get() blocks non-owner non-admin users from posting to another thread.',
  },
  {
    id: 'admin-list-all-threads',
    path: '/chat_threads',
    operation: 'list',
    actor: 'admin',
    expected: 'ALLOW',
    rationale: 'Verified admin (Master) can list all branch chat threads.',
  },
  {
    id: 'owner-heartbeat-live-device',
    path: '/live_devices/dev_123',
    operation: 'update',
    actor: 'owner',
    expected: 'ALLOW',
    rationale: 'Authenticated owner can update status, role, branchLabel, and lastSeenAt.',
  },
  {
    id: 'other-user-denied-live-device',
    path: '/live_devices/dev_123',
    operation: 'get',
    actor: 'other_user',
    expected: 'DENY',
    rationale: 'Non-admin users cannot read another user live device record.',
  },
  {
    id: 'owner-denied-admin-escalation',
    path: '/users/u1',
    operation: 'create',
    actor: 'owner',
    expected: 'DENY',
    rationale: 'Self-registered users cannot set role to admin.',
  },
  {
    id: 'catchall-default-deny',
    path: '/unmatched/doc1',
    operation: 'get',
    actor: 'admin',
    expected: 'DENY',
    rationale: 'Unmatched paths are unconditionally denied.',
  },
];
