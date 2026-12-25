package io.github.ilhamelmujib.suraes;

import com.intellij.openapi.application.ApplicationManager;
import com.intellij.openapi.components.PersistentStateComponent;
import com.intellij.openapi.components.Service;
import com.intellij.openapi.components.State;
import com.intellij.openapi.components.Storage;
import org.jetbrains.annotations.NotNull;

/** The settings of the plugin, kept with the IDE and never with a project. */
@Service(Service.Level.APP)
@State(name = "SuraesSettings", storages = @Storage("suraes.xml"))
public final class SuraesSettings implements PersistentStateComponent<SuraesSettings.State> {
    public static final class State {
        /** The path of the {@code suraes} command; empty to look for it. */
        public String path = "";
    }

    private State state = new State();

    public static SuraesSettings getInstance() {
        return ApplicationManager.getApplication().getService(SuraesSettings.class);
    }

    public @NotNull String getPath() {
        return state.path == null ? "" : state.path;
    }

    public void setPath(@NotNull String path) {
        state.path = path.trim();
    }

    @Override
    public @NotNull State getState() {
        return state;
    }

    @Override
    public void loadState(@NotNull State loaded) {
        state = loaded;
    }
}
