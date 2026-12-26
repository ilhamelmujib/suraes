package io.github.ilhamelmujib.suraes;

import com.intellij.execution.ExecutionException;
import com.intellij.execution.configurations.GeneralCommandLine;
import com.intellij.execution.process.ProcessOutput;
import com.intellij.execution.util.ExecUtil;
import com.intellij.openapi.progress.ProgressIndicator;
import com.intellij.openapi.util.SystemInfo;
import com.intellij.openapi.util.io.NioFiles;
import com.intellij.util.io.HttpRequests;
import com.intellij.util.system.CpuArch;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.Nullable;

import java.io.IOException;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

/**
 * Puts the newest release of suraes in {@code ~/.suraes}: the archive of this machine from
 * the project's GitHub releases, checked against the release's SHA256SUMS. The VS Code
 * extension installs to the same place in the same way (services/suraes-install.ts).
 */
final class SuraesInstaller {
    static final String REPOSITORY = "https://github.com/ilhamelmujib/suraes";

    private SuraesInstaller() {
    }

    /** The release's name of this machine; null when there is no release for it. */
    static @Nullable String target() {
        if (SystemInfo.isWindows) {
            // Windows on ARM runs programs for x86-64
            return "x86_64-windows";
        }
        String os = SystemInfo.isMac ? "macos" : SystemInfo.isLinux ? "linux" : null;
        String cpu = CpuArch.isArm64() ? "aarch64" : CpuArch.isIntel64() ? "x86_64" : null;
        return os == null || cpu == null ? null : cpu + "-" + os;
    }

    /** Installs into {@code home/.suraes} and gives the command. */
    static @NotNull Path install(@NotNull String repository, @NotNull Path home, @NotNull String target,
                                 @NotNull ProgressIndicator progress) throws IOException {
        progress.setText("Looking for the newest suraes");
        // the page of the latest release redirects to its tag
        String page = HttpRequests.request(repository + "/releases/latest").connect(request -> {
            request.getInputStream();
            URL reached = request.getConnection().getURL();
            return reached.getPath();
        });
        String tag = page.substring(page.lastIndexOf('/') + 1);
        if (!tag.matches("v\\d+\\.\\d+\\.\\d+")) {
            throw new IOException("No release found at " + repository);
        }
        String name = "suraes-" + tag.substring(1) + "-" + target;
        String files = repository + "/releases/download/" + tag + "/";
        boolean windows = target.endsWith("-windows");
        String file = name + (windows ? ".zip" : ".tar.gz");
        String program = windows ? "suraes.exe" : "suraes";
        String expected = sum(HttpRequests.request(files + "SHA256SUMS").readString(progress), file);
        if (expected == null) {
            throw new IOException("suraes " + tag.substring(1) + " has no download for " + target + " yet");
        }

        Path root = home.resolve(".suraes");
        Files.createDirectories(root);
        Path work = Files.createTempDirectory(root, "install-");
        try {
            progress.setText("Downloading suraes " + tag.substring(1));
            Path archive = work.resolve(file);
            HttpRequests.request(files + file).saveToFile(archive, progress);
            if (!sha256(archive).equals(expected)) {
                throw new IOException("The download is damaged: its checksum is not the one of the release");
            }
            progress.setText("Installing suraes " + tag.substring(1));
            // Windows's own tar reads .zip; the one of Git, first on many PATHs, does not
            String tar = windows ? Path.of(System.getenv("SystemRoot"), "System32", "tar.exe").toString() : "tar";
            run(new GeneralCommandLine(tar, "-xf", archive.toString(), "-C", work.toString()));
            Path command = work.resolve(name).resolve("bin").resolve(program);
            // a command that does not run here is not installed
            run(new GeneralCommandLine(command.toString(), "version"));
            Path installed = root.resolve("bin").resolve(program);
            Files.createDirectories(installed.getParent());
            Files.move(command, installed, StandardCopyOption.REPLACE_EXISTING);
            return installed;
        } finally {
            NioFiles.deleteRecursively(work);
        }
    }

    /** The checksum of {@code file} in a SHA256SUMS; null when it is not in the release. */
    static @Nullable String sum(@NotNull String sums, @NotNull String file) {
        for (String line : sums.split("\n")) {
            String[] parts = line.trim().split("\\s+");
            if (parts.length == 2 && parts[1].equals(file)) {
                return parts[0];
            }
        }
        return null;
    }

    private static String sha256(Path file) throws IOException {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(file)));
        } catch (NoSuchAlgorithmException error) {
            throw new IOException(error);
        }
    }

    private static void run(GeneralCommandLine line) throws IOException {
        try {
            ProcessOutput output = ExecUtil.execAndGetOutput(line, 60_000);
            if (output.isTimeout() || output.getExitCode() != 0) {
                throw new IOException("`" + line.getCommandLineString() + "` failed: " + output.getStderr().trim());
            }
        } catch (ExecutionException error) {
            throw new IOException(error.getMessage(), error);
        }
    }
}
