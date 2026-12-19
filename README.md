# Kepler Plugin SDK

Build plugins for [Kepler](https://github.com/cheetahbyte/kepler), a native macOS launcher. Your plugin runs as JavaScriptCore: no DOM, no Node, just a bundled script the app hands to JSC. The host gives you `fetch`, `XMLHttpRequest`, and `console`. Everything else is on you.

## Example Projects

- [Their Time Plugin](https://github.com/orbiq-one/kepler-their-time/)
- [Github Issue Plugin](https://github.com/orbiq-one/kepler-github-issues/)

## Quick start

Scaffold a new project and install the SDK:

```bash
mkdir my-plugin && cd my-plugin
pnpm init
pnpm add @kepler-app/plugin-sdk
pnpm add -D tsup typescript
```

Drop in a minimal `src/index.ts`:

```ts
import { definePlugin, Command, Icon, Action } from "@kepler-app/plugin-sdk";

export default definePlugin({
  metadata: {
    id: "com.example.hello",
    name: "Hello World",
    version: "1.0.0",
    author: "Your Name",
    icon: Icon.sfSymbol("hand.wave"),
  },
  searchModes: [
    Command.search({
      id: "greet",
      title: "Say Hello",
      keywords: ["greeting", "hi"],
      shortcutPrefix: "h",
      run(query, ctx) {
        const name = query.raw || "World";
        return [{ id: "hello", title: `Hello, ${name}!`, action: Action.copy(`Hello, ${name}!`) }];
      },
    }),
  ],
});
```

Your `tsconfig.json` needs no DOM types since you're in a JSC host:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022"],
    "types": [],
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["src", "node_modules/@kepler-app/plugin-sdk/runtime.d.ts"]
}
```

Bundling to IIFE is mandatory. Kepler expects a global `KeplerPlugin` object.
The SDK CLI bundles your script and writes `manifest.json` with a single command:

```bash
kepler-plugin bundle src/index.ts --out "$HOME/Library/Application Support/Kepler/Plugins/my-plugin.keplugin"
```

If your plugin includes images or other assets, pass an `--assets` directory:

```bash
kepler-plugin bundle src/index.ts --out "$HOME/Library/Application Support/Kepler/Plugins/my-plugin.keplugin" --assets assets
```

This copies everything inside `assets/` into the plugin bundle, so
`Icon.asset("icons/avatar.png")` resolves to
`my-plugin.keplugin/icons/avatar.png` at runtime.

You still need a `tsup.config.ts` so you can run `tsup` directly for faster iteration:

```ts
// tsup.config.ts
import { defineConfig } from "tsup";
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["iife"],
  globalName: "KeplerPlugin",
  outDir: `${process.env.HOME}/Library/Application Support/Kepler/Plugins/my-plugin.keplugin`,
  dts: false,
  clean: true,
  bundle: true,
  noExternal: [/@kepler-app\/plugin-sdk/],
});
```

For the fastest setup, add this to your `package.json` scripts:

```json
{
  "scripts": {
    "build": "kepler-plugin bundle src/index.ts --out \"$HOME/Library/Application Support/Kepler/Plugins/my-plugin.keplugin\"",
    "dev": "tsup --watch"
  }
}
```

That's it. Kepler picks up plugins from `~/Library/Application Support/Kepler/Plugins/` by scanning for `.keplugin` bundles that contain both `manifest.json` and `index.js`.

## How a plugin is structured

A plugin is a default-exported object from `definePlugin()`. It has two layers:

**Metadata** is the static description. `id`, `name`, `version`, `author`, `icon`, capabilities the CLI infers from your contributions, `settings`, `permissions`, and `networkUrls`. This gets serialized into `manifest.json` and tells Kepler who you are and what you need.

**Contributions** describe what your plugin does: `searchModes`, `searchProviders`, `fileSearchProviders`, `dictationProviders`, `widgets`, and `lookAhead`. Search modes and look-ahead need `id`, `title`, and `run()`. Global providers and widgets also need `match()`. File search providers need `id`, `title`, and `run()`, without `match()`. Dictation providers need `id`, `title`, and `transcribe()`.

The CLI reads your TypeScript source, detects which contributions you've defined, and writes a `manifest.json` with the right `capabilities` flags. You don't manually set `hasSearchMode: true`. If you have `searchModes`, it's on.

## Metadata

Everything the app needs before it runs your code:

```ts
metadata: {
  id: "com.example.myplugin",     // reverse-DNS, must be unique
  name: "My Plugin",              // shown in settings and the plugin list
  version: "1.0.0",              // semver
  author: "Your Name",
  description: "Does a thing",   // optional, shown in settings
  icon: Icon.sfSymbol("star"),   // SF Symbol, emoji, or HTTPS URL. Omit for default.
  permissions: ["network"],      // what the plugin may access
  networkUrls: ["api.example.com"], // domains fetch() is allowed to reach
  settings: [ ... ],             // user-configurable values, see settings section
  shortcuts: [ ... ],            // search prefixes and global hotkeys, see shortcuts section
}
```

Capabilities are inferred by the CLI. You can override them explicitly by setting `capabilities` inside `metadata`, but you almost never need to:

```ts
capabilities: {
  hasSearchMode: true,        // inferred from searchModes
  isSearchProvider: true,     // inferred from searchProviders
  isFileSearchProvider: true, // inferred from fileSearchProviders (optional)
  isDictationProvider: true,  // inferred from dictationProviders (optional)
  hasWidget: true,            // inferred from widgets
  lookAhead: true,            // inferred from lookAhead
}
```

## Search modes

A search mode is an explicit activation surface. Users type a slash-prefix like `/tz ` or pick the mode from the search mode list. Once activated, your plugin owns the launcher until the user dismisses it.

Each search mode can declare a `shortcutPrefix`, a word the user types after `/` to jump straight into that mode. The space is required after the prefix, so `/tz ` activates but `/tz` with no space doesn't. This means short prefixes like `f` don't collide with plugins that start with `foobar`.

```ts
searchModes: [
  Command.search({
    id: "files",
    title: "Files",
    keywords: ["find", "search"],
    shortcutPrefix: "f",
    run(query, ctx) {
      // query.raw   - the text the user typed
      // query.tokens - lowercase whitespace-split tokens
      // ctx.now     - ISO 8601 timestamp
      // ctx.locale  - e.g. "en_US"
      // ctx.settings - resolved setting values keyed by setting id
      return results;
    },
  }),
]
```

A search mode can set a `placeholder` string, shown in the search bar while that mode is active. When omitted, Kepler falls back to `Search <name>…`.

```ts
Command.search({
  id: "files",
  title: "Files",
  shortcutPrefix: "f",
  placeholder: "Search files by name…",
  run(query, ctx) { return results; },
})
```

A single plugin can expose multiple search modes with different shortcut prefixes. `Command.search()` is just an identity helper. It returns whatever you pass in, giving you autocomplete.

To mix list rows with inline widgets or galleries, implement `sectionedResults` on the search mode. Kepler calls it first and falls back to `run()` when it returns nothing.

```ts
Command.search({
  id: "emoji",
  title: "Emoji",
  sectionedResults(query, ctx) {
    return [{
      id: "results",
      title: "Emoji",
      rows: [
        { type: "list", item: { id: "wave", title: "Wave", action: Action.copy("👋") } },
        {
          type: "gallery",
          gallery: {
            id: "grid",
            layout: "grid",          // or "horizontal"; always 4 columns
            items: [{
              id: "fire",
              title: "Fire",
              preview: { type: "text", value: "🔥" },
              action: Action.copy("🔥"),
            }],
          },
        },
      ],
    }];
  },
  run: () => [],
})
```

Gallery previews: `text`, `code`, `image`, `icon`, `fileIcon`, `none`. Section header actions are not executed.

## Search providers

Global search providers contribute results to Kepler's unfiltered results list. They run in the background and should only return items when they're confident the query is relevant.

The match function is required. If it is missing or returns `Match.none()`, Kepler never calls `run`. `match` receives only the query — no context object is passed.

Optional descriptor fields `priorityBias` (number) and `supportsTabResults` (boolean) are emitted to `manifest.json` when set.

```ts
import { Provider, Match } from "@kepler-app/plugin-sdk";

