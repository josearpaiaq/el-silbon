// Debug info and console cheats (window.__game): only in `npm run dev`, with ?debug in the URL.
export const DEBUG = import.meta.env.DEV && new URLSearchParams(window.location.search).has("debug");
