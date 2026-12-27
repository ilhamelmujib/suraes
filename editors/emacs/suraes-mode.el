;;; suraes-mode.el --- Major mode for the Suraes language -*- lexical-binding: t; -*-

;; Copyright (C) 2026 the Suraes project

;; Author: Muhamad Ilham <ilhamelmujib@users.noreply.github.com>
;; Assisted-by: Claude:claude-fable-5-2
;; URL: https://github.com/ilhamelmujib/suraes-mode
;; Version: 0.1.1
;; Package-Requires: ((emacs "27.1"))
;; Keywords: languages
;; SPDX-License-Identifier: Apache-2.0

;; Licensed under the Apache License, Version 2.0 (the "License"); you may not use
;; this file except in compliance with the License.  You may obtain a copy of the
;; License at
;;
;;     http://www.apache.org/licenses/LICENSE-2.0
;;
;; Unless required by applicable law or agreed to in writing, software distributed
;; under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR
;; CONDITIONS OF ANY KIND, either express or implied.  See the License for the
;; specific language governing permissions and limitations under the License.

;;; Commentary:

;; A major mode for Suraes source files (.sur): highlighting, indentation by brackets
;; as `suraes fmt' writes it, comments, Imenu, and commands to run, test and format the
;; file.  With Eglot (part of Emacs 29 and later), `M-x eglot' starts the language
;; server, `suraes lsp', for diagnostics, documentation, go to definition and
;; formatting.
;;
;; The token classes follow the TextMate grammar of the VS Code extension.

;;; Code:

(require 'compile)
(require 'rx)

(defgroup suraes nil
  "The Suraes language."
  :group 'languages
  :prefix "suraes-")

(defcustom suraes-command "suraes"
  "The Suraes command.
Its name, looked up in the variable `exec-path', or its path."
  :type 'string)

(defcustom suraes-indent-offset 4
  "The width of one level of indentation.  `suraes fmt' writes four spaces."
  :type 'integer
  :safe #'integerp)

(defconst suraes--keywords
  '("if" "else" "for" "while" "loop" "when" "match" "select" "break" "continue"
    "return" "defer" "in" "do" "let" "var" "const" "import" "extend" "extension"
    "arena" "scope" "spawn" "par" "unsafe" "where" "and" "or" "not" "as"
    "fun" "fn" "struct" "enum" "protocol" "trait" "class" "typealias" "type"
    "public" "pub" "static" "mutating" "mut" "take" "inout" "dyn"))

(defconst suraes--constants '("true" "false" "nil" "none" "self" "Self"))

(defconst suraes--primitives
  '("Int" "Int8" "Int16" "Int32" "Int64" "UInt8" "UInt16" "UInt32" "UInt64"
    "Double" "Float" "Float16" "BFloat16" "String" "Bool" "Char" "dim"))

(defconst suraes--name (rx (in "A-Za-z_") (* (in "A-Za-z0-9_"))))

(defun suraes--in-code-p ()
  "Whether point is outside strings and comments."
  (not (nth 8 (syntax-ppss))))

