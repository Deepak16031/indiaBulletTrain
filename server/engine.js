// The rules of a coach live in src/party/engine.js, the same file the page runs for the solo coach.
// The host (server/coach.js) uses only V, create, apply, due, view and count from it.
// (The tests of the host swap this module for server/stub/engine.js with wrangler's --alias; see server/test.mjs.)
export * from '../src/party/engine.js';
