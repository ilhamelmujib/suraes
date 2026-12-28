// External scanner for the Suraes grammar.
//
// It handles what a context-free lexer cannot:
//   * statement-ending newlines (`_newline`), which are not emitted where the
//     next line continues the expression with `.`, `?.` or `??`;
//   * newlines between `when` / `select` arms (`_arm_newline`), where a line that
//     starts with `.` is a new arm and never a continuation;
//   * the `{` that opens a lambda, a block after a condition and a block after
//     `->` / `defer` / `spawn`. In the head of `if`, `while`, `for` and `when` the
//     parser looks one line further, as the compiler does (`head_closure`);
//   * the `[` after a call and a space that ends its line: a list with a line for each
//     element (`Column(gap=8) [`);
//   * nested block comments;
//   * the text between the quotes of a string, with its `{expr}` holes.

#include "tree_sitter/parser.h"

enum TokenType {
  NEWLINE,
  ARM_NEWLINE,
  LAMBDA_OPEN,
  HEAD_OPEN,
  BODY_OPEN,
  LIST_OPEN,
  STRING_CONTENT,
  TSTRING_CONTENT,
  BLOCK_COMMENT,
  ERROR_SENTINEL,
};

void *tree_sitter_suraes_external_scanner_create(void) { return NULL; }
void tree_sitter_suraes_external_scanner_destroy(void *p) { (void)p; }
unsigned tree_sitter_suraes_external_scanner_serialize(void *p, char *b) {
  (void)p; (void)b;
  return 0;
}
void tree_sitter_suraes_external_scanner_deserialize(void *p, const char *b, unsigned n) {
  (void)p; (void)b; (void)n;
}

static inline void adv(TSLexer *l) { l->advance(l, false); }
static inline void skip(TSLexer *l) { l->advance(l, true); }

static bool is_word(int32_t c) {
  return c == '_' || (c >= '0' && c <= '9') || (c >= 'a' && c <= 'z') ||
         (c >= 'A' && c <= 'Z') || c > 127;
}

// Skips a block comment; the lexer is at the `/` of `/*`.
static void skip_block_comment(TSLexer *l) {
  adv(l); adv(l);
  int depth = 1;
  while (!l->eof(l) && depth > 0) {
    if (l->lookahead == '/') {
      adv(l);
      if (l->lookahead == '*') { adv(l); depth++; }
    } else if (l->lookahead == '*') {
      adv(l);
      if (l->lookahead == '/') { adv(l); depth--; }
    } else {
      adv(l);
    }
  }
}

static void skip_interp(TSLexer *l);

// Skips a string; the lexer is at the opening `"`.
static void skip_string(TSLexer *l) {
  adv(l);
  bool triple = false;
  if (l->lookahead == '"') {
    adv(l);
    if (l->lookahead == '"') { adv(l); triple = true; }
    else return; // empty string ""
  }
  while (!l->eof(l)) {
    int32_t c = l->lookahead;
    if (c == '\\') { adv(l); if (!l->eof(l)) adv(l); }
    else if (c == '"') {
      if (!triple) { adv(l); return; }
      adv(l);
      if (l->lookahead == '"') {
        adv(l);
        if (l->lookahead == '"') { adv(l); return; }
      }
    } else if (c == '{') {
      adv(l);
      if (l->lookahead == '{') adv(l); else skip_interp(l);
    } else if (c == '\n' && !triple) {
      return;
    } else adv(l);
  }
}

// After the `{` of an interpolation: skips to the matching `}`.
static void skip_interp(TSLexer *l) {
  int depth = 1;
  while (!l->eof(l) && depth > 0) {
    int32_t c = l->lookahead;
    if (c == '"') skip_string(l);
    else if (c == '{') { depth++; adv(l); }
    else if (c == '}') { depth--; adv(l); }
    else adv(l);
  }
}

static void skip_char(TSLexer *l) {
  adv(l);
  if (l->lookahead == '\\') {
    adv(l);
    while (!l->eof(l) && l->lookahead != '\'' && l->lookahead != '\n') adv(l);
  } else if (l->lookahead != '\n') {
    adv(l);
  }
  if (l->lookahead == '\'') adv(l);
}

