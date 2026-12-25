package io.github.ilhamelmujib.suraes;

import com.intellij.openapi.fileChooser.FileChooserDescriptorFactory;
import com.intellij.openapi.options.Configurable;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.project.ProjectManager;
import com.intellij.openapi.ui.TextFieldWithBrowseButton;
import com.intellij.util.ui.FormBuilder;
import com.redhat.devtools.lsp4ij.LanguageServerManager;
import org.jetbrains.annotations.Nls;
import org.jetbrains.annotations.Nullable;

import javax.swing.JComponent;

/** Settings | Tools | suraes: the path of the {@code suraes} command. */
public final class SuraesConfigurable implements Configurable {
    private TextFieldWithBrowseButton path;

    @Override
    public @Nls String getDisplayName() {
        return "suraes";
    }

    @Override
    public @Nullable JComponent createComponent() {
        path = new TextFieldWithBrowseButton();
        path.addBrowseFolderListener(null,
                FileChooserDescriptorFactory.createSingleFileNoJarsDescriptor()
                        .withTitle("The suraes Command"));
        return FormBuilder.createFormBuilder()
                .addLabeledComponent("Path of the suraes command:", path)
                .addTooltip("Empty: suraes on the PATH, then ~/.suraes/bin, Homebrew and Nix. Now: "
                        + SuraesBinary.find())
                .addComponentFillVertically(new javax.swing.JPanel(), 0)
                .getPanel();
    }

    @Override
    public boolean isModified() {
        return path != null && !path.getText().trim().equals(SuraesSettings.getInstance().getPath());
    }

    @Override
    public void apply() {
        SuraesSettings.getInstance().setPath(path.getText());
        // the server of each open project starts again, with the new command
        for (Project project : ProjectManager.getInstance().getOpenProjects()) {
            LanguageServerManager manager = LanguageServerManager.getInstance(project);
            manager.stop(SuraesServerFactory.SERVER_ID);
            manager.start(SuraesServerFactory.SERVER_ID);
        }
    }

    @Override
    public void reset() {
        path.setText(SuraesSettings.getInstance().getPath());
    }

    @Override
    public void disposeUIResources() {
        path = null;
    }
}
