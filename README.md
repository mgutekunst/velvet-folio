# Velvet Folio

Velvet Folio is a personal reading tracker. Guests keep books in this browser. Readers with an account sync books and covers across devices with Firebase Authentication and Cloud Firestore.

## Local development

Install dependencies:

```bash
bun install
```

Start the Firebase emulators:

```bash
bun run emulators
```

This starts Firebase Authentication on `127.0.0.1:9099`, Cloud Firestore on `127.0.0.1:8080`, and the Emulator UI on `http://127.0.0.1:4000`. The emulators use the demo project `demo-velvet-folio`.

In another terminal, start the Angular dev server:

```bash
bun run start
```

Open `http://localhost:4200`. The development config in `src/environments/environment.ts` connects to the emulators, so local work does not need a Firebase project.

`firebase-tools` 16 needs Java 25. `scripts/firebase.sh` adds Homebrew's `openjdk@25` to `PATH` when it is installed.

## Firebase production setup

The production app uses one Firebase project with Cloud Firestore in Frankfurt (`europe-west3`). These steps connect a project to the app and deploy its security rules.

1. Create the Firebase project and a Web app in the Firebase console.
2. Create the Cloud Firestore database in `europe-west3`. Do not point the app at `demo-velvet-folio`; that project id is for the emulators only.
3. In **Authentication**, enable the **Email/Password** and **Google** sign-in providers.
4. In **Authentication** > **Settings** > **Authorized domains**, add `velvetfolio.pages.dev` and every custom domain that serves the app. Add a Cloudflare Pages preview hostname only while you test sign-in on that deployment. `localhost` is authorized for local development.
5. Copy the Web app config values into `src/environments/environment.prod.ts` and replace the empty `apiKey`, `authDomain`, and `projectId` placeholders. The production file has no `emulators` field, so production builds use the Firebase cloud services. Update the file before running `bun run build`.
6. Deploy Firestore rules from the repository root:

```bash
bunx firebase deploy --only firestore:rules --project <production-project-id>
```

Deployment requires Firebase CLI credentials with permission to deploy rules to that project. `firestore.indexes.json` has no indexes yet. Add indexes to that file before deploying them with `firestore:indexes`.

Keep App Check disabled for now. Configuring App Check enforcement can drop queued writes made offline.

## Architecture

Signed-in libraries use Firebase Authentication and Cloud Firestore with a persistent multi-tab cache. Guests use IndexedDB. See [ADR 0002](docs/adr/0002-firebase-auth-and-firestore-sync.md) for the design and [ADR 0001](docs/adr/0001-device-local-library.md) for the superseded device-local decision. Domain terms are in [CONTEXT.md](CONTEXT.md).

## Legal pages

Every main page links to the German-language Impressum at `/impressum` and the privacy notice at `/datenschutz` through the shared footer. Operator details live in `src/app/legal/legal-info.ts`. Update the privacy notice whenever the app adds a third-party processor, analytics, or optional cookies; the current text states that no analytics or optional cookies are in use.

## ISBN lookup function

ISBN lookup calls the Cloudflare Pages Function at `/api/isbn/:isbn`. The function talks to Google Books with the API key kept server-side.

For local work, put `GOOGLE_BOOKS_KEY=your-key` in `.dev.vars` at the repository root, build the app, and serve it through Wrangler so the function is available:

```bash
bun run build
bunx wrangler pages dev dist/velvet-folio/browser
```

`ng serve` serves only the static app, so lookups report a request failure there.

For deployment, set the key as a Pages secret on the `velvetfolio` project:

```bash
bunx wrangler pages secret put GOOGLE_BOOKS_KEY --project-name=velvetfolio
```

Restrict the key to the Books API with a low quota cap, and add a Cloudflare rate-limiting rule for `/api/isbn/*`.

## Tests and build

Run unit tests:

```bash
bun run test -- --watch=false
```

Run Firestore rules tests:

```bash
bun run test:rules
```

The rules command starts its own Firestore emulator on port 8080. Stop `bun run emulators` first if that port is in use.

Build the production bundle:

```bash
bun run build
```

The production build reads `src/environments/environment.prod.ts`. The build warns when the initial bundle exceeds 500 kB raw.
