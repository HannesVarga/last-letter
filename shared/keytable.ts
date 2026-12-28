/**
 * Maps text keys to numbers without keeping the text.
 *
 * The packs hold about a million spellings. A Map of strings needs some 80
 * bytes for each; this stores a 64-bit hash and a number in typed arrays, which
 * is what lets every category fit on a small server or a phone. Two different
 * keys sharing a 64-bit hash is not a practical concern at this size.
 *
 * One key can hold several values.
 */
export class KeyTable {
  private capacity: number
  private count = 0
  private high: Uint32Array
  private low: Uint32Array
  /** Value + 1, so zero means the slot is empty. */
  private values: Uint32Array

  constructor(expected: number) {
    this.capacity = 1 << Math.ceil(Math.log2(Math.max(16, expected * 1.5)))
    this.high = new Uint32Array(this.capacity)
    this.low = new Uint32Array(this.capacity)
    this.values = new Uint32Array(this.capacity)
  }

  /** The tables, for saving a finished index. */
  get tables(): [Uint32Array, Uint32Array, Uint32Array] {
    return [this.high, this.low, this.values]
  }

  /** Restores an index saved from `tables`. */
  static from([high, low, values]: [Uint32Array, Uint32Array, Uint32Array], count: number): KeyTable {
    const table = new KeyTable(0)
    Object.assign(table, { high, low, values, count, capacity: values.length })
    return table
  }

  get size(): number {
    return this.count
  }

  /** Adds a value unless `same` says an existing value already covers it. */
  add(key: string, value: number, same: (existing: number) => boolean) {
    if (this.count > this.capacity * 0.7) this.grow()
    const [a, b] = hash(key)
    let i = a & (this.capacity - 1)
    while (this.values[i]) {
      if (this.low[i] === a && this.high[i] === b && same(this.values[i] - 1)) return
      i = (i + 1) & (this.capacity - 1)
    }
    this.store(i, a, b, value + 1)
  }

  get(key: string): number[] {
    const [a, b] = hash(key)
    const found: number[] = []
    for (let i = a & (this.capacity - 1); this.values[i]; i = (i + 1) & (this.capacity - 1)) {
      if (this.low[i] === a && this.high[i] === b) found.push(this.values[i] - 1)
    }
    return found
  }

  private store(i: number, a: number, b: number, stored: number) {
    this.low[i] = a
    this.high[i] = b
    this.values[i] = stored
    this.count++
  }

  private grow() {
    const { low, high, values, capacity } = this
    this.capacity = capacity * 2
    this.count = 0
    this.low = new Uint32Array(this.capacity)
    this.high = new Uint32Array(this.capacity)
    this.values = new Uint32Array(this.capacity)
    for (let j = 0; j < capacity; j++) {
      if (!values[j]) continue
      let i = low[j] & (this.capacity - 1)
      while (this.values[i]) i = (i + 1) & (this.capacity - 1)
      this.store(i, low[j], high[j], values[j])
    }
  }
}

/** Two independent 32-bit hashes (the mixing steps of cyrb53). */
function hash(text: string): [number, number] {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return [a >>> 0, b >>> 0]
}
