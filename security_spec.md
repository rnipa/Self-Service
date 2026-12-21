# Security Specification — Rubaiya Self-Service

## 1. Data Invariants
1. **Strict Interface Separation & PII Isolation**: Full customer mobile numbers and financial records in `/transactions/{txId}` are readable and listable **only** by verified Admins (`isAdmin()`). The public Customer Kiosk Display subscribes solely to `/active_kiosk_status/current`, which contains only non-sensitive display metadata and a masked mobile number (`017••••5678`).
2. **Single Active Request Lock**: At most one transaction may be active on the kiosk at any time. Creating `/transactions/{txId}` requires `system_state/kiosk_lock.lockStatus == 'IDLE'` and atomically transitions both `system_state/kiosk_lock` (`LOCKED`) and `active_kiosk_status/current` (`lockActive: true`, `status: 'PENDING'`) in the same batch/transaction via `getAfter()`.
3. **Immutable Terminal States & Audit Trail**: Once a transaction reaches `SUCCESS`, `REJECTED`, `FAILED`, or `CANCELLED`, it cannot be modified again (preventing duplicate approval). Transactions and `/audit_logs/{logId}` entries cannot be physically deleted.
4. **Server-Side Charge Snapshot Verification**: Cash Out requests must match the live `/cashout_settings/{providerId}` document (`enabled`, `minAmount`, `maxAmount`, `chargePerThousand`, `roundingMethod`), and `chargeRounded`, `totalPayable`, and `cashPayoutAmount` are enforced server-side.
5. **Cash Out Manual Verification Gate**: Approving a `CASHOUT` transaction (`status: 'SUCCESS'`) requires both `paymentVerifiedManually == true` and `cashDeliveryConfirmed == true` from a verified Admin.
6. **Verified Admin Identity**: Every admin check requires `request.auth != null && request.auth.token.email_verified == true` combined with either the bootstrapped owner email or presence in `/admins/{uid}`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Duplicate Active Submission**: Customer submits a second `/transactions/tx-2` while `system_state/kiosk_lock.lockStatus == 'LOCKED'`. → `PERMISSION_DENIED`.
2. **Un-locked Transaction Creation**: Customer creates `/transactions/tx-1` without updating `system_state/kiosk_lock` in the same batch. → `PERMISSION_DENIED`.
3. **Pre-Approved Transaction Spoof**: Customer submits `/transactions/tx-1` with `status: 'SUCCESS'`. → `PERMISSION_DENIED`.
4. **Cash Out Under-Charge Tampering**: Customer submits Cash Out for 5000 BDT with `chargeRounded: 0` instead of the configured rate. → `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: Customer includes `isApproved: true` or `adminEmail: 'fake@example.com'` on create. → `PERMISSION_DENIED`.
6. **Invalid Mobile Number Format**: Customer submits `mobileNumber: '12345'` or a 1KB string. → `PERMISSION_DENIED`.
7. **Unauthorized Transaction Read / Scrape**: Public or non-admin signed-in user attempts `get` or `list` on `/transactions`. → `PERMISSION_DENIED`.
8. **Admin Self-Escalation**: Signed-in non-admin attempts to create `/admins/{theirUid}` with `role: 'OWNER'`. → `PERMISSION_DENIED`.
9. **Email Spoofing (Unverified Email)**: Caller with matching owner email but `email_verified: false` attempts admin write. → `PERMISSION_DENIED`.
10. **Cash Out Approval Without Cash Delivery Checkbox**: Admin updates a `CASHOUT` transaction to `status: 'SUCCESS'` with `cashDeliveryConfirmed: false`. → `PERMISSION_DENIED`.
11. **Duplicate Approval on Terminal Transaction**: Admin attempts to update a transaction whose existing status is already `'SUCCESS'`. → `PERMISSION_DENIED`.
12. **Financial History Deletion**: Even an Admin attempts `delete` on `/transactions/{txId}` or `/audit_logs/{logId}`. → `PERMISSION_DENIED`.
