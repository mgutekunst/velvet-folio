# VelvetFolio

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.3.0.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## ISBN lookup function

ISBN lookup calls the Cloudflare Pages Function at `/api/isbn/:isbn`. The function talks to Google Books with the API key kept server-side, and deploys together with the static app.

`ng serve` proxies `/api` to the deployed Pages project at `https://velvetfolio.pages.dev`, so lookup works in development once the function is deployed.

To test against the local function instead, put `GOOGLE_BOOKS_KEY=your-key` in `.dev.vars` at the repository root, build the app, and serve it through Wrangler:

```bash
bun run build
bunx wrangler pages dev dist/velvet-folio/browser
```

Wrangler serves the built app and the function together on `http://localhost:8788`. It does not rebuild the app; rerun `bun run build` after frontend changes.

For deployment, set the key as a Pages secret on the `velvetfolio` project:

```bash
bunx wrangler pages secret put GOOGLE_BOOKS_KEY --project-name=velvetfolio
```

Restrict the key to the Books API with a low quota cap, and add a Cloudflare rate-limiting rule for `/api/isbn/*`.

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
