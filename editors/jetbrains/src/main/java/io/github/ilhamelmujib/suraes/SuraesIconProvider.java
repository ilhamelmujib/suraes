package io.github.ilhamelmujib.suraes;

import com.intellij.ide.FileIconProvider;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.util.IconLoader;
import com.intellij.openapi.vfs.VirtualFile;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.Nullable;

import javax.swing.Icon;

/** The suraes mark for {@code .sur} files, in place of the TextMate plugin's icon. */
public final class SuraesIconProvider implements FileIconProvider {
    static final Icon FILE = IconLoader.getIcon("/icons/suraes.svg", SuraesIconProvider.class);

    @Override
    public @Nullable Icon getIcon(@NotNull VirtualFile file, int flags, @Nullable Project project) {
        return !file.isDirectory() && "sur".equals(file.getExtension()) ? FILE : null;
    }
}
