import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createJiti } from "jiti";

import plugin, { representativeValues } from "./fixtures/contract-plugin.mjs";
import { Action } from "../dist/index.js";

const fixtureURL = new URL("./fixtures/plugin-contract-v1.json", import.meta.url);
const entryURL = new URL("./fixtures/contract-plugin.mjs", import.meta.url);
const bundleEntryURL = new URL("./fixtures/bundle-plugin.ts", import.meta.url);
const cliURL = new URL("../dist/cli.js", import.meta.url);
const dictationEntryURL = new URL("./fixtures/dictation-plugin.ts", import.meta.url);
// Mirrored verbatim in Kepler's KeplerUnitTests/Plugins/PluginDictationContractTests.swift.
const dictationFixtureURL = new URL("./fixtures/dictation-manifest.json", import.meta.url);

function runCLI(...args) {
  return spawnSync(process.execPath, [cliURL.pathname, ...args], { encoding: "utf8" });
}

test("public builders expose the 1.0 runtime shapes", () => {
  assert.deepEqual(representativeValues.toggle, { type: "toggle", value: true });
  assert.deepEqual(representativeValues.match, {
    kind: "match",
    confidence: 0.8,
    data: "contract",
  });
  assert.deepEqual(representativeValues.keepOpenAction, {
    type: "copy",
    value: "enabled",
    keepOpen: true,
  });
  assert.equal(plugin.lookAhead?.[0]?.run({
    locale: "en_US",
    now: "2026-07-18T12:00:00Z",
    settings: {},
    storage: { get: () => null, set: () => {}, delete: () => {} },
    appleScript: { run: async () => "" },
    notify: async () => {},
    notifications: { show: async () => {} },
  })[0]?.kind, "calendar");
});

test("all action builders preserve payloads and optional keepOpen behavior", () => {
  const cases = [
    [Action.open, "/Applications/Safari.app", { type: "open", path: "/Applications/Safari.app" }],
    [Action.copy, "text", { type: "copy", value: "text" }],
    [Action.url, "https://example.com", { type: "url", url: "https://example.com" }],
    [Action.appleScript, "return 1", { type: "appleScript", script: "return 1" }],
    [Action.copyImage, "/tmp/image.png", { type: "copyImage", fileURL: "/tmp/image.png" }],
  ];
  for (const [build, value, expected] of cases) {
    assert.deepEqual(build(value), expected);
    for (const keepOpen of [true, false]) {
      assert.deepEqual(JSON.parse(JSON.stringify(build(value, { keepOpen }))), {
        ...expected,
        keepOpen,
      });
    }
  }
});

test("CLI emits the versioned manifest contract with empty permission defaults", async () => {
  const result = spawnSync(process.execPath, [cliURL.pathname, "manifest", entryURL.pathname], {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);

  const expected = JSON.parse(await readFile(fixtureURL, "utf8"));
  assert.deepEqual(JSON.parse(result.stdout), expected);
});

test("CLI requires match on providers and title on look-ahead", async () => {
  const missingMatch = new URL("./fixtures/missing-match-plugin.mjs", import.meta.url);
  const missingTitle = new URL("./fixtures/missing-lookahead-title-plugin.mjs", import.meta.url);
  const matchResult = spawnSync(process.execPath, [cliURL.pathname, "manifest", missingMatch.pathname], {
    encoding: "utf8",
  });
  const titleResult = spawnSync(process.execPath, [cliURL.pathname, "manifest", missingTitle.pathname], {
    encoding: "utf8",
  });
  assert.notEqual(matchResult.status, 0);
  assert.match(matchResult.stderr, /match is required/);
  assert.notEqual(titleResult.status, 0);
  assert.match(titleResult.stderr, /title must be a non-empty string/);
});

test("CLI no longer infers capabilities from legacy entry points", async () => {
  const legacyURL = new URL("./fixtures/legacy-plugin.mjs", import.meta.url);
  const result = spawnSync(process.execPath, [cliURL.pathname, "manifest", legacyURL.pathname], {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).capabilities, {
    hasSearchMode: false,
    isSearchProvider: false,
    hasWidget: false,
    lookAhead: false,
  });
});

test("CLI emits dictation provider descriptors and infers isDictationProvider", async () => {
  const result = runCLI("manifest", dictationEntryURL.pathname);
  assert.equal(result.status, 0, result.stderr);
  const expected = JSON.parse(await readFile(dictationFixtureURL, "utf8"));
  assert.deepEqual(JSON.parse(result.stdout), expected);
});

test("CLI requires transcribe on dictation providers", () => {
  const missing = new URL("./fixtures/missing-transcribe-plugin.mjs", import.meta.url);
  const result = runCLI("manifest", missing.pathname);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /dictationProviders\[0\]\.transcribe is required/);
});

test("runtime.d.ts accepts the binary fetch shapes the host supports and rejects malformed ones", () => {
  const tsc = new URL("../node_modules/typescript/bin/tsc", import.meta.url);
  const project = new URL("./fixtures/tsconfig.json", import.meta.url);
  const result = spawnSync(process.execPath, [tsc.pathname, "-p", project.pathname], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test("documented dictation examples send host-shaped multipart and raw uploads", async () => {
  const { default: speech } = await createJiti(import.meta.url).import(dictationEntryURL.pathname);
  const calls = [];
  const responses = [
    { ok: true, status: 200, json: async () => ({ text: "hello" }) },
    { ok: false, status: 401, json: async () => ({}) },
    { ok: true, status: 200, json: async () => ({ results: { channels: [{ alternatives: [{ transcript: "raw text" }] }] } }) },
  ];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return responses.shift();
  };
  try {
    const request = {
      audioBase64: "UklGRg==",
      mimeType: "audio/wav",
      sampleRate: 24000,
      language: "de",
      vocabulary: [],
    };
    const ctx = { settings: { apiKey: "key" } };
    const [multipart, raw] = speech.dictationProviders;

    assert.deepEqual(await multipart.transcribe(request, ctx), { text: "hello" });
    assert.deepEqual(await multipart.transcribe(request, ctx), { error: "apiKeyRejected" });
    assert.equal(await raw.transcribe(request, ctx), "raw text");
    assert.deepEqual(await multipart.transcribe(request, { settings: { apiKey: "" } }), { error: "apiKeyMissing" });

    const [first, , third] = calls;
    assert.equal(calls.length, 3);
    assert.equal(first.init.body, undefined);
    assert.equal(first.init.timeoutMs, 30000);
    assert.deepEqual(first.init.multipart, [
      { name: "model", value: "gpt-4o-mini-transcribe" },
      { name: "language", value: "de" },
      { name: "file", filename: "audio.wav", contentType: "audio/wav", base64: "UklGRg==" },
    ]);
    assert.equal(third.init.bodyBase64, "UklGRg==");
    assert.equal(third.init.headers["Content-Type"], "audio/wav");
    assert.equal(third.init.body, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("CLI bundle output has the exact host filenames and global", async () => {
  const temporaryRoot = await mkdtemp(join(tmpdir(), "kepler-sdk-contract-"));
  const bundlePath = join(temporaryRoot, "contract.keplugin");
  try {
    const result = spawnSync(
      process.execPath,
      [cliURL.pathname, "bundle", bundleEntryURL.pathname, "--out", bundlePath],
      { encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
    await readFile(join(bundlePath, "manifest.json"));
    const script = await readFile(join(bundlePath, "index.js"), "utf8");
    assert.match(script, /KeplerPlugin/);
    assert.doesNotMatch(script, /@kepler-app\/plugin-sdk/);
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true });
  }
});
