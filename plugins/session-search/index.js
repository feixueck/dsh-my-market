/**
 * Host half of the session-search popup bundle.
 *
 * The palette is a client-only surface: it reads through the existing
 * `sessionController` Remote (session/search, session/list) and opens
 * sessions through the client uiWorkspace service, so this half needs no
 * Host service or model-facing tool. The Client module in ./client.js owns
 * the UI and the shortcut registration.
 */
export function apply() {}
