/*
Renders Markdown from outside the app, such as chat answers or plugins'
release notes, as sanitised HTML with a short list of allowed tags
*/

import {html} from 'lit'
import {unsafeHTML} from 'lit/directives/unsafe-html.js'
import {marked} from 'marked'
import DOMPurify from 'dompurify'

marked.use({breaks: true})

const DOMPURIFY_CONFIG = {
  ALLOWED_TAGS: [
    'p',
    'br',
    'strong',
    'em',
    'b',
    'i',
    'ul',
    'ol',
    'li',
    'blockquote',
    'h1',
    'h2',
    'h3',
    'code',
    'pre',
    'a',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
  ],
  ALLOWED_ATTR: ['href'],
}

// Links to other sites, such as the documentation, open in a new tab so the
// app stays open; links to pages of the app are left to the router.
export function openExternalLinkInNewTab(node) {
  if (node.tagName !== 'A' || !node.hasAttribute('href')) {
    return
  }
  let url
  try {
    url = new URL(node.getAttribute('href'), window.location.href)
  } catch {
    return
  }
  if (
    ['http:', 'https:'].includes(url.protocol) &&
    url.origin !== window.location.origin
  ) {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noopener noreferrer')
  }
}

// own instance, so the hook applies to rendered Markdown only
const purify = DOMPurify(window)
purify.addHook('afterSanitizeAttributes', openExternalLinkInNewTab)

const MARKDOWN_CACHE_MAX = 30
const markdownCache = new Map()

export const renderMarkdown = markdown => {
  if (!markdownCache.has(markdown)) {
    if (markdownCache.size >= MARKDOWN_CACHE_MAX) {
      markdownCache.delete(markdownCache.keys().next().value)
    }
    markdownCache.set(
      markdown,
      purify.sanitize(marked.parse(markdown), DOMPURIFY_CONFIG)
    )
  }
  return html`${unsafeHTML(markdownCache.get(markdown))}`
}
