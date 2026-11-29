/**
 * Host half of the plugins-search bundle.
 *
 * The search tab is a client-only surface: it reads the installed bundle list
 * through the existing `pluginManager` Remote, so this half needs no Host
 * service or model-facing tool. The Client module in ./client.js owns the UI.
 */
export function apply() {}
