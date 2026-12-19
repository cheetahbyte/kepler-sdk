import { Dictation, definePlugin, type DictationResponse } from "@kepler-app/plugin-sdk";

export default definePlugin({
  metadata: {
    id: "com.example.speech",
    name: "Speech",
    version: "1.0.0",
    author: "Kepler",
    permissions: ["network"],
    networkUrls: ["openai.com", "deepgram.com"],
    settings: [
      { id: "apiKey", title: "API Key", kind: "secureText", defaultValue: "" },
    ],
  },
  dictationProviders: [
    // Multipart upload, as used by OpenAI, Groq, and ElevenLabs.
    Dictation.provider({
      id: "multipart",
      title: "Multipart",
      description: "Uploads the recording as a form file.",
      privacyTitle: "Your voice is sent to OpenAI",
      privacySummary: "Audio is uploaded after you finish dictating.",
      supportsPrompt: true,
      pricePerMinute: 0.003,
      async transcribe(request, ctx): Promise<DictationResponse> {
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
    // Raw binary body, as used by Deepgram.
    Dictation.provider({
      id: "raw",
      title: "Raw",
      async transcribe(request, ctx) {
        const res = await fetch("https://api.deepgram.com/v1/listen?smart_format=true", {
          method: "POST",
          headers: { Authorization: `Token ${ctx.settings.apiKey}`, "Content-Type": request.mimeType },
          bodyBase64: request.audioBase64,
          timeoutMs: 30000,
        });
        if (!res.ok) return { error: "serviceUnavailable" };
        const json = await res.json<{ results: { channels: { alternatives: { transcript: string }[] }[] } }>();
        return json.results.channels[0]?.alternatives[0]?.transcript ?? "";
      },
    }),
  ],
});
