package io.github.ilhamelmujib.suraes;

import com.intellij.execution.configurations.GeneralCommandLine;
import com.intellij.openapi.project.Project;
import com.redhat.devtools.lsp4ij.LanguageServerFactory;
import com.redhat.devtools.lsp4ij.server.OSProcessStreamConnectionProvider;
import com.redhat.devtools.lsp4ij.server.StreamConnectionProvider;
import org.jetbrains.annotations.NotNull;

import java.nio.charset.StandardCharsets;

/** Starts {@code suraes lsp}, the language server that is part of the compiler. */
public final class SuraesServerFactory implements LanguageServerFactory {
    /** The id of the server in plugin.xml. */
    public static final String SERVER_ID = "suraes";

    @Override
    public @NotNull StreamConnectionProvider createConnectionProvider(@NotNull Project project) {
        GeneralCommandLine command = new GeneralCommandLine(SuraesBinary.find(), "lsp")
                .withCharset(StandardCharsets.UTF_8);
        if (project.getBasePath() != null) {
            command.withWorkDirectory(project.getBasePath());
        }
        return new OSProcessStreamConnectionProvider(command);
    }
}
