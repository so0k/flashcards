// Build-time config from apps/web/.env.<mode>. The Google client id is public.
export const config = {
  apiUrl: import.meta.env.VITE_API_URL,
  googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID,
  gsiSrc: import.meta.env.VITE_GSI_SRC,
  repoUrl: "https://github.com/so0k/flashcards",
} as const;
