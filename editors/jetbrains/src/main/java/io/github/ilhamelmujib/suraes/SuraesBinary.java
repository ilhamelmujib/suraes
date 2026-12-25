package io.github.ilhamelmujib.suraes;

import com.intellij.openapi.util.SystemInfo;
import com.intellij.openapi.util.text.StringUtil;
import com.intellij.util.EnvironmentUtil;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.Nullable;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * Where the {@code suraes} command is: the setting, else {@code suraes} on the PATH, else
 * the folders an installer puts it in. The PATH is the one of the user's shell, which an
 * IDE started from the Dock or a launcher does not have itself.
 */
public final class SuraesBinary {
    private SuraesBinary() {
    }

    /** The {@code suraes} to run; {@code "suraes"} when none is found, so the error names the command. */
    public static @NotNull String find() {
        return find(SuraesSettings.getInstance().getPath(), EnvironmentUtil.getValue("PATH"),
                System.getProperty("user.home"));
    }

    /** Whether there is a {@code suraes} to run. */
    public static boolean isFound() {
        String command = find();
        // a path that was set by hand may be gone
        return command.contains(File.separator) ? Files.isExecutable(Path.of(command)) : !command.equals("suraes");
    }

    static @NotNull String find(@Nullable String setting, @Nullable String pathVariable, @NotNull String home) {
        if (!StringUtil.isEmptyOrSpaces(setting)) {
            String path = setting.trim();
            return path.startsWith("~/") ? Path.of(home, path.substring(2)).toString() : path;
        }
        String exe = SystemInfo.isWindows ? "suraes.exe" : "suraes";
        List<Path> folders = new ArrayList<>();
        for (String dir : StringUtil.split(StringUtil.notNullize(pathVariable), File.pathSeparator)) {
            folders.add(Path.of(dir));
        }
        folders.add(Path.of(home, ".suraes", "bin"));
        folders.add(Path.of(home, ".local", "bin"));
        if (!SystemInfo.isWindows) {
            folders.add(Path.of("/opt/homebrew/bin"));
            folders.add(Path.of("/usr/local/bin"));
            folders.add(Path.of(home, ".nix-profile", "bin"));
            folders.add(Path.of("/home/linuxbrew/.linuxbrew/bin"));
        }
        for (Path folder : folders) {
            Path file = folder.resolve(exe);
            if (Files.isRegularFile(file) && Files.isExecutable(file)) {
                return file.toString();
            }
        }
        return "suraes";
    }
}
