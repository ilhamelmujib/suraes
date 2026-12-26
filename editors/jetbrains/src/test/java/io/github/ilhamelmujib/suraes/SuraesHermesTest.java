package io.github.ilhamelmujib.suraes;

import com.intellij.execution.configurations.GeneralCommandLine;
import com.intellij.ide.plugins.PluginManagerCore;
import com.intellij.openapi.extensions.PluginId;
import com.intellij.openapi.progress.EmptyProgressIndicator;
import com.intellij.testFramework.fixtures.BasePlatformTestCase;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/** The set-up of Hermes: the file in the plugin runs with Node.js, and what it says is understood. */
public class SuraesHermesTest extends BasePlatformTestCase {
    public void testTheSetUpInThePluginRuns() throws Exception {
        String node = SuraesHermes.findNode(System.getenv("PATH"), System.getProperty("user.home"));
        assertNotNull("this test needs Node.js", node);
        Path script = PluginManagerCore.getPlugin(PluginId.getId(SuraesBundleProvider.PLUGIN_ID))
                .getPluginPath().resolve("hermes").resolve("hermes-setup.cjs");
        assertTrue(Files.isRegularFile(script));
        Path log = Files.createTempDirectory("hermes").resolve("out.log");
        // an option it does not know: it says so, and does nothing
        SuraesHermes.Outcome outcome = SuraesHermes.execute(
                new GeneralCommandLine(node, script.toString(), "--json", "--nothing"), log, new EmptyProgressIndicator());
        assertNull(outcome.done);
        assertTrue(outcome.error.get("message").getAsString().contains("--nothing"));
    }

    public void testStepsAndOutput() throws Exception {
        String node = SuraesHermes.findNode(System.getenv("PATH"), System.getProperty("user.home"));
        Path log = Files.createTempDirectory("hermes").resolve("out.log");
        List<String> steps = new ArrayList<>();
        String script = "for (const m of [{step: 'One'}, {log: 'text é\\n'}, {done: {routerOk: true}}]) console.log(JSON.stringify(m))";
        SuraesHermes.Outcome outcome = SuraesHermes.execute(new GeneralCommandLine(node, "-e", script), log,
                new EmptyProgressIndicator() {
                    @Override
                    public void setText2(String text) {
                        steps.add(text);
                    }
                });
        assertEquals(List.of("One"), steps);
        assertTrue(outcome.done.get("routerOk").getAsBoolean());
        assertEquals("— One\ntext é\n", Files.readString(log));
    }

    public void testNoNode() throws Exception {
        Path empty = Files.createTempDirectory("hermes");
        String found = SuraesHermes.findNode(empty.toString(), empty.toString());
        // nothing there: the one of this machine, or none
        assertTrue(found == null || !found.startsWith(empty.toString()));
    }
}
