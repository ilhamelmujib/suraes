package io.github.ilhamelmujib.suraes;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParseException;
import com.google.gson.JsonParser;
import com.intellij.execution.ExecutionException;
import com.intellij.execution.configurations.GeneralCommandLine;
import com.intellij.execution.process.OSProcessHandler;
import com.intellij.execution.process.ProcessEvent;
import com.intellij.execution.process.ProcessListener;
import com.intellij.execution.process.ProcessOutputTypes;
import com.intellij.ide.BrowserUtil;
import com.intellij.ide.plugins.IdeaPluginDescriptor;
import com.intellij.ide.plugins.PluginManagerCore;
import com.intellij.notification.Notification;
import com.intellij.notification.NotificationAction;
import com.intellij.notification.NotificationGroupManager;
import com.intellij.notification.NotificationType;
import com.intellij.openapi.actionSystem.ActionUpdateThread;
import com.intellij.openapi.actionSystem.AnActionEvent;
import com.intellij.openapi.application.PathManager;
import com.intellij.openapi.extensions.PluginId;
import com.intellij.openapi.fileEditor.FileEditorManager;
import com.intellij.openapi.ide.CopyPasteManager;
import com.intellij.openapi.options.ShowSettingsUtil;
import com.intellij.openapi.progress.ProgressIndicator;
import com.intellij.openapi.progress.ProgressManager;
import com.intellij.openapi.progress.Task;
import com.intellij.openapi.project.DumbAwareAction;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.ui.MessageDialogBuilder;
import com.intellij.openapi.util.Key;
import com.intellij.openapi.util.SystemInfo;
import com.intellij.openapi.util.text.StringUtil;
import com.intellij.openapi.vfs.LocalFileSystem;
import com.intellij.openapi.vfs.VirtualFile;
import com.intellij.util.EnvironmentUtil;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.Nullable;

import java.awt.datatransfer.StringSelection;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Consumer;
import java.util.stream.Stream;

/**
 * Sets up Hermes, an AI agent with free models, for the AI Chat of JetBrains AI Assistant:
 * runs {@code hermes/hermes-setup.cjs} of this plugin (the set-up of the VS Code extension,
 * src/cli/hermes-setup.ts there) and shows how it goes.
 */
public final class SuraesHermes extends DumbAwareAction {
    static final String AI_ASSISTANT = "com.intellij.ml.llm";
    private static final String TITLE = "Set Up Hermes";
    private static final AtomicBoolean running = new AtomicBoolean();

    /** What the set-up said last. */
    static final class Outcome {
        @Nullable JsonObject done;
        @Nullable JsonObject error;
    }

    @Override
    public @NotNull ActionUpdateThread getActionUpdateThread() {
        return ActionUpdateThread.BGT;
    }

    @Override
    public void update(@NotNull AnActionEvent event) {
        event.getPresentation().setEnabledAndVisible(event.getProject() != null);
    }

    @Override
    public void actionPerformed(@NotNull AnActionEvent event) {
        Project project = event.getProject();
        if (project == null) {
            return;
        }
        String keeps = SystemInfo.isWindows
                ? "Windows has no sandbox for it: it asks before every command."
                : "It runs in a sandbox and may write only in the open project.";
        boolean yes = MessageDialogBuilder.yesNo(TITLE,
                "Hermes is an AI agent that reads, writes and runs commands in the project, with free models that "
                        + "need no account. " + keeps + "\n\nThis installs Hermes Agent and 9router (a model router "
                        + "that starts at each login) for your user, and adds Hermes to AI Assistant. "
                        + "It takes a few minutes.").yesText(TITLE).noText("Cancel").ask(project);
        if (yes) {
            setUp(project, false);
        }
    }

