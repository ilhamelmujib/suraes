;;; eglot-test.el --- suraes lsp through Eglot -*- lexical-binding: t; -*-

;;; Commentary:

;; Checks that Eglot starts `suraes lsp' for a .sur file and gets its diagnostics.
;; In editors/emacs, with suraes on the PATH (Emacs 29 or later):
;;
;;     emacs -Q --batch -L . -l test/eglot-test.el

;;; Code:

(require 'suraes-mode)
(require 'eglot)
(require 'flymake)

(let* ((dir (make-temp-file "suraes-eglot" t))
       (file (expand-file-name "main.sur" dir)))
  (with-temp-file file
    (insert "fun main() {\n    let x: Int = \"a\"\n    print(x)\n}\n"))
  (with-current-buffer (find-file-noselect file)
    (unless (eq major-mode 'suraes-mode)
      (error "The mode is %s" major-mode))
    ;; `eglot-ensure' waits for the command loop, which a batch run does not have
    (eglot-ensure)
    (run-hooks 'post-command-hook)
    (let ((tries 0) found)
      (while (and (not found) (< tries 200))
        (accept-process-output nil 0.1)
        (setq tries (1+ tries))
        (when (and (eglot-current-server) (bound-and-true-p flymake-mode))
          ;; a buffer that is not shown is not checked by itself
          (when (zerop (% tries 10)) (flymake-start))
          (setq found (flymake-diagnostics))))
      (unless (eglot-current-server)
        (error "Eglot did not start suraes lsp"))
      (unless found
        (error "No diagnostics from suraes lsp"))
      (let ((d (car found)))
        (unless (and (= (line-number-at-pos (flymake-diagnostic-beg d)) 2)
                     (string-match-p "mismatched types" (flymake-diagnostic-text d)))
          (error "Unexpected diagnostic: %s" (flymake-diagnostic-text d)))
        (message "suraes lsp: line 2: %s" (flymake-diagnostic-text d))))
    (ignore-errors (eglot-shutdown (eglot-current-server))))
  (delete-directory dir t))

;;; eglot-test.el ends here
