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

const MARKDOWN_CACHE_MAX = 30
const markdownCache = new Map()

export const renderMarkdown = markdown => {
  if (!markdownCache.has(markdown)) {
    if (markdownCache.size >= MARKDOWN_CACHE_MAX) {
      markdownCache.delete(markdownCache.keys().next().value)
    }
    markdownCache.set(
      markdown,
      DOMPurify.sanitize(marked.parse(markdown), DOMPURIFY_CONFIG)
    )
  }
  return html`${unsafeHTML(markdownCache.get(markdown))}`
}
