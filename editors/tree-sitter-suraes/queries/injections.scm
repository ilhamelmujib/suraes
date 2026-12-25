; Doc comments are Markdown. The leading `///` or `//!` is skipped.

((doc_comment) @injection.content
  (#set! injection.language "markdown")
  (#offset! @injection.content 0 3 0 0)
  (#set! injection.include-children))
