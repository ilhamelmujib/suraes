package io.github.ilhamelmujib.suraes;

import com.intellij.ide.BrowserUtil;
import com.intellij.notification.Notification;
import com.intellij.notification.NotificationAction;
import com.intellij.notification.NotificationGroupManager;
import com.intellij.notification.NotificationType;
import com.intellij.openapi.options.ShowSettingsUtil;
import com.intellij.openapi.progress.ProgressIndicator;
import com.intellij.openapi.progress.ProgressManager;
import com.intellij.openapi.progress.Task;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.project.ProjectManager;
import com.intellij.ui.EditorNotifications;
import com.redhat.devtools.lsp4ij.LanguageServerManager;
import org.jetbrains.annotations.NotNull;

import java.io.IOException;
import java.nio.file.Path;
import java.util.concurrent.atomic.AtomicBoolean;

/** What the user can do when there is no {@code suraes} command, and what follows it. */
final class SuraesSetup {
    static final String GUIDE = "https://ilhamelmujib.github.io/suraes/install.html";
    private static final AtomicBoolean installing = new AtomicBoolean();

    private SuraesSetup() {
    }

    static void openGuide() {
        BrowserUtil.browse(GUIDE);
    }

    static void openSettings(@NotNull Project project) {
        ShowSettingsUtil.getInstance().showSettingsDialog(project, SuraesConfigurable.class);
    }

    /** Downloads suraes in the background, then starts the language server. */
    static void install(@NotNull Project project) {
        String target = SuraesInstaller.target();
        if (target == null) {
            openGuide();
            return;
        }
        if (!installing.compareAndSet(false, true)) {
            return;
        }
        ProgressManager.getInstance().run(new Task.Backgroundable(project, "Installing suraes", true) {
            private Path installed;
            private IOException failure;

            @Override
            public void run(@NotNull ProgressIndicator progress) {
                try {
                    installed = SuraesInstaller.install(SuraesInstaller.REPOSITORY,
                            Path.of(System.getProperty("user.home")), target, progress);
                } catch (IOException error) {
                    failure = error;
                }
            }

            @Override
            public void onSuccess() {
                if (failure != null) {
                    failed(project, failure.getMessage());
                } else if (installed != null) {
                    commandChanged();
                }
            }

            @Override
            public void onFinished() {
                installing.set(false);
            }
        });
    }

    /** The command is another one now: every open project starts its server again. */
    static void commandChanged() {
        boolean found = SuraesBinary.isFound();
        for (Project project : ProjectManager.getInstance().getOpenProjects()) {
            LanguageServerManager manager = LanguageServerManager.getInstance(project);
            manager.stop(SuraesServerFactory.SERVER_ID);
            if (found) {
                manager.start(SuraesServerFactory.SERVER_ID);
            }
            EditorNotifications.getInstance(project).updateAllNotifications();
        }
    }

    private static void failed(Project project, String message) {
        Notification notification = NotificationGroupManager.getInstance().getNotificationGroup("suraes")
                .createNotification("suraes was not installed", message, NotificationType.ERROR);
        notification.addAction(NotificationAction.createSimpleExpiring("Try again", () -> install(project)));
        notification.addAction(NotificationAction.createSimple("Installation guide", SuraesSetup::openGuide));
        notification.notify(project);
    }
}
