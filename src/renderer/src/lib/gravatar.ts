const SHIFT_AMOUNTS = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14,
  20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6,
  10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
]

const K = Array.from(
  { length: 64 },
  (_, index) => Math.floor(Math.abs(Math.sin(index + 1)) * 0x100000000) >>> 0
)

const hashCache = new Map<string, string>()

/**
 * MD5 over the UTF-8 bytes of `text`. We only need it for Gravatar email
 * hashes; implementing it locally keeps avatar URLs independent of the main
 * process (and Web Crypto does not expose MD5).
 */
export function md5Hex(text: string): string {
  const cached = hashCache.get(text)
  if (cached) return cached

  const input = new TextEncoder().encode(text)
  const paddedLength = (((input.length + 8) >> 6) + 1) << 6
  const buffer = new Uint8Array(paddedLength)
  buffer.set(input)
  buffer[input.length] = 0x80

  const view = new DataView(buffer.buffer)
  const bitLength = input.length * 8
  view.setUint32(paddedLength - 8, bitLength >>> 0, true)
  view.setUint32(paddedLength - 4, Math.floor(bitLength / 0x100000000), true)

  let a0 = 0x67452301
  let b0 = 0xefcdab89
  let c0 = 0x98badcfe
  let d0 = 0x10325476

  for (let offset = 0; offset < paddedLength; offset += 64) {
    const words = Array.from({ length: 16 }, (_, index) => view.getUint32(offset + index * 4, true))
    let A = a0
    let B = b0
    let C = c0
    let D = d0

    for (let index = 0; index < 64; index += 1) {
      let F: number
      let g: number

      if (index < 16) {
        F = (B & C) | (~B & D)
        g = index
      } else if (index < 32) {
        F = (D & B) | (~D & C)
        g = (5 * index + 1) % 16
      } else if (index < 48) {
        F = B ^ C ^ D
        g = (3 * index + 5) % 16
      } else {
        F = C ^ (B | ~D)
        g = (7 * index) % 16
      }

      const sum = (F + A + K[index] + words[g]) >>> 0
      const shift = SHIFT_AMOUNTS[index]
      const rotated = ((sum << shift) | (sum >>> (32 - shift))) >>> 0
      const nextB = (B + rotated) >>> 0

      A = D
      D = C
      C = B
      B = nextB
    }

    a0 = (a0 + A) >>> 0
    b0 = (b0 + B) >>> 0
    c0 = (c0 + C) >>> 0
    d0 = (d0 + D) >>> 0
  }

  const output = new Uint8Array(16)
  const outputView = new DataView(output.buffer)
  outputView.setUint32(0, a0, true)
  outputView.setUint32(4, b0, true)
  outputView.setUint32(8, c0, true)
  outputView.setUint32(12, d0, true)

  const hex = Array.from(output, (byte) => byte.toString(16).padStart(2, '0')).join('')
  hashCache.set(text, hex)
  return hex
}

/** Gravatar for the normalized email; `d=404` lets the UI fall back when none exists. */
export function gravatarUrl(email: string): string {
  return `https://www.gravatar.com/avatar/${md5Hex(email.trim().toLowerCase())}?s=64&d=404`
}
