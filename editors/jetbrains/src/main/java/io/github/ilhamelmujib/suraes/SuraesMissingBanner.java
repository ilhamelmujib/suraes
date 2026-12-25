package io.github.ilhamelmujib.suraes;

import com.intellij.openapi.fileEditor.FileEditor;
import com.intellij.openapi.project.DumbAware;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.vfs.VirtualFile;
import com.intellij.ui.EditorNotificationPanel;
import com.intellij.ui.EditorNotificationProvider;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.Nullable;

import javax.swing.JComponent;
import java.util.function.Function;

/** A bar over a {@code .sur} file while there is no {@code suraes} command, with a button that installs it. */
public final class SuraesMissingBanner implements EditorNotificationProvider, DumbAware {
    @Override
    public @Nullable Function<? super FileEditor, ? extends JComponent> collectNotificationData(
            @NotNull Project project, @NotNull VirtualFile file) {
        if (!"sur".equals(file.getExtension()) || SuraesBinary.isFound()) {
            return null;
        }
        return editor -> {
            EditorNotificationPanel panel = new EditorNotificationPanel(editor, EditorNotificationPanel.Status.Warning);
            panel.setText("Errors, documentation and formatting need suraes, which is not installed");
            if (SuraesInstaller.target() != null) {
                panel.createActionLabel("Install suraes", () -> SuraesSetup.install(project));
            } else {
                panel.createActionLabel("Installation guide", SuraesSetup::openGuide);
            }
            panel.createActionLabel("I have it already…", () -> SuraesSetup.openSettings(project));
            return panel;
        };
    }
}
