package io.github.ilhamelmujib.suraes;

import com.intellij.openapi.progress.EmptyProgressIndicator;
import com.intellij.testFramework.fixtures.BasePlatformTestCase;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Installs from a release served on this machine. */
public class SuraesInstallerTest extends BasePlatformTestCase {
    private static final String TARGET = "aarch64-macos";
    private final Map<String, byte[]> files = new ConcurrentHashMap<>();
    private HttpServer server;
    private Path home;

    @Override
    protected void setUp() throws Exception {
        super.setUp();
        home = Files.createTempDirectory("suraes-home");
        server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            if (path.equals("/releases/latest")) {
                exchange.getResponseHeaders().add("Location", "/releases/tag/v1.2.3");
                exchange.sendResponseHeaders(302, -1);
            } else {
                byte[] body = path.equals("/releases/tag/v1.2.3") ? new byte[]{'x'} : files.get(path);
                exchange.sendResponseHeaders(body == null ? 404 : 200, body == null ? -1 : body.length);
                if (body != null) {
                    exchange.getResponseBody().write(body);
                }
            }
            exchange.close();
        });
        server.start();
    }

    @Override
    protected void tearDown() throws Exception {
        try {
            server.stop(0);
        } finally {
            super.tearDown();
        }
    }

    private void release(String script, boolean damaged) throws Exception {
        String name = "suraes-1.2.3-" + TARGET;
        Path stage = Files.createTempDirectory("suraes-release");
        Path command = stage.resolve(name).resolve("bin/suraes");
        Files.createDirectories(command.getParent());
        Files.writeString(command, script);
        assertTrue(command.toFile().setExecutable(true));
        Path archive = stage.resolve("a.tar.gz");
        assertEquals(0, new ProcessBuilder("tar", "czf", archive.toString(), "-C", stage.toString(), name).start().waitFor());
        byte[] bytes = Files.readAllBytes(archive);
        String sum = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        if (damaged) {
            bytes[bytes.length - 1] ^= 1;
        }
        files.put("/releases/download/v1.2.3/" + name + ".tar.gz", bytes);
        files.put("/releases/download/v1.2.3/SHA256SUMS", (sum + "  " + name + ".tar.gz\n").getBytes());
    }

    private Path install() throws IOException {
        return SuraesInstaller.install("http://127.0.0.1:" + server.getAddress().getPort(), home, TARGET,
                new EmptyProgressIndicator());
    }

    private void assertNothingLeft() throws IOException {
        try (var left = Files.list(home.resolve(".suraes"))) {
            assertEquals(0, left.filter(p -> p.getFileName().toString().startsWith("install-")).count());
        }
    }

    public void testTheReleaseIsInstalledWhereTheCommandIsFound() throws Exception {
        release("#!/bin/sh\necho suraes 1.2.3\n", false);
        Path installed = install();
        assertEquals(home.resolve(".suraes/bin/suraes"), installed);
        assertEquals(installed.toString(), SuraesBinary.find("", "", home.toString()));
        assertNothingLeft();
        // once more, over the old one
        assertEquals(installed, install());
    }

    public void testADamagedDownloadIsRefused() throws Exception {
        release("#!/bin/sh\n", true);
        try {
            install();
            fail("installed");
        } catch (IOException error) {
            assertTrue(error.getMessage(), error.getMessage().contains("checksum"));
        }
        assertFalse(Files.exists(home.resolve(".suraes/bin/suraes")));
        assertNothingLeft();
    }

    public void testACommandThatDoesNotRunIsNotInstalled() throws Exception {
        release("#!/bin/sh\nexit 3\n", false);
        try {
            install();
            fail("installed");
        } catch (IOException error) {
            assertFalse(Files.exists(home.resolve(".suraes/bin/suraes")));
        }
    }

    public void testTheBarIsThereOnlyWithoutTheCommand() {
        var file = myFixture.configureByText("main.sur", "fun main() {}\n").getVirtualFile();
        var other = myFixture.configureByText("notes.txt", "x\n").getVirtualFile();
        SuraesSettings settings = SuraesSettings.getInstance();
        try {
            settings.setPath("/nowhere/suraes");
            assertNotNull(new SuraesMissingBanner().collectNotificationData(getProject(), file));
            assertNull(new SuraesMissingBanner().collectNotificationData(getProject(), other));
            assertFalse(new SuraesServerFactory().createClientFeatures().isEnabled(file));
            settings.setPath("/bin/sh");
            assertNull(new SuraesMissingBanner().collectNotificationData(getProject(), file));
        } finally {
            settings.setPath("");
        }
    }
}
