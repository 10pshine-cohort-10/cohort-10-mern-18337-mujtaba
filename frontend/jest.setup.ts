import { TextEncoder } from 'node:util'
import vm from 'node:vm'

// jest jsdom does not provide TextEncoder, which react-router expects
if (!globalThis.TextEncoder) {
  globalThis.TextEncoder = TextEncoder
}

// a data router builds a web Request for every navigation. jest's jsdom has no
// fetch globals, so the ones from node itself are used. the abort classes are
// replaced too, since node's Request only accepts node's own AbortSignal
const nodeWeb = vm.runInThisContext('({ Request, Response, Headers, AbortController, AbortSignal })') as {
  Request: typeof Request
  Response: typeof Response
  Headers: typeof Headers
  AbortController: typeof AbortController
  AbortSignal: typeof AbortSignal
}
if (!('Request' in globalThis)) {
  globalThis.Request = nodeWeb.Request
}
if (!('Response' in globalThis)) {
  globalThis.Response = nodeWeb.Response
}
if (!('Headers' in globalThis)) {
  globalThis.Headers = nodeWeb.Headers
}
globalThis.AbortController = nodeWeb.AbortController
globalThis.AbortSignal = nodeWeb.AbortSignal

// jsdom has no layout engine, and the editor measures the selection to scroll to it
if (typeof Range !== 'undefined' && !Range.prototype.getClientRects) {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
}
