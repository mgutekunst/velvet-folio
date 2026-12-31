# Sync the library with Firebase Auth and Firestore

Date: 2026-12-28
Status: Accepted
Supersedes: [ADR 0001](0001-device-local-library.md)

## Context

ADR 0001 kept the library in browser storage and made guest use the first step. A library stored only in one browser does not follow a reader to another device. Clearing browser data erases it. Readers still need an offline library, a local guest option, and a way to move books saved on a device into a new account without duplicates or data loss.

## Decision

Use Firebase Authentication and Cloud Firestore in one production Firebase project with Firestore in Frankfurt (`europe-west3`). The app loads the plain `firebase` SDK lazily with dynamic imports. It does not use AngularFire. Firebase initializes on the first auth call instead of at startup.

Use Firebase Authentication for email and password accounts and Google sign-in. Google sign-in and provider linking use the popup flow because Safari's cross-site storage restrictions drop the redirect result. Email registration supports an optional display name and sends a verification email. Password reset, email verification resend, provider linking, sign-out, and account deletion live on `/account`. The `/welcome` screen keeps guest-first entry. A guest choice flag in local storage lets a visitor continue without an account.

Store each reader's data under these paths:

```text
users/{uid}/books/{bookId}
  title, author?, isbn?, coverUrl?, status,
  totalPages?, currentPage?, createdAt, updatedAt?, completedAt?,
  hasCover?, coverUpdatedAt?

users/{uid}/covers/{bookId}
  image: bytes, updatedAt
```

`bookId` is the client UUID that local books already use. A cover image is a JPEG of at most 500 KB. Covers live in separate documents and load lazily through `BookCoverStore`. `updatedAt` is display-only. Firestore orders writes, and v1 accepts last-write-wins for a single reader's document.

Keep the `BookRepository` boundary with two implementations. `LocalBookRepository` keeps guest books in IndexedDB. `CloudBookRepository` reads and writes Firestore books and covers. `BookStore` selects the repository from the auth state. Signed-in reads use the Firestore snapshot listener with persistent multi-tab cache and `{ includeMetadataChanges: true }`. The store applies saves and deletes optimistically and does not wait for server acknowledgement. The sync banner shows offline, pending, synced, and error states from snapshot metadata and `navigator.onLine`.

Offer after sign-in to add the device's local books to the account. The app offers this once per account, merges by UUID, uploads covers, and writes in batches of at most 450 operations. It clears the guest store only after all writes succeed. The account page keeps a retry action while local books remain, including after a dismissed offer or a failed transfer.

On sign-out, unsubscribe the Firestore listener by clearing the signed-in source, terminate the Firestore client, and clear its IndexedDB persistence. The next sign-in initializes a new client. On account deletion, reauthenticate, delete the user's book and cover documents in batches, clear the local Firestore cache, and then delete the auth user.

Security rules allow a reader to access only `users/{uid}`. They validate title length, reading status, timestamp fields, and cover size. Rules tests run against the Firestore emulator in CI. App Check stays off for now because enforced App Check can drop queued writes made offline.

## Consequences

- A signed-in library follows a reader across devices. Offline reads come from the Firestore cache, and edits made offline sync on reconnect.
- Guest books remain device-local and show a warning. A guest can move them into an account later.
- Signing out removes cached cloud books from the browser before another reader uses the device.
- A first signed-in run without a connection shows an empty library with an offline note. It does not show an error.
- Concurrent edits from two sessions keep the last write for a book. Field-level merge, sharing, and collaborative editing are out of scope.
- Firebase project setup, authorized domains, web config, and rules deployment are manual steps until the production project is connected. README documents the steps.

## Alternatives considered

Keep the library device-local as ADR 0001 decided. This avoids accounts and backend setup, but it cannot satisfy cross-device sync or recovery after browser data is cleared.

Use AngularFire instead of the plain SDK. The app has a small auth and Firestore surface, and the issue requires the plain Firebase SDK. Dynamic imports of the modular SDK keep Firebase out of the initial bundle.

Use a cloud-only library. This loses the offline guest library and the ability to start without sign-in.

Merge changes field by field or use a conflict-free data type. This adds conflict resolution for a single-reader library. Firestore document writes with last-write-wins cover v1.

## References

- GitHub issue #10
- [ADR 0001: Start with a device-local library](0001-device-local-library.md)
- `firestore.rules`
- `src/app/firebase/firebase.ts`
- `src/app/auth/auth.service.ts`
- `src/app/books/book-store.ts`
