# Security Specification — Khamar Bondhu (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{uid}` and `/users/{uid}/farms/{farmId}/...` belongs solely to `uid == request.auth.uid` with `email_verified == true`.
2. **Master Gate Parent Check**: No subcollection document under `/farms/{farmId}` can be created, read individually, updated, or deleted unless the parent `/users/{uid}/farms/{farmId}` document exists and belongs to `request.auth.uid`.
3. **Immutable Ownership & Creation Timestamps**: `ownerUid`, `farmId`, and `createdAt` can never be changed after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. **Non-Negative & Bounded Counts**: `initialCount >= 0`, `currentCount >= 0`, `mortality >= 0`, `feedKg >= 0`, `waterLitres >= 0`, `amountMinor >= 0`, `totalAmountMinor >= 0`, and string lengths are strictly bounded.
5. **Terminal Status Lock**: Once a `flock` reaches `status == 'archived'` or a `health_case` reaches `status == 'resolved'`, client updates cannot reopen or mutate core clinical/event fields without an explicit correction event.
6. **Zero Shadow Fields**: Every `create` checks `keys().hasAll(...) && keys().hasOnly(...)` and every `update` uses `affectedKeys().hasOnly(...)` inside action branches wrapped by `isValid[Entity](incoming())`.

## 2. The "Dirty Dozen" Attack Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Farm Read**: Signed-out request reading `/users/userA/farms/farm1`.
2. **Cross-User IDOR Farm Read**: User B (`uidB`) attempting `get` or `list` on `/users/userA/farms/farm1`.
3. **Owner UID Spoofing**: User B creating `/users/userB/farms/farm1` with `ownerUid: "userA"`.
4. **Unverified Email Write**: Signed-in user with `email_verified: false` creating a farm.
5. **Shadow Field Injection (Ghost Field)**: User A creating a farm with extra `{ "isAdmin": true, "verifiedVet": true }` key.
6. **ID Poisoning Attack**: User A creating a flock with document ID `"bad$id/../../../etc"` or >128 chars.
7. **Orphaned Subcollection Write**: User A creating `/users/userA/farms/nonexistentFarm/flocks/flock1`.
8. **Negative Count Poisoning**: User A creating a flock with `currentCount: -5` or `daily_record` with `mortality: -2`.
9. **Client Timestamp Tampering**: User A creating a farm with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
10. **Immutable Field Mutation**: User A updating a flock's `initialCount` or `ownerUid` after creation.
11. **Terminal State Bypass**: User A attempting to mutate `aiAssessment` on a `resolved` health case.
12. **Blanket Unbounded Array Poisoning**: User A submitting `symptoms` array with > 20 items or non-string first element.