    private static void setUp(@NotNull Project project, boolean replaceModel) {
        String node = findNode(EnvironmentUtil.getValue("PATH"), System.getProperty("user.home"));
        if (node == null) {
            Notification notification = notification("Hermes needs Node.js",
                    "Install Node.js 20 or later, then set up Hermes again.", NotificationType.WARNING);
            if (SystemInfo.isWindows) {
                copyAction(notification, "winget install --exact --id OpenJS.NodeJS.LTS");
            }
            notification.addAction(NotificationAction.createSimple("Get Node.js",
                    () -> BrowserUtil.browse("https://nodejs.org/en/download")));
            notification.addAction(again(project, replaceModel));
            notification.notify(project);
            return;
        }
        IdeaPluginDescriptor plugin = PluginManagerCore.getPlugin(PluginId.getId(SuraesBundleProvider.PLUGIN_ID));
        if (plugin == null || !running.compareAndSet(false, true)) {
            return;
        }
        List<String> command = new ArrayList<>(List.of(node,
                plugin.getPluginPath().resolve("hermes").resolve("hermes-setup.cjs").toString(),
                "--json", "--editor", "jetbrains"));
        if (replaceModel) {
            command.add("--yes");
        }
        Path log = PathManager.getLogDir().resolve("suraes-hermes.log");
        ProgressManager.getInstance().run(new Task.Backgroundable(project, "Setting up Hermes", true) {
            private Outcome outcome = new Outcome();
            private String failure;

            @Override
            public void run(@NotNull ProgressIndicator progress) {
                try {
                    outcome = execute(new GeneralCommandLine(command), log, progress);
                } catch (IOException | ExecutionException error) {
                    failure = error.getMessage();
                }
            }

            @Override
            public void onSuccess() {
                if (outcome.done != null) {
                    ready(project, outcome.done);
                } else {
                    String message = failure != null ? failure : text(outcome.error, "message");
                    failed(project, message != null ? message : "The set-up stopped.",
                            text(outcome.error, "command"), log, replaceModel);
                }
            }

            @Override
            public void onFinished() {
                running.set(false);
            }
        });
    }

    /** Runs the set-up: its steps to {@code progress}, its output to {@code log}. */
    static @NotNull Outcome execute(@NotNull GeneralCommandLine line, @NotNull Path log,
                                    @NotNull ProgressIndicator progress) throws IOException, ExecutionException {
        Outcome outcome = new Outcome();
        StringBuilder output = new StringBuilder();
        Consumer<String> each = text -> {
            JsonObject said;
            try {
                said = JsonParser.parseString(text).getAsJsonObject();
            } catch (JsonParseException | IllegalStateException error) {
                output.append(text).append('\n');
                return;
            }
            if (text(said, "step") != null) {
                progress.setText2(text(said, "step"));
                output.append("— ").append(text(said, "step")).append('\n');
            } else if (text(said, "log") != null) {
                output.append(text(said, "log"));
            } else if (said.has("done")) {
                outcome.done = said.getAsJsonObject("done");
            } else if (said.has("error")) {
                outcome.error = said.getAsJsonObject("error");
            }
        };
        OSProcessHandler process = new OSProcessHandler(line.withCharset(StandardCharsets.UTF_8));
        StringBuilder rest = new StringBuilder();
        process.addProcessListener(new ProcessListener() {
            @Override
            public void onTextAvailable(@NotNull ProcessEvent event, @NotNull Key type) {
                if (type == ProcessOutputTypes.STDERR) {
                    output.append(event.getText());
                } else if (type == ProcessOutputTypes.STDOUT) {
                    rest.append(event.getText());
                    int end;
                    while ((end = rest.indexOf("\n")) >= 0) {
                        each.accept(rest.substring(0, end));
                        rest.delete(0, end + 1);
                    }
                }
            }
        });
        process.startNotify();
        while (!process.waitFor(200)) {
            if (progress.isCanceled()) {
                process.destroyProcess();
                process.waitFor(5000);
                progress.checkCanceled();
            }
        }
        Files.createDirectories(log.getParent());
        Files.writeString(log, output);
        return outcome;
    }

