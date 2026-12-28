export interface CoAuthor {
  name: string
  email: string
}

const CO_AUTHOR_TRAILER = /^\s*co-authored-by\s*:\s*(.+?)\s*$/gim

/**
 * Pull `Co-authored-by: Name <email>` trailers out of a commit body.
 * Duplicate trailers are collapsed, and a name-only trailer is still shown.
 */
export function parseCoAuthors(body: string): CoAuthor[] {
  const coAuthors: CoAuthor[] = []
  const seen = new Set<string>()

  for (const match of body.matchAll(CO_AUTHOR_TRAILER)) {
    const value = match[1].trim()
    if (!value) continue

    const angled = value.match(/^(.*?)\s*<\s*([^<>]+?)\s*>\s*$/)
    const name = (angled ? angled[1] : value).trim()
    const email = (angled ? angled[2] : '').trim()
    if (!name && !email) continue

    const key = `${name.toLowerCase()}\u0000${email.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)

    coAuthors.push({ name: name || email, email })
  }

  return coAuthors
}
