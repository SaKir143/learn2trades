export type ProtectedVideoProvider = "bunny" | "cloudflare";

export function getProtectedVideoConfig(provider: ProtectedVideoProvider) {
  if (provider === "bunny") {
    if (!process.env.BUNNY_LIBRARY_ID || !process.env.BUNNY_API_KEY) {
      throw new Error("Bunny Stream configuration is incomplete");
    }
    return {
      provider,
      libraryId: process.env.BUNNY_LIBRARY_ID,
    };
  }
  if (!process.env.CLOUDFLARE_STREAM_TOKEN) {
    throw new Error("Cloudflare Stream configuration is incomplete");
  }
  return { provider, tokenConfigured: true };
}