searchProviders: [
  Provider.results({
    id: "docs",
    title: "Docs Search",
    match(query) {
      if (query.raw.length < 3) return Match.none();
      if (query.raw.match(/^doc|^wiki/i)) return Match.strong();
      return Match.none();
    },
    async run(query, ctx, match) {
      const docs = await fetch(`https://docs.example.com/search?q=${encodeURIComponent(query.raw)}`)
        .then(r => r.json());
      return docs.map(doc => ({
        id: doc.url,
        title: doc.title,
        subtitle: doc.snippet,
        action: Action.url(doc.url),
      }));
    },
  }),
],
```

`Match` is a simple helper:

```ts
Match.none()          // skip this provider entirely
Match.weak(data?)     // 0.25 confidence
Match.medium(data?)   // 0.5 confidence
Match.strong(data?)   // 0.8 confidence
Match.exact(data?)    // 1.0 confidence
```

## File search providers

Declare `fileSearchProviders` to supply files to Kepler's existing File Search feature:

```ts
import { FileSearch } from "@kepler-app/plugin-sdk";

fileSearchProviders: [
  FileSearch.provider({
    id: "files",
    title: "Example index",
    async run(query, ctx, { limit }) {
      return {
        files: [{ path: "/Users/example/report.pdf", isDirectory: false, score: 100 }].slice(0, limit),
        status: "ready",
      };
    },
  }),
],
```

Each contribution requires `id`, `title`, and `run`; it doesn't use `match`.
The CLI emits `id` and `title` descriptors and infers `isFileSearchProvider`.
The collection and capability are optional, so older manifests remain valid.

Return `FileSearchResponse`: `files`, optional `status`, and optional `message`.
Each file has an absolute local `path`, `isDirectory`, and optional finite `score`.
Omitted status means `ready`; other statuses are `indexing` and `unavailable`.
Honor `limit` and preserve the backend's result order. Kepler uses supplied scores or ordered fallback scores.
Kepler owns file icons, presentation, and actions; don't return JavaScript row actions.
An empty query can check readiness without searching.

## Dictation providers

Declare `dictationProviders` to add speech-to-text services to Kepler Dictation. Each provider appears in Settings > Dictation as `<title> — <plugin name>`. Kepler records the audio, and after the user finishes it calls `transcribe` once with the whole recording. There is no live streaming; plugin providers don't show text while the user speaks.

```ts
import { Dictation } from "@kepler-app/plugin-sdk";

