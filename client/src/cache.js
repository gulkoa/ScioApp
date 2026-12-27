// In-memory cache for API lists. Cleared by a page reload.
// Keys look like "library:<args>"; the part before ":" is the group
// that invalidate() works on.

const entries = new Map()

// Other tabs hold their own cache, so tell them when data changes
// (e.g. a question opened from the library in a new tab gets solved).
const channel = typeof BroadcastChannel === 'undefined'
    ? null
    : new BroadcastChannel('scioapp.cache')
if (channel) channel.onmessage = e => drop(e.data)

function drop(groups) {
    for (const key of [...entries.keys()])
        if (groups.includes(key.split(':')[0])) entries.delete(key)
}

export function invalidate(...groups) {
    drop(groups)
    if (channel) channel.postMessage(groups)
}

export function hasCached(key) {
    const entry = entries.get(key)
    return !!entry && Date.now() < entry.expires
}

// Resolve `key` from the cache, or call `fetch` and keep the result for `ttl` ms.
// The promise itself is stored, so simultaneous callers share one request.
export async function cached(key, ttl, fetch, { fresh = false } = {}) {
    if (fresh || !hasCached(key)) {
        for (const [k, e] of [...entries])
            if (Date.now() >= e.expires) entries.delete(k)

        const entry = { promise: fetch(), expires: Date.now() + ttl }
        entries.set(key, entry)
        // Don't cache failures
        entry.promise.catch(() => {
            if (entries.get(key) === entry) entries.delete(key)
        })
    }
    const data = await entries.get(key).promise
    // Pages modify the data they get (e.g. topic.checked), so hand out copies
    return JSON.parse(JSON.stringify(data))
}
