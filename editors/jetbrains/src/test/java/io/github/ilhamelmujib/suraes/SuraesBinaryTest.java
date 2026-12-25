package io.github.ilhamelmujib.suraes;

import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.Assert.assertEquals;

public class SuraesBinaryTest {
    @Rule
    public TemporaryFolder temp = new TemporaryFolder();

    private Path command(Path folder) throws Exception {
        Files.createDirectories(folder);
        Path file = folder.resolve("suraes");
        Files.writeString(file, "#!/bin/sh\n");
        file.toFile().setExecutable(true);
        return file;
    }

    @Test
    public void theSettingWins() throws Exception {
        Path home = temp.newFolder("home").toPath();
        Path onPath = command(temp.newFolder("bin").toPath());
        assertEquals("/opt/suraes", SuraesBinary.find(" /opt/suraes ", onPath.getParent().toString(), home.toString()));
        assertEquals(home.resolve("x/suraes").toString(), SuraesBinary.find("~/x/suraes", "", home.toString()));
    }

    @Test
    public void thePathComesBeforeTheHomeFolder() throws Exception {
        Path home = temp.newFolder("home").toPath();
        Path installed = command(home.resolve(".suraes/bin"));
        Path empty = temp.newFolder("empty").toPath();
        assertEquals(installed.toString(), SuraesBinary.find("", empty.toString(), home.toString()));
        Path onPath = command(temp.newFolder("bin").toPath());
        assertEquals(onPath.toString(),
                SuraesBinary.find(null, empty + File.pathSeparator + onPath.getParent(), home.toString()));
    }

    @Test
    public void aFolderNamedSuraesIsNotTheCommand() throws Exception {
        Path home = temp.newFolder("home").toPath();
        Files.createDirectories(home.resolve(".suraes/bin/suraes"));
        String found = SuraesBinary.find("", "", home.toString());
        // nothing in the home folder: the command of this machine, or the bare name
        assertEquals(false, found.startsWith(home.toString()));
    }
}
