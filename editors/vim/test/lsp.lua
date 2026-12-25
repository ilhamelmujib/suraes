-- Checks, in Neovim 0.11 or later, that lsp/suraes.lua starts `suraes lsp` for a .sur
-- file and that the server reports a type error:
--
--     nvim --headless -u NONE -l test/lsp.lua        (in editors/vim; suraes on the PATH)
vim.opt.runtimepath:prepend(vim.fn.getcwd())
vim.cmd('filetype plugin indent on')
vim.lsp.enable('suraes')

local dir = vim.fn.tempname()
vim.fn.mkdir(dir, 'p')
local file = dir .. '/main.sur'
vim.fn.writefile({ 'fun main() {', '    let x: Int = "a"', '    print(x)', '}' }, file)
vim.cmd.edit(file)

local function fail(message)
  io.stderr:write(message .. '\n')
  os.exit(1)
end

if not vim.wait(10000, function() return #vim.lsp.get_clients({ bufnr = 0, name = 'suraes' }) > 0 end) then
  fail('the server did not start for ' .. vim.bo.filetype)
end
if not vim.wait(15000, function() return #vim.diagnostic.get(0) > 0 end) then
  fail('no diagnostics from the server')
end
local d = vim.diagnostic.get(0)[1]
if d.lnum ~= 1 or not d.message:find('mismatched types', 1, true) then
  fail('unexpected diagnostic: line ' .. d.lnum .. ': ' .. d.message)
end
print('suraes lsp: line ' .. (d.lnum + 1) .. ': ' .. d.message)
os.exit(0)
