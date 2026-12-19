// Type-level contract for the runtime.d.ts fetch extensions. Compiled with
// `tsc -p test/fixtures/tsconfig.json`; never executed.

export async function validShapes(audioBase64: string) {
  await fetch("https://api.example.com", { method: "POST", body: { a: 1 }, timeoutMs: 5000 });
  await fetch("https://api.example.com", { method: "POST", bodyBase64: audioBase64 });
  await fetch("https://api.example.com", {
    method: "POST",
    multipart: [
      { name: "model", value: "m" },
      { name: "file", base64: audioBase64 },
      { name: "file2", base64: audioBase64, filename: "a.wav", contentType: "audio/wav" },
    ],
  });
}

export async function invalidShapes(audioBase64: string) {
  // @ts-expect-error a part needs value or base64
  await fetch("https://api.example.com", { multipart: [{ name: "file" }] });
  // @ts-expect-error a part cannot be both text and file
  await fetch("https://api.example.com", { multipart: [{ name: "file", value: "x", base64: audioBase64 }] });
  // @ts-expect-error text parts have no filename
  await fetch("https://api.example.com", { multipart: [{ name: "model", value: "x", filename: "a.txt" }] });
  // @ts-expect-error bodyBase64 is a string
  await fetch("https://api.example.com", { bodyBase64: new Uint8Array(1) });
  // @ts-expect-error timeoutMs is a number
  await fetch("https://api.example.com", { timeoutMs: "5000" });
}
