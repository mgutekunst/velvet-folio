# Start with a device-local library

Status: Superseded by [ADR 0002](0002-firebase-auth-and-firestore-sync.md)

The first usable library will be guest-first and stored in the browser, with no account, cloud sync, or automatic backup. This keeps book entry useful without login or backend setup, at the cost of cross-device access and recovery if browser data is cleared; keep persistence behind a repository boundary so sync can be added after its requirements are clear.
