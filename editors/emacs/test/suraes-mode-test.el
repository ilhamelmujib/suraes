;;; suraes-mode-test.el --- Tests of suraes-mode -*- lexical-binding: t; -*-

;;; Commentary:

;; In editors/emacs:
;;
;;     emacs -Q --batch -L . -l test/suraes-mode-test.el -f ert-run-tests-batch-and-exit

;;; Code:

(require 'ert)
(require 'imenu)
(require 'suraes-mode)

(defconst suraes-test--sample
  (expand-file-name "sample.sur" (file-name-directory (or load-file-name buffer-file-name))))

(defmacro suraes-test--with-sample (&rest body)
  "Run BODY in a fontified buffer of the sample file."
  `(with-temp-buffer
     (insert-file-contents suraes-test--sample)
     (suraes-mode)
     (font-lock-ensure)
     ,@body))

(defun suraes-test--face (line text)
  "The face of the first character of TEXT on the first line with LINE."
  (goto-char (point-min))
  (search-forward line)
  (goto-char (line-beginning-position))
  (search-forward text (line-end-position))
  (let ((face (get-text-property (match-beginning 0) 'face)))
    (if (listp face) (car face) face)))

(ert-deftest suraes-test-file-name ()
  (should (eq (cdr (assoc "\\.sur\\'" auto-mode-alist)) 'suraes-mode)))

(ert-deftest suraes-test-faces ()
  (suraes-test--with-sample
   (dolist (case '(("//! A module" "//!" font-lock-comment-delimiter-face)
                   ("/// Adds" "Adds" font-lock-comment-face)
                   ("@inline" "@inline" font-lock-preprocessor-face)
                   ("public fun add" "public" font-lock-keyword-face)
                   ("public fun add" "fun" font-lock-keyword-face)
                   ("public fun add" "add" font-lock-function-name-face)
                   ("public fun add" "Int" font-lock-type-face)
                   ("return a + b" "return" font-lock-keyword-face)
                   ("struct Point" "Point" font-lock-type-face)
                   ("const MAX_SIZE" "MAX_SIZE" font-lock-constant-face)
                   ("let p = Point(" "\"sur\"" font-lock-string-face)
                   ("a /* nested" "nested" font-lock-comment-face)
                   ("a /* nested" "comment */" font-lock-comment-face)
                   ("let s = \"sum" "sum" font-lock-string-face)
                   ("let s = \"sum" "{add" font-lock-variable-name-face)
                   ("let s = \"sum" "{{literal" font-lock-string-face)
                   ("let s = \"sum" "\\n" font-lock-escape-face)
                   ("let json =" "\\{" font-lock-escape-face)
                   ("let json =" "key" font-lock-string-face)
                   ("let json =" "{a}" font-lock-variable-name-face)
                   ("let raw" "{x}" font-lock-string-face)
                   ("let c =" "'\\n'" font-lock-string-face)
                   ("if p.x > 2" "and" font-lock-keyword-face)
                   ("if p.x > 2" "false" font-lock-constant-face)
                   ("let m = a @ b" "@" nil)))
     (should (equal (list (nth 0 case) (nth 1 case) (suraes-test--face (nth 0 case) (nth 1 case)))
                    case)))))

(ert-deftest suraes-test-indentation ()
  "The sample is formatted as `suraes fmt' writes it: indenting changes nothing,
and brings back the indentation of a file that lost it."
  (suraes-test--with-sample
   (let ((before (buffer-substring-no-properties (point-min) (point-max))))
     (indent-region (point-min) (point-max))
     (should (equal (buffer-substring-no-properties (point-min) (point-max)) before))
     (goto-char (point-min))
     (while (re-search-forward "^[ \t]+" nil t)
       ;; not inside the block comment or a string
       (unless (save-match-data (nth 8 (syntax-ppss)))
         (replace-match "")))
     (indent-region (point-min) (point-max))
     (should (equal (buffer-substring-no-properties (point-min) (point-max)) before)))))

(ert-deftest suraes-test-comments ()
  (suraes-test--with-sample
   (goto-char (point-min))
   (search-forward "return a + b")
   (comment-line 1)
   (forward-line -1)
   (should (looking-at-p "    // return a \\+ b"))))

(ert-deftest suraes-test-imenu ()
  (suraes-test--with-sample
   (let ((index (funcall imenu-create-index-function)))
     (should (assoc "add" (cdr (assoc "Functions" index))))
     (should (assoc "main" (cdr (assoc "Functions" index))))
     (should (assoc "Point" (cdr (assoc "Types" index)))))))

(provide 'suraes-mode-test)

;;; suraes-mode-test.el ends here