metadata: {
  permissions: ["network"],
  networkUrls: ["openai.com"],
  settings: [{ id: "apiKey", title: "API Key", kind: "secureText", defaultValue: "" }],
},
dictationProviders: [
  Dictation.provider({
    id: "whisper",
    title: "Whisper",
    privacyTitle: "Your voice is sent to OpenAI",
    privacySummary: "When you finish dictating, the recording is sent to OpenAI using your API key.",
    supportsPrompt: true,
    pricePerMinute: 0.003,
    async transcribe(request, ctx) {
      const apiKey = ctx.settings.apiKey as string;
      if (!apiKey) return { error: "apiKeyMissing" };
      const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}` },
        multipart: [
          { name: "model", value: "gpt-4o-mini-transcribe" },
          ...(request.language ? [{ name: "language", value: request.language }] : []),
          ...(request.prompt ? [{ name: "prompt", value: request.prompt }] : []),
          { name: "file", filename: "audio.wav", contentType: request.mimeType, base64: request.audioBase64 },
        ],
        timeoutMs: 30000,
      });
      if (res.status === 401) return { error: "apiKeyRejected" };
      if (!res.ok) return { error: "serviceUnavailable", message: `OpenAI returned ${res.status}` };
      return { text: (await res.json<{ text: string }>()).text };
    },
  }),
],
```

For APIs that take the audio as the raw request body (such as Deepgram), send it with `bodyBase64`:

```ts
const res = await fetch("https://api.deepgram.com/v1/listen?smart_format=true", {
  method: "POST",
  headers: { Authorization: `Token ${apiKey}`, "Content-Type": request.mimeType },
  bodyBase64: request.audioBase64,
  timeoutMs: 30000,
});
```

`transcribe(request, ctx)` receives a `DictationRequest`:

| Field | Value |
|-------|-------|
| `audioBase64` | The whole recording, standard base64 |
| `mimeType` | Currently always `audio/wav` (16-bit PCM, mono) |
| `sampleRate` | Currently always `24000` |
| `language` | ISO 639-1 code (`en`, `de`, `fr`, `es`, `ja`), omitted for automatic detection |
| `vocabulary` | Words and names to recognize, possibly empty |
| `prompt` | The user's prompt, only when `supportsPrompt` is true and it is nonempty |

Return the transcript as a string or `{ text }`, or `{ error, message? }` with `error` set to `apiKeyMissing`, `apiKeyRejected`, or `serviceUnavailable`. A nonempty `message` replaces the default error text. If `transcribe` throws, rejects, or doesn't settle within 35 seconds, the user sees a generic "service unavailable" error, so return `{ error, message }` for failures the user can act on.

Each contribution requires `id`, `title`, and `transcribe`. `privacyTitle` and `privacySummary` are shown in Settings and default to a notice that audio is sent to your plugin. `pricePerMinute` (USD per minute of audio) feeds Kepler's estimated-cost statistics. `description` is written to the manifest but not currently shown. The CLI infers `isDictationProvider`.

The recording is uncompressed WAV, about 2.9 MB per minute (3.8 MB as base64). Binary uploads are limited to 25 MiB, about 8.5 minutes of audio.

## Widgets

Widgets are inline resolved views drawn below the search bar. Kepler calls `match()`, then `run()`, and renders the result inline. Widget matching is advisory: `run` still executes with `Match.none()` when `match` does not match, so return `null` from `run` when the query isn't relevant.

`priorityBias` is decoded from the manifest; ranking uses `confidence`.

```ts
import { Widget, Confidence, Match } from "@kepler-app/plugin-sdk";

widgets: [
  Widget.inline({
    id: "convert",
    title: "Unit Converter",
    priorityBias: 0.1,
    match(query) {
      if (query.raw.match(/^\d+\s*(usd|eur|cm|in)/i)) return Match.exact();
      return Match.none();
    },
    run(query, ctx, match) {
      const result = convert(query.raw);
      return {
        confidence: Confidence.exact,
        view: {
          type: "conversion",
          sectionTitle: "Unit Conversion",
          leftMain: "100 USD",
          leftSub: "US Dollar",
          rightMain: "92 EUR",
          rightSub: "Euro",
          centerLabel: "→",
        },
      };
    },
  }),
],
```

Three view types are supported:

A **conversion** shows two labeled values with an arrow between them. Good for currency, units, timezone conversions.

```ts
{ type: "conversion", sectionTitle, icon?, leftMain, leftSub?, rightMain, rightSub?, centerLabel? }
```

A **value** shows a title/value pair. Good for lookups, calculations, status displays.

```ts
{ type: "value", sectionTitle, icon?, title, value, subtitle? }
```

A **message** shows freeform text. Good for status, tips, or when nothing else fits.

```ts
{ type: "message", sectionTitle, icon?, title, message }
```

Confidence constants:

```ts
Confidence.exact   // 1.0 - the query unambiguously matches this widget
Confidence.strong  // 0.8 - highly likely match
Confidence.medium  // 0.5 - reasonable match
Confidence.weak    // 0.25 - plausible but not certain
```

## Look ahead

Look-ahead contributions populate Kepler's upcoming-items strip. `title` is required. Each contribution is invoked independently, so a plugin can provide multiple feeds. `kind` must be `calendar`, `weather`, `reminder`, `timer`, or `plugin`. `icon` is an SF Symbol name, not a composite `PluginIcon`. JavaScript look-ahead items have no click, swipe, or timer controls.

```ts
import { LookAhead } from "@kepler-app/plugin-sdk";

lookAhead: [
  LookAhead.items({
    id: "upcoming",
    title: "Upcoming",
    shortcutPrefix: "upcoming",
    run(ctx) {
      return [{
        id: "ev1",
        title: "Meeting at 2pm",
        subtitle: "in 30 min",
        icon: "calendar",
        kind: "calendar",
        startDate: "2026-07-18T14:00:00Z",
      }];
    },
  }),
]
```

## Context

Every `run()` receives a context object. (`match()` on search providers and widgets does not — it gets the query only.)

```ts
ctx.locale       // string, e.g. "en_US"
ctx.now          // string, ISO 8601 timestamp of current time
ctx.settings     // Record<string, string | number | boolean | Array<Record<string, string>>>
                 // resolved setting values, keyed by setting id. Falls back to each setting's defaultValue
ctx.storage      // PluginStorage, see the Storage section below
ctx.appleScript  // AppleScript bridge — requires the "appleScript" permission
ctx.process      // Subprocess bridge — requires the "process" permission
ctx.notify("Saved")
ctx.notifications.show("Saved", { systemImage: "checkmark.circle.fill" })
```

`fetch()` is available as a global. No import needed. It's a polyfill provided by the host, not the browser version. It returns a `KeplerResponse` with `ok`, `status`, `headers` (as a plain object), `.text()`, and `.json()`. No `Blob`, no `FormData`, no streaming. Request bodies are text/JSON (`body`), raw bytes as base64 (`bodyBase64`), or multipart form data (`multipart`); see Networking.

`XMLHttpRequest` is also available globally, with the same network permission/domain gating as `fetch`. Async only — synchronous requests throw. There is no `onprogress`. Use it for libraries that expect XHR rather than `fetch`.

## Settings

Plugins can declare user-configurable settings. Values are readable in `ctx.settings.<id>` at runtime and fall back to each setting's `defaultValue` when the user hasn't changed them.

```ts
settings: [
  { id: "apiKey", title: "API Key", description: "Your service API key.", kind: "secureText", defaultValue: "" }, // Keychain
  { id: "maxResults", title: "Max Results", kind: "number", defaultValue: 10, min: 1, max: 100, step: 1 },
  { id: "theme", title: "Theme", kind: "picker", defaultValue: "auto", options: [
    { id: "auto", title: "System" },
    { id: "light", title: "Light" },
    { id: "dark", title: "Dark" },
  ]},
  { id: "enabled", title: "Enabled", kind: "toggle", defaultValue: true },
  { id: "endpoint", title: "Endpoint", kind: "text", defaultValue: "https://api.example.com" },
  { id: "people", title: "People", kind: "objectList", itemTitle: "Person", defaultValue: [], fields: [
    { id: "name", title: "Name", kind: "text", placeholder: "Laura", required: true },
    { id: "location", title: "Location", kind: "place", placeholder: "Berlin, Germany", required: true },
  ]},
]
```

The `place` field kind is special. When the user picks a location, Kepler resolves it through MapKit and enriches the stored object with `City`, `Country`, `CountryCode`, and `TimeZone` suffixes on the field ID. So if your field is `location`, you get `locationCity`, `locationCountry`, `locationCountryCode`, and `locationTimeZone` alongside the raw `location` value.

## Shortcuts

Plugins can declare keyboard shortcuts — search prefixes or global hotkeys — to quickly activate features. Declare them in `metadata.shortcuts`:

```ts
import { Shortcut } from "@kepler-app/plugin-sdk";

metadata: {
  shortcuts: [
    Shortcut.activateSearchMode(
      Shortcut.searchPrefix("g", "GitHub", "gh"),
      "issue_search"
    ),
    Shortcut.globalHotkey("open", "Open Kepler", "space", ["command", "option"], {
      description: "Open the launcher from anywhere",
    }),
  ],
}
```

Search prefix shortcuts let users type a word after `/` to jump into a specific search mode. For example, if a search mode has prefix `gh`, typing `/gh ` (with a trailing space) activates it immediately.

Global hotkey shortcuts register system-wide keyboard shortcuts. The `key` is a lowercase key name (`"a"`–`"z"`, `"0"`–`"9"`, `"space"`, `"return"`, `"escape"`, `"tab"`, `"delete"`, `"f1"`–`"f12"`, `"upArrow"`, `"downArrow"`, `"leftArrow"`, `"rightArrow"`). Modifiers are an array of `"command"`, `"option"`, `"shift"`, or `"control"`.

`Shortcut.activateSearchMode` takes an optional third argument `{ requiresSelectedText: true }`. Kepler stores the flag, though frontmost selected text capture is currently limited to the built-in Spellcheck plugin. A JavaScript plugin still activates its search mode; `query.raw` is not filled with the selection.

```ts
Shortcut.activateSearchMode(
  Shortcut.globalHotkey("translate", "Translate Selection", "t", ["command", "shift"]),
  "translate",
  { requiresSelectedText: true }
)
```

## Storage

Plugins have a private key-value store that persists across launches. Each plugin only sees its own keys. Values are JSON only: strings, numbers, booleans, null, arrays, and plain objects. Functions, Dates, and circular references are not supported.

Use it for caches, recent selections, and other non-sensitive state your plugin needs to remember:

```ts
run(query, ctx) {
  const cached = ctx.storage.get<{ updatedAt: string; items: string[] }>("cache");
  if (cached && cached.updatedAt === ctx.now.slice(0, 10)) {
    return cached.items.map(id => ({ id, title: id, action: Action.open(id) }));
  }

  const items = fetchItems(query.raw);
  ctx.storage.set("cache", { updatedAt: ctx.now.slice(0, 10), items });
  return items.map(id => ({ id, title: id, action: Action.open(id) }));
}
```

The API is intentionally small:

```ts
ctx.storage.get(key: string): T | null     // read a value, null if missing
ctx.storage.set(key: string, value: T)      // write a value, overwrites existing (10 MiB per-plugin quota)
ctx.storage.delete(key: string)             // remove a key, no-op if missing
```

Storage is not the same as `settings`. Settings are user-controlled values that appear in Kepler's preferences UI. Storage is plugin-controlled state that the user never sees. Do not store secrets in plain text; the store is not encrypted.

## Icons

Icons can be SF Symbols, emoji, HTTPS image URLs, bundle-local assets, or composites:

```ts
import { Icon } from "@kepler-app/plugin-sdk";

Icon.sfSymbol("magnifyingglass")           // any SF Symbol name
Icon.emoji("🔌")                           // single emoji character
Icon.url("https://example.com/icon.png")   // remote image, cached by Kepler
Icon.asset("icons/github.png")             // image bundled in the .keplugin directory
Icon.appIcon("/Applications/Safari.app")   // macOS application icon
Icon.rounded(Icon.url("https://..."))      // clip the icon to a circle
Icon.withBadge(                             // overlay a badge icon on the bottom-right
  Icon.url("https://unavatar.io/x/laura"),
  Icon.emoji("🇩🇪"),
)
```

`Icon.asset` paths are relative to the `.keplugin` bundle. The image file must exist in the output directory next to `index.js` and `manifest.json`. Absolute paths and `../` traversal are rejected for security. Supported formats: PNG, JPEG, TIFF, GIF, HEIC.

## Actions and results

Search providers and search mode `run()` functions return arrays of `PluginListItem` objects:

```ts
import { Action, Accessory } from "@kepler-app/plugin-sdk";

{
  id: "unique-id",          // stable identifier, used for ranking and dedup
  title: "Result Title",    // primary line
  subtitle: "Context info", // secondary line, optional
  icon: Icon.sfSymbol("star"),
  action: Action.open("/Applications/Safari.app"),  // open a file or app
  accessory: Accessory.text("42"),                  // right-aligned label
}
```

Six action types:

```ts
Action.open("/path/to/file")                       // open a file or application
Action.copy("text to copy")                        // copy to clipboard
Action.url("https://...")                          // open in default browser
Action.appleScript('tell app "Music" to playpause') // run AppleScript
Action.copyImage("/absolute/path/to/image.png")    // copy image bytes to the clipboard
Action.searchMode("outdated", { query: "git" })    // open one of this plugin's own search modes
```

Pass `{ keepOpen: true }` as the second argument to any action to keep Kepler visible. When the action belongs to the plugin whose search mode is active, Kepler reruns the current query after executing the action. Global search results aren't automatically refreshed:

```ts
Action.appleScript('tell app "Music" to playpause', { keepOpen: true })
```

`Action.appleScript` requires `metadata.permissions: ["appleScript"]`. Without it, the action is ignored. macOS may show an Automation permission prompt the first time the script targets a specific app.

For ad-hoc AppleScript execution from your `run()` body (not tied to a user action), use `ctx.appleScript.run(script)` instead. It returns a promise and works identically to `Action.appleScript` under the hood.

Four accessory types:

```ts
Accessory.text("42")                   // plain text
Accessory.keyboardShortcut("⌘K")       // shows as a keyboard shortcut badge
Accessory.badge("Enter")               // shows as a small badge
Accessory.toggle(true)                 // shows a native on/off state
```

## Networking

Plugins that make HTTP requests must declare the `network` permission and list allowed domains:

```ts
metadata: {
  permissions: ["network"],
  networkUrls: ["api.example.com", "cdn.example.com"],
}
```

Domains are validated by the CLI and enforced by the host. Declare registrable domains only (no protocols, paths, IP addresses, `.local` names, or public suffixes like `com`, `co.uk`, or `github.io`; `localhost` / loopback is only allowed during local development). Subdomains are automatically allowed, so listing `github.com` covers `api.github.com` too. Redirects are also checked against the allowlist.

Both `fetch` and `XMLHttpRequest` share the same 10-second default timeout, 5 MiB response limit, and permission/domain gating. `fetch` rejects invalid URLs and network, DNS, or TLS failures; HTTP responses outside 200–299 still resolve, so check `res.ok`. Its `text()` and `json()` body readers return real promises. The returned object is a host-provided `KeplerResponse`, not the browser `Response`. Headers are a plain object (`res.headers["content-type"]`), not a `Headers` instance. Calling `abort()` cancels an active XHR and resets it to `UNSENT`.

`fetch` also accepts binary uploads and a longer timeout. Set at most one of `body`, `bodyBase64`, and `multipart`:

```ts
// Raw bytes. Content-Type defaults to application/octet-stream.
await fetch("https://api.example.com/upload", { method: "POST", bodyBase64: base64Data });

// multipart/form-data. Kepler sets the Content-Type and boundary.
await fetch("https://api.example.com/files", {
  method: "POST",
  multipart: [
    { name: "purpose", value: "transcription" },
    { name: "file", filename: "audio.wav", contentType: "audio/wav", base64: base64Data },
  ],
  timeoutMs: 30000,
});
```

`bodyBase64` must be standard base64 (no whitespace or `data:` prefix) and decodes to at most 25 MiB. `multipart` takes 1 to 32 parts, at most 25 MiB in total; names and filenames can’t contain quotes or line breaks, and file parts default to filename `blob` and type `application/octet-stream`. `timeoutMs` is a whole number of milliseconds from 1 to 30000 (default 10000), but the calling contribution’s deadline still applies: 10 seconds for search, widgets, and look-ahead, 35 seconds for dictation. Invalid options reject the promise without sending anything. Network permission, `networkUrls`, and redirect checks are the same as for text bodies. `XMLHttpRequest` keeps text/JSON bodies and the 10-second timeout.

## Subprocess sessions

Declare `permissions: ["process"]` to communicate with a persistent subprocess:

```ts
const line = await ctx.process.request({
  session: "index",
  executable: "/absolute/path/to/indexer",
  arguments: ["stdio"],
  input: JSON.stringify({ id: "1", op: "status" }),
  timeoutMs: 8000,
});
await ctx.process.close("index");
```

For one-shot CLI commands that print stdout/stderr and exit, use `ctx.process.exec`:

```ts
const { exitCode, stdout, stderr } = await ctx.process.exec({
  executable: "/opt/homebrew/bin/brew",
  arguments: ["outdated", "--json=v2"],
  environment: { HOMEBREW_NO_AUTO_UPDATE: "1" },
  timeoutMs: 5000,
});
```

`ctx.process.exec` enforces the same absolute/`~/` executable rule, 8000 ms maximum timeout, 4 MiB stdout cap, and 1 MiB stderr cap. Non-zero exit codes resolve with `exitCode` rather than rejecting.

The executable must be an absolute or `~/` path. There is no shell or `PATH` lookup.
The input is one UTF-8 record without LF or CR, limited to 1 MiB.
The host appends a newline and returns one UTF-8 response line without its newline, limited to 16 MiB.
The timeout defaults to 5000 milliseconds and must be positive and at most 8000.

Requests are serialized within persistent sessions scoped to your plugin.
Changing the executable or arguments restarts the session.
Closing an absent session is a no-op. Unloading or disabling the plugin closes its sessions.
Handle missing executables, transport errors, and invalid protocol responses in your plugin.

The `process` permission permits programs to run with your user privileges.
It is not restricted by `networkUrls`. Only request it when running an external program is necessary.
Executable discovery and program-specific protocol handling belong in the plugin, not Kepler.

## Runtime limitations

Your plugin runs inside JavaScriptCore, not a browser and not Node. Specifically:

- **No DOM:** no `document`, no `window`. `localStorage` doesn't exist; use `ctx.storage` instead
- **No Node APIs:** no `require`, no `fs`, no `process`, no `Buffer`
- **No timers:** no `setTimeout`, no `setInterval`. Async work uses Promises and host bridges
- **No module system:** your script is bundled to a single IIFE that assigns the global `KeplerPlugin`. Kepler looks for that global after evaluating your script
- **JSON only:** all values crossing the XPC bridge must be JSON-serializable. `undefined` becomes absent. `Date` must be an ISO 8601 string. Circular references are a runtime error
- **`fetch` and `XMLHttpRequest` are host-provided:** HTTPS/HTTP only, 10-second default timeout, 5 MiB text response limit. Binary uploads use `fetch` with `bodyBase64` or `multipart`
- **`console` logs in DEBUG builds only**

## CLI reference

The SDK ships a `kepler-plugin` binary with two subcommands:

### `kepler-plugin bundle <entry.ts> --out <bundle.keplugin> [--assets <dir>]`

Builds a complete plugin bundle in one step:

1. Bundles `entry.ts` to `index.js` (IIFE, `KeplerPlugin` global, SDK inlined).
2. Writes `manifest.json` with inferred capabilities and validated permissions.
3. Copies all files from `--assets <dir>` into the bundle (filtered to skip hidden files).

The output directory is a valid `.keplugin` folder ready for Kepler to pick up.

```bash
kepler-plugin bundle src/index.ts --out "$HOME/Library/Application Support/Kepler/Plugins/my-plugin.keplugin" --assets assets
```

### `kepler-plugin manifest <entry.ts> [--out <path>]`

Reads your plugin's default export, inspects which contributions you've defined, validates permissions and network URLs, and writes a `manifest.json`. If `--out` is omitted, it prints to stdout.

```bash
kepler-plugin manifest src/index.ts --out manifest.json
```

What gets written:

| Field | Source |
|-------|--------|
| `id`, `name`, `version`, `author` | From `metadata` (required) |
| `description`, `icon` | From `metadata` (optional) |
| `capabilities` | Inferred from contributions; overridable via `metadata.capabilities` |
| `permissions` | From `metadata.permissions`, defaulting to `[]` (validated) |
| `networkUrls` | From `metadata.networkUrls`, defaulting to `[]` (validated and normalized) |
| `settings` | From `metadata.settings` (optional) |
| `shortcuts` | From `metadata.shortcuts` (optional) |
| `contributions.searchModes[]` | From `searchModes` array, each with `id`, `title`, `subtitle`, `keywords`, `icon`, `shortcutPrefix`, `placeholder` |
| `contributions.searchProviders[]` | From `searchProviders` array, with `id`, `title`, `priorityBias`, `supportsTabResults` |
| `contributions.fileSearchProviders[]` | From `fileSearchProviders` array (`id`, `title`, and `run` required; emits `id` and `title`) |
| `contributions.dictationProviders[]` | From `dictationProviders` array (`id`, `title`, and `transcribe` required; emits `id`, `title`, `description`, `privacyTitle`, `privacySummary`, `supportsPrompt`, `pricePerMinute`) |
| `contributions.widgets[]` | From `widgets` array, with `id`, `title`, `priorityBias` |
| `contributions.lookAhead[]` | From `lookAhead` array (`id` and `title` required) |

## Common mistakes

**Using the removed manifest field instead of metadata.** SDK 1.0 requires `metadata`; the old `manifest` alias is no longer accepted.

**Putting shortcutPrefix on the plugin instead of the search mode.** Each search mode has its own prefix. The plugin itself doesn't have one.

**Forgetting networkUrls when using fetch.** If you add `permissions: ["network"]`, you need `networkUrls` too. At least one domain. The CLI enforces this.

**Relying on browser or Node globals.** `setTimeout` doesn't exist. `localStorage` doesn't exist; use `ctx.storage` instead. `process.env` doesn't exist. Promise chains don't provide timers; rely on host-supported asynchronous operations instead.

**Not bundling to IIFE.** Kepler evaluates your script and looks for a global `KeplerPlugin` object. If you emit ESM or CJS, it won't find anything.

**Returning non-serializable values.** `undefined`, functions, Symbols, circular objects: these either vanish or crash. Stick to plain objects, arrays, strings, numbers, and booleans.

**Colliding shortcut prefixes.** If two enabled search modes share the same `shortcutPrefix`, only the first one will activate. Keep prefixes unique across all installed plugins.

## Migrating to 1.0

SDK 1.0 removes the pre-contribution authoring surface. Use `metadata` plus `searchModes`, `searchProviders`, `fileSearchProviders`, `widgets`, and `lookAhead`. The legacy `manifest`, `search`, `canHandle`, `searchGlobal`, `resolve`, and `lookAheadItems` fields are not loaded. Replace map resolution and section-level actions with supported list, gallery, widget, and item-action payloads. Supported permissions are `network`, `appleScript`, and `process`; omit `permissions` and `networkUrls` when they are not needed.
