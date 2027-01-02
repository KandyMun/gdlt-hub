// Links that people type in. What is saved can also be written past the site (see
// firestore.rules), so a link is checked both when it is typed and when it is shown.

// The link, when it is an ordinary web address; nothing for `javascript:` and the like.
export const safeLink = (url: unknown): string | undefined =>
  typeof url === 'string' && /^https?:\/\/[^ ]+$/i.test(url) ? url : undefined

// Accept a bare domain/handle by defaulting to https, then validate.
// Returns a cleaned URL string, or null if it can't be made into a valid http(s) URL.
export function normalizeUrl(input: string): string | null {
  const raw = input.trim()
  if (!raw) return null
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  try {
    const u = new URL(withScheme)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    if (!u.hostname.includes('.')) return null
    return u.toString()
  } catch {
    return null
  }
}