(defun suraes--match-interpolation (limit)
  "Find the next {…} of a string before LIMIT; the match is the whole of it.
{{ and }} are escapes, and raw strings have none."
  (let (found)
    (while (and (not found) (re-search-forward "{" limit t))
      (let ((state (syntax-ppss))
            (start (1- (point))))
        (cond
         ((not (nth 3 state)))
         ;; \{ is an escape
         ((nth 5 (save-excursion (syntax-ppss start))))
         ((eq (char-before (nth 8 state)) ?r))
         ((eq (char-after) ?{) (forward-char))
         (t
          (let ((depth 1))
            (while (and (> depth 0) (< (point) limit) (not (eolp)))
              (pcase (char-after)
                (?{ (setq depth (1+ depth)))
                (?} (setq depth (1- depth))))
              (forward-char))
            (when (= depth 0)
              (set-match-data (list start (point)))
              (setq found t)))))))
    found))

(defconst suraes-font-lock-keywords
  `(;; @attribute, but not the matrix product a @ b
    (,(concat "\\(?:^\\|[^[:alnum:]_)}\\]]\\)\\(@" suraes--name "\\)")
     (1 font-lock-preprocessor-face))
    (,(concat "\\_<\\(?:fun\\|fn\\)\\s-+\\(" suraes--name "\\)")
     (1 font-lock-function-name-face))
    (,(concat "\\_<" (regexp-opt '("struct" "enum" "protocol" "trait" "class" "typealias" "type"))
              "\\s-+\\(" suraes--name "\\)")
     (1 font-lock-type-face))
    ;; `fun f() fails -> T'
    (")\\s-*\\(fails\\)\\_>" (1 font-lock-keyword-face))
    (,(regexp-opt suraes--keywords 'symbols) . font-lock-keyword-face)
    (,(regexp-opt suraes--constants 'symbols) . font-lock-constant-face)
    (,(regexp-opt suraes--primitives 'symbols) . font-lock-type-face)
    ("\\_<[A-Z][A-Z0-9_]+\\_>" . font-lock-constant-face)
    ("\\_<[A-Z][A-Za-z0-9_]*\\_>" . font-lock-type-face)
    ;; escapes and interpolation inside strings, over the string face
    ("\\\\\\(?:[ntr0\\\\\"'{}]\\|u{[[:xdigit:]]\\{1,6\\}}\\)"
     (0 (when (nth 3 (syntax-ppss)) 'font-lock-escape-face) t))
    (suraes--match-interpolation (0 'font-lock-variable-name-face t)))
  "Highlighting for `suraes-mode'.")

(defvar suraes-mode-syntax-table
  (let ((table (make-syntax-table)))
    ;; // to the end of the line, and /* … */, which nests
    (modify-syntax-entry ?/ ". 124" table)
    (modify-syntax-entry ?* ". 23bn" table)
    (modify-syntax-entry ?\n ">" table)
    (modify-syntax-entry ?\" "\"" table)
    (modify-syntax-entry ?' "." table)
    (modify-syntax-entry ?\\ "\\" table)
    (modify-syntax-entry ?_ "_" table)
    (modify-syntax-entry ?@ "." table)
    (dolist (c '(?+ ?- ?% ?& ?| ?^ ?~ ?< ?> ?= ?! ??))
      (modify-syntax-entry c "." table))
    table)
  "The syntax table of `suraes-mode'.")

(defconst suraes--syntax-propertize
  (syntax-propertize-rules
   ;; 'c' and '\n' are character literals: the quotes are string delimiters there only
   ((rx (group "'") (or (seq "\\" (or (in "ntr0\\\"'") (seq "u{" (** 1 6 hex) "}")))
                        (not (in "'\\\n")))
        (group "'"))
    (1 "\"") (2 "\""))
   ;; """ … """ is one string, which may span lines
   ((rx (group "\"") "\"" (group "\""))
    (1 (unless (nth 4 (save-excursion (syntax-ppss (match-beginning 0)))) "|"))
    (2 (unless (nth 4 (save-excursion (syntax-ppss (match-beginning 0)))) "|")))))

(defun suraes-indent-line ()
  "Indent the line by the brackets around it, as `suraes fmt' does."
  (interactive)
  (let* ((state (save-excursion (syntax-ppss (line-beginning-position))))
         (target
          (cond
           ;; inside a string or a block comment: leave the line alone
           ((nth 8 state) nil)
           ((null (nth 1 state)) 0)
           (t (save-excursion
                (back-to-indentation)
                (let ((closing (looking-at-p "[]})]")))
                  (goto-char (nth 1 state))
                  (+ (current-indentation)
                     (if closing 0 suraes-indent-offset))))))))
    (when target
      (if (<= (current-column) (current-indentation))
          (indent-line-to target)
        (save-excursion (indent-line-to target))))))

(defun suraes--file ()
  "The file of the buffer, saved."
  (unless buffer-file-name
    (user-error "Save the buffer to a file first"))
  (save-buffer)
  buffer-file-name)

(defun suraes-run ()
  "Run the file with `suraes run'."
  (interactive)
  (compile (format "%s run %s" suraes-command (shell-quote-argument (suraes--file)))))

(defun suraes-test ()
  "Run the tests of the file with `suraes test'."
  (interactive)
  (compile (format "%s test %s" suraes-command (shell-quote-argument (suraes--file)))))

(defun suraes-check ()
  "Check the file with `suraes check'."
  (interactive)
  (compile (format "%s check %s" suraes-command (shell-quote-argument (suraes--file)))))

(defun suraes-format-buffer ()
  "Format the file with `suraes fmt' and read it again."
  (interactive)
  (let ((file (suraes--file)))
    (if (zerop (call-process suraes-command nil "*suraes fmt*" nil "fmt" file))
        (revert-buffer t t t)
      (display-buffer "*suraes fmt*"))))

(defvar suraes-mode-map
  (let ((map (make-sparse-keymap)))
    (define-key map (kbd "C-c C-r") #'suraes-run)
    (define-key map (kbd "C-c C-t") #'suraes-test)
    (define-key map (kbd "C-c C-k") #'suraes-check)
    (define-key map (kbd "C-c C-f") #'suraes-format-buffer)
    map)
  "The keys of `suraes-mode'.")

;;;###autoload
(define-derived-mode suraes-mode prog-mode "Suraes"
  "Major mode for Suraes source files."
  :syntax-table suraes-mode-syntax-table
  (setq-local comment-start "// ")
  (setq-local comment-end "")
  (setq-local comment-start-skip "//[/!]*\\s-*\\|/\\*+\\s-*")
  (setq-local comment-multi-line t)
  (setq-local indent-tabs-mode nil)
  (setq-local tab-width suraes-indent-offset)
  (setq-local indent-line-function #'suraes-indent-line)
  (setq-local electric-indent-chars (append "{}()[]" electric-indent-chars))
  (setq-local syntax-propertize-function suraes--syntax-propertize)
  (setq-local font-lock-defaults '(suraes-font-lock-keywords))
  (setq-local imenu-generic-expression
              `(("Functions" ,(concat "^\\s-*\\(?:\\(?:public\\|pub\\|static\\|mutating\\)\\s-+\\)*\\(?:fun\\|fn\\)\\s-+\\(" suraes--name "\\)") 1)
                ("Types" ,(concat "^\\s-*\\(?:\\(?:public\\|pub\\)\\s-+\\)?\\(?:struct\\|enum\\|protocol\\|trait\\|class\\|typealias\\|type\\)\\s-+\\(" suraes--name "\\)") 1))))

;; error: message, then  --> file.sur:3:5
(add-to-list 'compilation-error-regexp-alist-alist
             '(suraes "^ *--> \\([^:\n]+\\):\\([0-9]+\\):\\([0-9]+\\)$" 1 2 3))
(add-to-list 'compilation-error-regexp-alist 'suraes)

(defvar eglot-server-programs)
(with-eval-after-load 'eglot
  (add-to-list 'eglot-server-programs
               '(suraes-mode . (lambda (&rest _) (list suraes-command "lsp")))))

;;;###autoload
(add-to-list 'auto-mode-alist '("\\.sur\\'" . suraes-mode))

(provide 'suraes-mode)

;;; suraes-mode.el ends here