// Whether the `{` under the cursor opens a trailing lambda in the head of an
// `if`, `while`, `for` or `when`, as `headClosure` in compiler/parser.sur: the head
// goes on after the matching `}`, to a `{` on the same line.
static bool head_closure(TSLexer *l) {
  int depth = 1; // the `{` is already consumed
  while (!l->eof(l)) {
    int32_t c = l->lookahead;
    if (c == '"') { skip_string(l); continue; }
    if (c == '\'') { skip_char(l); continue; }
    if (c == '/') {
      adv(l);
      if (l->lookahead == '/') { while (!l->eof(l) && l->lookahead != '\n') adv(l); }
      else if (l->lookahead == '*') {
        adv(l);
        int d = 1;
        while (!l->eof(l) && d > 0) {
          if (l->lookahead == '*') { adv(l); if (l->lookahead == '/') { adv(l); d--; } }
          else if (l->lookahead == '/') { adv(l); if (l->lookahead == '*') { adv(l); d++; } }
          else adv(l);
        }
      }
      continue;
    }
    if (c == '{' || c == '(' || c == '[') depth++;
    else if (c == '}' || c == ')' || c == ']') {
      depth--;
      if (depth == 0) { adv(l); break; }
    }
    adv(l);
  }
  // the rest of the line after the `}`
  depth = 0;
  while (!l->eof(l)) {
    int32_t c = l->lookahead;
    if (c == '\n') return false;
    if (c == '"') { skip_string(l); continue; }
    if (c == '\'') { skip_char(l); continue; }
    if (c == '/') {
      adv(l);
      if (l->lookahead == '/') return false;
      continue;
    }
    if (depth == 0) {
      if (c == '{') return true;
      if (c == '}' || c == ',' || c == ';') return false;
      if (c == '-' || c == '=') {
        adv(l);
        if (l->lookahead == '>') return false;
        continue;
      }
    }
    if (c == '(' || c == '[' || c == '{') { depth++; adv(l); continue; }
    if (c == ')' || c == ']' || c == '}') {
      depth--;
      if (depth < 0) return false;
      adv(l);
      continue;
    }
    if (is_word(c)) {
      char w[8];
      int n = 0;
      bool raw = false;
      while (is_word(l->lookahead)) {
        if (n < 7) w[n] = (char)l->lookahead;
        n++;
        adv(l);
      }
      if (n == 1 && w[0] == 'r' && l->lookahead == '"') raw = true;
      if (raw) {
        adv(l);
        while (!l->eof(l) && l->lookahead != '"' && l->lookahead != '\n') adv(l);
        if (l->lookahead == '"') adv(l);
        continue;
      }
      if (depth == 0 && n == 4 && w[0] == 'e' && w[1] == 'l' && w[2] == 's' && w[3] == 'e') return false;
      continue;
    }
    adv(l);
  }
  return false;
}

static bool scan_string(TSLexer *l, bool triple) {
  bool has = false;
  while (!l->eof(l)) {
    int32_t c = l->lookahead;
    if (c == '\\' || c == '{') break;
    if (c == '\n' && !triple) break;
    if (c == '"') {
      if (!triple) break;
      l->mark_end(l);
      int q = 0;
      while (l->lookahead == '"') { adv(l); q++; }
      if (q >= 3) return has;
      has = true;
      l->mark_end(l);
      continue;
    }
    if (c == '}') {
      l->mark_end(l);
      adv(l);
      if (l->lookahead == '}') return has; // `}}` is an escape
      has = true;
      l->mark_end(l);
      continue;
    }
    adv(l);
    has = true;
    l->mark_end(l);
  }
  return has;
}