    private static void ready(Project project, JsonObject done) {
        // the IDE sees the new entry without a restart
        LocalFileSystem.getInstance().refreshAndFindFileByNioFile(
                Path.of(System.getProperty("user.home"), ".jetbrains", "acp.json"));
        boolean assistant = PluginManagerCore.getPlugin(PluginId.getId(AI_ASSISTANT)) != null;
        String kept = text(done, "kept");
        JsonElement answered = done.get("routerOk");
        String message = assistant
                ? "Choose <b>Hermes (suraes)</b> in the agent list of AI Chat."
                : "It works in AI Chat: install the plugin <b>JetBrains AI Assistant</b> (no subscription is "
                        + "needed for Hermes), then choose <b>Hermes (suraes)</b> there.";
        if (kept != null) {
            message += " " + StringUtil.escapeXmlEntities(kept);
        } else if (answered != null && !answered.getAsBoolean()) {
            message += " The free models did not answer now: try again later.";
        }
        Notification notification = notification("Hermes is ready", message, NotificationType.INFORMATION);
        if (!assistant) {
            notification.addAction(NotificationAction.createSimple("Open Plugins",
                    () -> ShowSettingsUtil.getInstance().showSettingsDialog(project, "Plugins")));
        }
        if (kept != null) {
            notification.addAction(NotificationAction.createSimpleExpiring("Use the free models",
                    () -> setUp(project, true)));
        }
        notification.notify(project);
    }

    private static void failed(Project project, String message, @Nullable String command, Path log,
                               boolean replaceModel) {
        Notification notification = notification("Hermes was not set up",
                StringUtil.escapeXmlEntities(message)
                        + (command != null ? " Run the command in a terminal, then try again." : ""),
                NotificationType.ERROR);
        if (command != null) {
            copyAction(notification, command);
        }
        notification.addAction(again(project, replaceModel));
        notification.addAction(NotificationAction.createSimple("Show the output", () -> {
            VirtualFile file = LocalFileSystem.getInstance().refreshAndFindFileByNioFile(log);
            if (file != null) {
                FileEditorManager.getInstance(project).openFile(file, true);
            }
        }));
        notification.notify(project);
    }

    private static NotificationAction again(Project project, boolean replaceModel) {
        return NotificationAction.createSimpleExpiring("Try again", () -> setUp(project, replaceModel));
    }

    private static void copyAction(Notification notification, String command) {
        notification.addAction(NotificationAction.createSimple("Copy the command",
                () -> CopyPasteManager.getInstance().setContents(new StringSelection(command))));
    }

    private static Notification notification(String title, String message, NotificationType type) {
        return NotificationGroupManager.getInstance().getNotificationGroup("suraes")
                .createNotification(title, message, type);
    }

    private static @Nullable String text(@Nullable JsonObject object, String name) {
        JsonElement value = object == null ? null : object.get(name);
        return value == null || !value.isJsonPrimitive() ? null : value.getAsString();
    }

    /** The {@code node} of this machine: on the PATH, else where installers put it; null when there is none. */
    static @Nullable String findNode(@Nullable String pathVariable, @NotNull String home) {
        List<Path> folders = new ArrayList<>();
        for (String dir : StringUtil.split(StringUtil.notNullize(pathVariable), File.pathSeparator)) {
            folders.add(Path.of(dir));
        }
        if (SystemInfo.isWindows) {
            for (String dir : new String[]{EnvironmentUtil.getValue("ProgramFiles"), EnvironmentUtil.getValue("LOCALAPPDATA")}) {
                if (dir != null) {
                    folders.add(Path.of(dir, "nodejs"));
                    folders.add(Path.of(dir, "Programs", "nodejs"));
                }
            }
        } else {
            folders.add(Path.of("/opt/homebrew/bin"));
            folders.add(Path.of("/usr/local/bin"));
            folders.add(Path.of(home, ".volta", "bin"));
            try (Stream<Path> versions = Files.list(Path.of(home, ".nvm", "versions", "node"))) {
                versions.forEach(version -> folders.add(version.resolve("bin")));
            } catch (IOException error) {
                // (no nvm)
            }
        }
        for (Path folder : folders) {
            Path file = folder.resolve(SystemInfo.isWindows ? "node.exe" : "node");
            if (Files.isRegularFile(file) && Files.isExecutable(file)) {
                return file.toString();
            }
        }
        return null;
    }
}
