# Changelog

## 1.4.0

- Add optional `dictationProviders` contributions (`Dictation.provider(...)`, `DictationRequest`, `DictationResponse`), manifest descriptors, and `isDictationProvider` capability inference. Requires a Kepler build with plugin dictation support.
- Add binary `fetch` uploads: `bodyBase64` for raw bytes and `multipart` for `multipart/form-data` with base64 file parts (25 MiB limit), plus a per-request `timeoutMs` (1 to 30000, default 10000). Text/JSON `body` and `XMLHttpRequest` are unchanged.
- Document the dictation request format, deadlines, and error handling, with multipart and raw upload examples.

## 1.3.0

- Add `ctx.process.exec` (`PluginProcessExecRequest`, `PluginProcessExecResult`) for one-shot CLI execution under the `process` permission.
- Add `Action.searchMode(searchModeID?, { query? })` to activate a search mode belonging to the same plugin.
- Add `iconColor` (`LookAheadIconColor`), `action`, and `dismissible` to `LookAheadItem`.

## 1.2.0

Aligned with Kepler 0.11.x.

- Add optional `fileSearchProviders` contributions (`FileSearch.provider(...)`), `FileSearchResponse`, manifest descriptors, and `isFileSearchProvider` capability inference.
- Add the `process` permission and typed `ctx.process.request` / `ctx.process.close` persistent subprocess session APIs.
- Add optional `{ keepOpen?: boolean }` to all `Action.*` helpers so actions can keep Kepler open and refresh the active search mode.
- Add optional `priorityBias` and `supportsTabResults` on `searchProviders` (`PluginProvider`, `PluginProviderDescriptor`, and CLI manifest output).
- Document the 10 MiB per-plugin `ctx.storage` quota, registrable-domain `networkUrls` rules, advisory widget matching, and multi-contribution provider/widget support.
