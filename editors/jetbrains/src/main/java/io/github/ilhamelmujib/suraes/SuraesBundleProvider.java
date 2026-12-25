package io.github.ilhamelmujib.suraes;

import com.intellij.ide.plugins.IdeaPluginDescriptor;
import com.intellij.ide.plugins.PluginManagerCore;
import com.intellij.openapi.extensions.PluginId;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.plugins.textmate.api.TextMateBundleProvider;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

/**
 * Gives the TextMate plugin the suraes grammar: the folder {@code textmate} of the
 * installed plugin, which holds the grammar of the VS Code extension.
 */
public final class SuraesBundleProvider implements TextMateBundleProvider {
    static final String PLUGIN_ID = "io.github.ilhamelmujib.suraes";

    @Override
    public @NotNull List<PluginBundle> getBundles() {
        IdeaPluginDescriptor plugin = PluginManagerCore.getPlugin(PluginId.getId(PLUGIN_ID));
        if (plugin == null) {
            return List.of();
        }
        Path bundle = plugin.getPluginPath().resolve("textmate");
        return Files.isDirectory(bundle) ? List.of(new PluginBundle("suraes", bundle)) : List.of();
    }
}
