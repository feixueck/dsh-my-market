/**
 * Host half of the exchange-rate bundle.
 *
 * The calculator is a client-only surface: it contributes a sidebar entry and
 * a main panel purely in the browser, so this half needs no Host service or
 * model-facing tool. The Client module in ./client.js owns the rendering.
 */
export function apply() {}
