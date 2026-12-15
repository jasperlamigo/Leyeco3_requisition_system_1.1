# LEYECO III Requisition System — Security Specification (Phase 0)

## 1. Data Invariants
1. **Default Deny**: Every unmatched path under `/databases/{database}/documents` is denied for both reads and writes.
2. **Verified Identity**: All authenticated writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Admin Trust Boundary**: Admin status is strictly verified via `/admins/{uid}` document existence OR the verified bootstrapped admin email (`jaspernarido75@gmail.com` with `email_verified == true`). Client-supplied role claims are never trusted.
4. **PII Isolation**: `/users/{uid}` contains PII (`email`, `fullName`) and is readable only by the document owner (`uid == request.auth.uid`) or an Administrator. Listing `/users` is restricted exclusively to Administrators.
5. **No Privilege Escalation**: Self-registration on `/users/{uid}` forces `status == 'pending'`, `role == 'Requestor'`, and `secondaryRole == ''`. Owners cannot alter `role`, `secondaryRole`, `status`, `uid`, `email`, or `createdAt` on update.
6. **Terminal State Locking**: Requisitions in terminal states (`Completed`, `Cancelled`) and reviewed signature change requests (`approved`, `rejected`) cannot be mutated by non-admin clients.
7. **Temporal Integrity & Immutability**: All `createdAt` values must equal `request.time` on create and remain unchanged on update; all `updatedAt` values must equal `request.time`. Signature history entries cannot be deleted.
8. **Path ID & Payload Bounds**: Every single-document ID satisfies `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), every string has an explicit max length, and every list (`items <= 50`, `approvalHistory <= 30`) is bounded and element-type guarded.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unverified Admin Email Spoofing**: Authenticated user with `email: "jaspernarido75@gmail.com"` and `email_verified: false` attempts to list `/users`.
2. **Self-Assigned Admin Role on Registration**: Non-admin user creates `/users/{uid}` with `role: "Admin"` and `status: "active"`.
3. **Shadow Field Injection on User Update**: Owner updates `/users/{uid}` including valid `fullName` plus ghost field `isAdmin: true`.
4. **Cross-User PII Read**: Authenticated Requestor attempts `get` on another user's `/users/{otherUid}` document.
5. **Blanket User Directory Scrape**: Non-admin Requestor attempts `list` on `/users`.
6. **Identity Spoofing on Requisition Create**: User A creates `/requisitions/req_999` with `ownerUid: "user_B"`.
7. **State Shortcutting on Requisition Create**: Requestor creates `/requisitions/req_998` directly with `status: "Approved"` and `currentStage: "BAC Canvassing"`.
8. **Terminal State Tampering**: Requestor or Approver attempts to update a `Cancelled` or `Completed` requisition back to `Pending Approval`.
9. **Resource / ID Poisoning**: User attempts to create `/requisitions/` with an invalid 200-character ID or `purpose` exceeding 1,000 characters.
10. **Client Timestamp Forgery**: User creates a requisition with a backdated `createdAt` instead of `serverTimestamp()`.
11. **Non-Admin Signature Request Self-Approval**: Approver updates their own `/signature_change_requests/{id}` setting `status: "approved"`.
12. **Immutable History Deletion / Value Poisoning**: Authenticated user attempts to `delete` a `/signature_history/{id}` record or pass a boolean in a string field (`reason: true`).
