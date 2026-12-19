// Ambient declarations for the Kepler plugin runtime (a JavaScriptCore host).
//
// The host injects ONLY `fetch`, `XMLHttpRequest`, and `console`. There is no
// DOM, no Node, no timers (`setTimeout`/`setInterval`), no `Buffer`/`process`,
// and no module system at runtime. Plugins are pre-bundled to a single script.
//
// Compile plugins with `"lib": ["ES2022"]` and `"types": []` so these globals
// describe what actually exists instead of the fuller browser/Node typings.

/** The subset of `Response` the host provides. Not a DOM `Response`. */
interface KeplerResponse {
  /** True when `status` is in the range 200–299. */
  readonly ok: boolean;
  readonly status: number;
  readonly statusText: string;
  /** Final URL after any redirects. */
  readonly url: string;
  /**
   * Response headers as a plain object with lowercased keys.
   * This is NOT a `Headers` instance. Use `res.headers["content-type"]`.
   */
  readonly headers: Record<string, string>;
  /** Resolves with the response body decoded as UTF-8 text. */
  text(): Promise<string>;
  /** Parses the body as JSON. Rejects if the body is not valid JSON. */
  json<T = unknown>(): Promise<T>;
}

/** A text field in a `multipart` body. */
interface KeplerMultipartTextPart {
  name: string;
  value: string;
  base64?: never;
  filename?: never;
  contentType?: never;
}

/** A file in a `multipart` body. Its bytes are given as base64. */
interface KeplerMultipartFilePart {
  name: string;
  /** Standard base64 without whitespace or a `data:` prefix. */
  base64: string;
  /** Defaults to `"blob"`. Many APIs infer the audio format from the extension, so set it. */
  filename?: string;
  /** Defaults to `"application/octet-stream"`. */
  contentType?: string;
  value?: never;
}

type KeplerMultipartPart = KeplerMultipartTextPart | KeplerMultipartFilePart;

/**
 * Set at most one of `body`, `bodyBase64`, and `multipart`; the host rejects
 * the request otherwise. `FormData`, `Blob`, and `ArrayBuffer` are NOT supported.
 */
interface KeplerRequestInit {
  method?: string;
  headers?: Record<string, string>;
  /** Text body. A string is sent as UTF-8; an object/array is JSON-encoded by the host. */
  body?: string | Record<string, unknown> | unknown[];
  /**
   * Raw binary body as standard base64. The host decodes it and sends the bytes
   * (at most 25 MiB decoded). Content-Type defaults to `application/octet-stream`
   * unless set in `headers`.
   */
  bodyBase64?: string;
  /**
   * `multipart/form-data` body: 1 to 32 parts, at most 25 MiB in total. The host
   * generates the boundary and sets Content-Type, replacing any in `headers`.
   * Names and filenames must not contain quotes or line breaks.
   */
  multipart?: KeplerMultipartPart[];
  /**
   * Request timeout in whole milliseconds, 1 to 30000. Defaults to 10000.
   * The calling contribution's own deadline still applies: 10 s for search,
   * widgets, and look-ahead, 35 s for dictation `transcribe`.
   */
  timeoutMs?: number;
}

/**
 * Host `fetch`. HTTPS/HTTP only, 10 s default timeout (see `timeoutMs`), 5 MiB
 * response limit. Responses are decoded as UTF-8 text, so binary responses are
 * garbled; binary request bodies go through `bodyBase64` or `multipart`.
 * Rejects on invalid URLs, invalid request options, or network, DNS, and TLS
 * failures; a non-2xx response still resolves with `ok === false`.
 */
declare function fetch(input: string, init?: KeplerRequestInit): Promise<KeplerResponse>;

/** Host `console`. Kepler forwards these to the app log in DEBUG builds only. */
declare const console: {
  log(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
  info(...args: unknown[]): void;
};

/**
 * Host `XMLHttpRequest`. Async only — synchronous requests throw.
 * Same host/permission gating as `fetch`.
 * @example
 * const xhr = new XMLHttpRequest();
 * xhr.open("GET", "https://api.example.com/data");
 * xhr.onload = () => console.log(xhr.responseText);
 * xhr.send();
 */
declare class XMLHttpRequest {
  /** UNSENT = 0 */
  readonly readyState: number;
  readonly status: number;
  readonly responseText: string;
  readonly response: string;
  onload: (() => void) | null;
  onerror: (() => void) | null;

  open(method: string, url: string, async?: boolean): void;
  setRequestHeader(name: string, value: string): void;
  send(body?: string | Record<string, unknown> | unknown[]): void;
  getAllResponseHeaders(): string;
  getResponseHeader(name: string): string | null;
  abort(): void;
}
