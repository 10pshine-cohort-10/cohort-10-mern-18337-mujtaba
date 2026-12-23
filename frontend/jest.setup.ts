import { TextEncoder } from 'node:util'

// jest jsdom does not provide TextEncoder, which react-router expects
if (!globalThis.TextEncoder) {
  globalThis.TextEncoder = TextEncoder
}