bool tree_sitter_suraes_external_scanner_scan(void *payload, TSLexer *l, const bool *valid) {
  (void)payload;
  if (valid[ERROR_SENTINEL]) return false;

  if (valid[STRING_CONTENT] || valid[TSTRING_CONTENT]) {
    bool triple = valid[TSTRING_CONTENT];
    l->result_symbol = triple ? TSTRING_CONTENT : STRING_CONTENT;
    l->mark_end(l);
    return scan_string(l, triple);
  }

  bool spaced = false; // a space on this line before the token
  for (;;) {
    int32_t c = l->lookahead;
    if (c == ' ' || c == '\t' || c == '\r' || c == '\f') { spaced = true; skip(l); continue; }
    if (c == '\n') {
      if (valid[ARM_NEWLINE]) {
        adv(l);
        l->mark_end(l);
        l->result_symbol = ARM_NEWLINE;
        return true;
      }
      if (valid[NEWLINE]) {
        adv(l);
        l->mark_end(l);
        // look past blank lines and comments: a line that starts with `.`, `?.`,
        // `??`, `&&` or `||` continues the expression
        for (;;) {
          int32_t d = l->lookahead;
          if (d == ' ' || d == '\t' || d == '\r' || d == '\n' || d == '\f') { adv(l); continue; }
          if (d == '/') {
            adv(l);
            if (l->lookahead == '/') {
              while (!l->eof(l) && l->lookahead != '\n') adv(l);
              continue;
            }
            if (l->lookahead == '*') {
              // rare: a block comment between the lines; treat as the end
              break;
            }
            break;
          }
          break;
        }
        int32_t d = l->lookahead;
        if (d == 'e') {
          // `else` on the next line goes on with the `if` (but `else ->` is a `when` arm)
          const char *w = "else";
          int i = 0;
          while (w[i] && l->lookahead == w[i]) { adv(l); i++; }
          if (!w[i] && !is_word(l->lookahead)) {
            while (l->lookahead == ' ' || l->lookahead == '\t') adv(l);
            if (l->lookahead == '-') {
              adv(l);
              if (l->lookahead == '>') { l->result_symbol = NEWLINE; return true; }
            }
            return false;
          }
        }
        if (d == '.') {
          adv(l);
          if (l->lookahead != '.') return false;
        } else if (d == '?') {
          adv(l);
          if (l->lookahead == '.' || l->lookahead == '?') return false;
        } else if (d == '&' || d == '|') {
          adv(l);
          if (l->lookahead == d) return false;
        }
        l->result_symbol = NEWLINE;
        return true;
      }
      spaced = false;
      skip(l);
      continue;
    }
    break;
  }

  int32_t c = l->lookahead;
  if (c == '/') {
    adv(l);
    if (l->lookahead == '*' && valid[BLOCK_COMMENT]) {
      // lexer is after the `/`; finish the comment here
      adv(l);
      int depth = 1;
      while (!l->eof(l) && depth > 0) {
        if (l->lookahead == '/') {
          adv(l);
          if (l->lookahead == '*') { adv(l); depth++; }
        } else if (l->lookahead == '*') {
          adv(l);
          if (l->lookahead == '/') { adv(l); depth--; }
        } else adv(l);
      }
      l->result_symbol = BLOCK_COMMENT;
      l->mark_end(l);
      return true;
    }
    return false;
  }

  if (c == '[' && valid[LIST_OPEN] && spaced) {
    adv(l);
    l->mark_end(l);
    // a space or the end of the line after it, too (`Row [`, `Row [ a ]`)
    if (l->lookahead == '/') {
      adv(l);
      if (l->lookahead != '/') return false;
    } else if (l->lookahead != ' ' && l->lookahead != '\t' && l->lookahead != '\r' && l->lookahead != '\n') {
      return false;
    }
    l->result_symbol = LIST_OPEN;
    return true;
  }

  if (c == '{' && (valid[LAMBDA_OPEN] || valid[HEAD_OPEN] || valid[BODY_OPEN])) {
    adv(l);
    l->mark_end(l);
    if (valid[BODY_OPEN]) { l->result_symbol = BODY_OPEN; return true; }
    if (valid[HEAD_OPEN] && valid[LAMBDA_OPEN]) {
      l->result_symbol = head_closure(l) ? LAMBDA_OPEN : HEAD_OPEN;
      return true;
    }
    l->result_symbol = valid[HEAD_OPEN] ? HEAD_OPEN : LAMBDA_OPEN;
    return true;
  }
  return false;
}
