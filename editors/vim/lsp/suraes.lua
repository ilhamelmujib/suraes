-- The suraes language server for Neovim 0.11 and later: with this plugin installed,
--
--     vim.lsp.enable('suraes')
--
-- starts `suraes lsp` for .sur files (diagnostics, hover, go to definition, formatting).
return {
  cmd = { 'suraes', 'lsp' },
  filetypes = { 'suraes' },
  root_markers = { 'suraes.toml', '.git' },
}
