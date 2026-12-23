import { TextEncoder } from 'node:util'

// jest jsdom does not provide TextEncoder, which react-router expects
if (!globalThis.TextEncoder) {
  globalThis.TextEncoder = TextEncoder
}

// jsdom has no layout engine, and the editor measures the selection to scroll to it
if (typeof Range !== 'undefined' && !Range.prototype.getClientRects) {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
}
