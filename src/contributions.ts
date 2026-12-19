import type { PluginContext } from "./context";
import type { PluginListItem, PluginResultItem } from "./results";
import type { PluginResolution } from "./resolve";
import type { LookAheadItem } from "./look-ahead";
import type { MaybePromise } from "./plugin";
import type { PluginQuery } from "./query";
import type { PluginMatch } from "./match";
import type { PluginIcon } from "./icons";

export type PluginCommand = {
  id: string;
  title: string;
  subtitle?: string;
  keywords?: string[];
  icon?: PluginIcon;
  shortcutPrefix?: string;
  /** Search bar placeholder shown when this mode is active.
   *  Falls back to "Search <name>…" when omitted. */
  placeholder?: string;
  run(query: PluginQuery, ctx: PluginContext): MaybePromise<PluginListItem[]>;
  sectionedResults?(
    query: PluginQuery,
    ctx: PluginContext
  ): MaybePromise<PluginResultItem[]>;
};

export type PluginProvider = {
  id: string;
  title?: string;
  priorityBias?: number;
  supportsTabResults?: boolean;
  /** The host invokes `match` with the query only — no context is passed.
   *  Kepler treats a missing `match` as `Match.none()` and skips `run`. */
  match(query: PluginQuery): MaybePromise<PluginMatch>;
  run(query: PluginQuery, ctx: PluginContext, match?: PluginMatch): MaybePromise<PluginListItem[]>;
};

export type FileSearchResponse = {
  files: Array<{
    /** Absolute local filesystem path, not a URL. */
    path: string;
    isDirectory: boolean;
    /** Relevance from 0 to 100. Omit to use ordered fallback scores. */
    score?: number;
  }>;
  /** Omitted status means ready. Indexing is not an error. */
  status?: "ready" | "indexing" | "unavailable";
  message?: string;
};

export type PluginFileSearchProvider = {
  id: string;
  title: string;
  run(
    query: PluginQuery,
    ctx: PluginContext,
    options: { limit: number }
  ): MaybePromise<FileSearchResponse>;
};

export type PluginResolver = {
  id: string;
  title?: string;
  priorityBias?: number;
  /** The host invokes `match` with the query only — no context is passed.
   *  Widget matching is advisory: `run` still executes with `Match.none()` when `match` does not match. */
  match(query: PluginQuery): MaybePromise<PluginMatch>;
  run(query: PluginQuery, ctx: PluginContext, match?: PluginMatch): MaybePromise<PluginResolution | null>;
};

export type PluginLookAhead = {
  id: string;
  title: string;
  subtitle?: string;
  keywords?: string[];
  icon?: PluginIcon;
  shortcutPrefix?: string;
  placeholder?: string;
  run(ctx: PluginContext): MaybePromise<LookAheadItem[]>;
};

/** One finished recording, sent to `transcribe` after the user stops dictating. */
export type DictationRequest = {
  /**
   * The whole recording as standard base64. Pass it straight to
   * `fetch` as `bodyBase64` or as a `multipart` file part's `base64`.
   */
  audioBase64: string;
  /** Currently always `"audio/wav"`: 16-bit PCM, mono. */
  mimeType: string;
  /** Samples per second; currently always 24000. */
  sampleRate: number;
  /**
   * ISO 639-1 code of the user's dictation language (`"en"`, `"de"`, `"fr"`,
   * `"es"`, `"ja"`). Omitted when the language should be detected automatically.
   */
  language?: string;
  /** Words and names the user wants recognized; may be empty. */
  vocabulary: string[];
  /** The user's transcription prompt, trimmed. Only sent when `supportsPrompt` is true and it is nonempty. */
  prompt?: string;
};

export type DictationErrorCode = "apiKeyMissing" | "apiKeyRejected" | "serviceUnavailable";

/**
 * The transcript (a string or `{ text }`, trimmed by Kepler), or an error.
 * With a nonempty `message`, Kepler shows it instead of the error code's
 * default text. Throwing, rejecting, or exceeding the 35 s deadline shows a
 * generic "service unavailable" error, so return `{ error, message }` for
 * failures the user can act on.
 */
export type DictationResponse =
  | string
  | { text: string }
  | { error: DictationErrorCode; message?: string };

export type PluginDictationProvider = {
  id: string;
  /** Shown in Settings > Dictation as `<title> — <plugin name>`. */
  title: string;
  /** Included in the manifest; Kepler does not currently display it. */
  description?: string;
  /** Defaults to "Your voice is sent to <plugin name>". */
  privacyTitle?: string;
  /** Defaults to "Audio is sent to the <plugin name> plugin for transcription." */
  privacySummary?: string;
  /** Whether `transcribe` receives the user's prompt. Defaults to false. */
  supportsPrompt?: boolean;
  /** USD per minute of audio, used for Kepler's estimated-cost statistics. */
  pricePerMinute?: number;
  /**
   * Must settle within 35 s. Requires the `network` permission and the
   * provider's domain in `networkUrls` to upload audio.
   */
  transcribe(
    request: DictationRequest,
    ctx: PluginContext
  ): MaybePromise<DictationResponse>;
};

export type PluginContributions = {
  searchModes: PluginCommand[];
  searchProviders: PluginProvider[];
  fileSearchProviders?: PluginFileSearchProvider[];
  dictationProviders?: PluginDictationProvider[];
  widgets: PluginResolver[];
  lookAhead: PluginLookAhead[];
};
