import type { BufferAttribute, BufferGeometry, InterleavedBufferAttribute } from 'three'


/**
 * A merged building draws only the parts the frame can resolve.
 *
 * An island's steading is one mesh of thousands of parts, from a gable to a
 * latch, and at the archipelago frame, three metres to the pixel, all of them
 * went to the vertex stage: half of the phone's triangles for a few dozen pixels.
 * {@link sortByPart} reorders the triangles so the largest part comes first, and
 * then a frame is a prefix: {@link resolvedCount} finds how much of the buffer
 * is at least so many metres across. One geometry, one draw, no second copy.
 */
export interface DetailOrder {

  /** Each part's size in metres, largest first, and the vertex count up to its end. */
  readonly sizes: Float32Array
  readonly ends:  Uint32Array
}

type Positions = BufferAttribute | InterleavedBufferAttribute

/** Vertices weld at this grid, in metres. */
const WELD = 1e-3

/** One id per distinct place, by vertex: an open-addressed table, for it runs over a million vertices. */
function weld (position: Positions): Uint32Array {
  const count = position.count
  const size  = 2 ** Math.ceil(Math.log2(Math.max(2, count * 2)))
  const table = new Int32Array(size).fill(-1)
  const ids   = new Uint32Array(count)
  const cells = new Int32Array(count * 3)

  for (let vertex = 0; vertex < count; vertex += 1) {
    const x = Math.round(position.getX(vertex) / WELD)
    const y = Math.round(position.getY(vertex) / WELD)
    const z = Math.round(position.getZ(vertex) / WELD)

    cells[vertex * 3]     = x
    cells[vertex * 3 + 1] = y
    cells[vertex * 3 + 2] = z

    let hash = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)

    hash = (hash ^ hash >>> 15) & size - 1
    for (;;) {
      const held = table[hash]

      if (held < 0) {
        table[hash] = vertex
        ids[vertex] = vertex
        break
      }
      if (cells[held * 3] === x && cells[held * 3 + 1] === y && cells[held * 3 + 2] === z) {
        ids[vertex] = held
        break
      }
      hash = hash + 1 & size - 1
    }
  }

  return ids
}

/** The part each triangle belongs to, numbered from zero in the order they are met: triangles that share a corner are one part. */
type PartsOfReturnType = { parts: Uint32Array; count: number }

function partsOf (ids: Uint32Array): PartsOfReturnType {
  const parent = ids.slice()
  const root   = (id: number): number => {
    let at = id

    while (parent[at] !== at) {
      parent[at] = parent[parent[at]]
      at         = parent[at]
    }
    return at
  }

  for (let first = 0; first < ids.length; first += 3) {
    const a = root(ids[first])

    parent[root(ids[first + 1])] = a
    parent[root(ids[first + 2])] = a
  }

  const parts  = new Uint32Array(ids.length / 3)
  const number = new Int32Array(ids.length).fill(-1)
  let count    = 0

  for (let triangle = 0; triangle < parts.length; triangle += 1) {
    const id = root(ids[triangle * 3])

    if (number[id] < 0) {
      number[id] = count
      count     += 1
    }
    parts[triangle] = number[id]
  }

  return { parts, count }
}

/**
 * Sort a triangle soup's parts by size, largest first, in place. A part's size is
 * its bounding box's diagonal, so a fence rail is as long as it is and not as thin.
 */
export function sortByPart (geometry: BufferGeometry): DetailOrder {
  if (geometry.index)
    throw new Error('sortByPart wants a triangle soup, not an indexed geometry')

  const position         = geometry.getAttribute('position')
  const { parts, count } = partsOf(weld(position))
  const spans            = new Float32Array(count)
  const triangles        = new Uint32Array(count)

  for (const part of parts)
    triangles[part] += 1

  // One axis at a time: the extents squared add up to the diagonal's.
  for (const read of [ 'getX', 'getY', 'getZ' ] as const) {
    const low  = new Float32Array(count).fill(Infinity)
    const high = new Float32Array(count).fill(-Infinity)

    for (let vertex = 0; vertex < position.count; vertex += 1) {
      const part  = parts[vertex / 3 | 0]
      const value = position[read](vertex)

      if (value < low[part])
        low[part] = value
      if (value > high[part])
        high[part] = value
    }
    for (let part = 0; part < count; part += 1)
      spans[part] += (high[part] - low[part]) ** 2
  }

  const ranked = Uint32Array.from({ length: count }, (_, part) => part)
    .sort((a, b) => spans[b] - spans[a] || a - b)
  const sizes = Float32Array.from(ranked, part => Math.sqrt(spans[part]))
  const ends  = new Uint32Array(count)
  const slots = new Uint32Array(count)
  let end      = 0

  for (let rank = 0; rank < count; rank += 1) {
    slots[ranked[rank]] = end
    end                += triangles[ranked[rank]] * 3
    ends[rank]          = end
  }

  // Where each triangle goes, then every attribute moved the same way.
  const target = new Uint32Array(parts.length)
  for (let triangle = 0; triangle < parts.length; triangle += 1) {
    target[triangle]        = slots[parts[triangle]]
    slots[parts[triangle]] += 3
  }

  for (const attribute of Object.values(geometry.attributes)) {
    const stride          = attribute.itemSize * 3
    const { array: into } = attribute
    const source          = into.slice()

    for (let triangle = 0; triangle < target.length; triangle += 1)
      for (let part = 0; part < stride; part += 1)
        into[target[triangle] * attribute.itemSize + part] = source[triangle * stride + part]
  }

  return { sizes, ends }
}

/** Vertices to draw so that every part at least `metres` across is drawn. */
export function resolvedCount ({ sizes, ends }: DetailOrder, metres: number): number {
  let low  = 0
  let high = sizes.length

  while (low < high) {
    const middle = low + high >> 1

    if (sizes[middle] >= metres)
      low = middle + 1
    else
      high = middle
  }

  return low === 0 ? 0 : ends[low - 1]
}

// perf: sorted once at build, over flat arrays because it runs over a million
// vertices; per frame one binary search an island.
