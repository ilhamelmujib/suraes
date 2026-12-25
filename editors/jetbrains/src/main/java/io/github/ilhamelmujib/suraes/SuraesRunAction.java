package io.github.ilhamelmujib.suraes;

import com.intellij.execution.ExecutionException;
import com.intellij.execution.RunContentExecutor;
import com.intellij.execution.configurations.GeneralCommandLine;
import com.intellij.execution.process.ColoredProcessHandler;
import com.intellij.execution.process.ProcessTerminatedListener;
import com.intellij.notification.NotificationAction;
import com.intellij.notification.NotificationGroupManager;
import com.intellij.notification.NotificationType;
import com.intellij.openapi.actionSystem.ActionUpdateThread;
import com.intellij.openapi.actionSystem.AnAction;
import com.intellij.openapi.actionSystem.AnActionEvent;
import com.intellij.openapi.actionSystem.CommonDataKeys;
import com.intellij.openapi.fileEditor.FileDocumentManager;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.vfs.VirtualFile;
import org.jetbrains.annotations.NotNull;

import java.nio.charset.StandardCharsets;

/** Saves the files and runs {@code suraes run <file>} or {@code suraes test <file>} in the Run window. */
public abstract class SuraesRunAction extends AnAction {
    private final String command;

    SuraesRunAction(String command) {
        this.command = command;
    }

    /** suraes: Run File. */
    public static final class Run extends SuraesRunAction {
        public Run() {
            super("run");
        }
    }

    /** suraes: Test File. */
    public static final class Test extends SuraesRunAction {
        public Test() {
            super("test");
        }
    }

    private static VirtualFile sourceFile(AnActionEvent event) {
        VirtualFile file = event.getData(CommonDataKeys.VIRTUAL_FILE);
        return file != null && !file.isDirectory() && file.isInLocalFileSystem()
                && "sur".equals(file.getExtension()) ? file : null;
    }

    @Override
    public @NotNull ActionUpdateThread getActionUpdateThread() {
        return ActionUpdateThread.BGT;
    }

    @Override
    public void update(@NotNull AnActionEvent event) {
        event.getPresentation().setEnabledAndVisible(
                event.getProject() != null && sourceFile(event) != null);
    }

    @Override
    public void actionPerformed(@NotNull AnActionEvent event) {
        Project project = event.getProject();
        VirtualFile file = sourceFile(event);
        if (project != null && file != null) {
            run(project, file);
        }
    }

    private void run(@NotNull Project project, @NotNull VirtualFile file) {
        FileDocumentManager.getInstance().saveAllDocuments();
        String suraes = SuraesBinary.find();
        if (!SuraesBinary.isFound()) {
            NotificationGroupManager.getInstance().getNotificationGroup("suraes")
                    .createNotification("suraes is not installed", NotificationType.WARNING)
                    .addAction(NotificationAction.createSimpleExpiring("Install suraes", () -> SuraesSetup.install(project)))
                    .notify(project);
            return;
        }
        GeneralCommandLine line = new GeneralCommandLine(suraes, command, file.getPath())
                .withCharset(StandardCharsets.UTF_8)
                .withWorkDirectory(project.getBasePath() != null ? project.getBasePath() : file.getParent().getPath());
        try {
            ColoredProcessHandler process = new ColoredProcessHandler(line);
            ProcessTerminatedListener.attach(process);
            new RunContentExecutor(project, process)
                    .withTitle("suraes " + command + " " + file.getName())
                    .withRerun(() -> run(project, file))
                    .withStop(process::destroyProcess, () -> !process.isProcessTerminated())
                    .run();
        } catch (ExecutionException error) {
            NotificationGroupManager.getInstance().getNotificationGroup("suraes")
                    .createNotification("Could not run suraes",
                            "`" + suraes + "` did not start: " + error.getMessage()
                                    + ". Install suraes, or set its path in Settings | Tools | suraes.",
                            NotificationType.ERROR)
                    .notify(project);
        }
    }
}
