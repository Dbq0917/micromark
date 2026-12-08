/**
 * @import {Chunk, Code} from 'micromark-util-types'
 */

import {ok as assert} from 'devlop'
import {codes, constants, values} from 'micromark-util-symbol'

/**
 * Decode a chunk code into the value it represents in the original document.
 *
 * Next to strings, chunks can be numeric codes that stand for characters
 * which cannot be represented literally, such as line endings, tabs,
 * padding, and the replacement character.
 * This is the single place that defines which characters those codes
 * represent.
 *
 * @param {Code} code
 *   Chunk code.
 * @returns {string}
 *   Value represented by `code` (`''` for `codes.virtualSpace`, which
 *   represents no character in the original document).
 */
export function decodeChunk(code) {
  switch (code) {
    case codes.carriageReturn: {
      return values.cr
    }

    case codes.lineFeed: {
      return values.lf
    }

    case codes.carriageReturnLineFeed: {
      return values.cr + values.lf
    }

    case codes.horizontalTab: {
      return values.ht
    }

    case codes.virtualSpace: {
      return ''
    }

    default: {
      assert(typeof code === 'number', 'expected number')
      // Currently only the replacement character.
      return String.fromCharCode(code)
    }
  }
}

/**
 * Get the string value of a slice of chunks.
 *
 * @param {ReadonlyArray<Chunk>} chunks
 *   Chunks.
 * @param {boolean | undefined} [expandTabs=false]
 *   Whether to expand tabs (default: `false`).
 * @returns {string}
 *   Result.
 */
export function serializeChunks(chunks, expandTabs) {
  let index = -1
  /** @type {Array<string>} */
  const result = []
  /** @type {boolean | undefined} */
  let atTab

  while (++index < chunks.length) {
    const chunk = chunks[index]
    /** @type {string} */
    let value

    if (typeof chunk === 'string') {
      value = chunk
    } else if (chunk === codes.horizontalTab) {
      value = expandTabs ? values.space : values.ht
    } else if (chunk === codes.virtualSpace) {
      if (!expandTabs && atTab) {
        continue
      }

      value = values.space
    } else {
      value = decodeChunk(chunk)
    }

    atTab = chunk === codes.horizontalTab
    result.push(value)
  }

  return result.join('')
}

/**
 * Like `Array#splice`, but smarter for giant arrays.
 *
 * `Array#splice` takes all items to be inserted as individual argument which
 * causes a stack overflow in V8 when trying to insert 100k items for instance.
 *
 * Otherwise, this does not return the removed items, and takes `items` as an
 * array instead of rest parameters.
 *
 * @template {unknown} T
 *   Item type.
 * @param {Array<T>} list
 *   List to operate on.
 * @param {number} start
 *   Index to remove/insert at (can be negative).
 * @param {number} remove
 *   Number of items to remove.
 * @param {Array<T>} items
 *   Items to inject into `list`.
 * @returns {undefined}
 *   Nothing.
 */
export function splice(list, start, remove, items) {
  const end = list.length
  let chunkStart = 0
  /** @type {Array<unknown>} */
  let parameters

  // Make start between zero and `end` (included).
  if (start < 0) {
    start = -start > end ? 0 : end + start
  } else {
    start = Math.min(start, end)
  }

  remove = Math.max(remove, 0)

  // No need to chunk the items if there’s only a couple (10k) items.
  if (items.length < constants.v8MaxSafeChunkSize) {
    parameters = Array.from(items)
    parameters.unshift(start, remove)
    // @ts-expect-error Hush, it’s fine.
    list.splice(...parameters)
  } else {
    // Delete `remove` items starting from `start`
    if (remove) {
      list.splice(start, remove)
    }

    // Insert the items in chunks to not cause stack overflows.
    while (chunkStart < items.length) {
      parameters = items.slice(
        chunkStart,
        chunkStart + constants.v8MaxSafeChunkSize
      )
      parameters.unshift(start, 0)
      // @ts-expect-error Hush, it’s fine.
      list.splice(...parameters)

      chunkStart += constants.v8MaxSafeChunkSize
      start += constants.v8MaxSafeChunkSize
    }
  }
}

/**
 * Append `items` (an array) at the end of `list` (another array).
 * When `list` was empty, returns `items` instead.
 *
 * This prevents a potentially expensive operation when `list` is empty,
 * and adds items in batches to prevent V8 from hanging.
 *
 * @template {unknown} T
 *   Item type.
 * @param {Array<T>} list
 *   List to operate on.
 * @param {Array<T>} items
 *   Items to add to `list`.
 * @returns {Array<T>}
 *   Either `list` or `items`.
 */
export function push(list, items) {
  if (list.length > 0) {
    splice(list, list.length, 0, items)
    return list
  }

  return items
}
