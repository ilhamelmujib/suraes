use zed_extension_api::{self as zed, settings::LspSettings, LanguageServerId, Result};

/// The name of the language server in `extension.toml`, and the key of its settings.
const SERVER_NAME: &str = "suraes";

struct SuraesExtension;

impl SuraesExtension {
    /// The `suraes` binary: a path from the settings, then the one on the PATH.
    fn binary_path(&self, worktree: &zed::Worktree) -> Result<String> {
        let settings = LspSettings::for_worktree(SERVER_NAME, worktree).ok();
        if let Some(path) = settings
            .as_ref()
            .and_then(|s| s.binary.as_ref())
            .and_then(|b| b.path.clone())
        {
            return Ok(path);
        }
        worktree.which("suraes").ok_or_else(|| {
            "the `suraes` command was not found. Install suraes and put it on your PATH, \
             or set \"lsp\": { \"suraes\": { \"binary\": { \"path\": \"/path/to/suraes\" } } } \
             in your Zed settings."
                .to_string()
        })
    }
}

impl zed::Extension for SuraesExtension {
    fn new() -> Self {
        SuraesExtension
    }

    fn language_server_command(
        &mut self,
        _language_server_id: &LanguageServerId,
        worktree: &zed::Worktree,
    ) -> Result<zed::Command> {
        let settings = LspSettings::for_worktree(SERVER_NAME, worktree).ok();
        let args = settings
            .as_ref()
            .and_then(|s| s.binary.as_ref())
            .and_then(|b| b.arguments.clone())
            .unwrap_or_else(|| vec!["lsp".to_string()]);
        Ok(zed::Command {
            command: self.binary_path(worktree)?,
            args,
            env: worktree.shell_env(),
        })
    }
}

zed::register_extension!(SuraesExtension);
