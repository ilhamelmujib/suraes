// The suraes plugin for JetBrains IDEs (IntelliJ IDEA, Android Studio, and the others).
// Highlighting comes from the TextMate grammar of the VS Code extension (../vscode), the
// rest from `suraes lsp` through LSP4IJ.

import org.jetbrains.intellij.platform.gradle.TestFrameworkType
import org.jetbrains.intellij.platform.gradle.tasks.PrepareSandboxTask

plugins {
    id("java")
    id("org.jetbrains.intellij.platform") version "2.20.1"
}

group = "io.github.ilhamelmujib"
version = providers.gradleProperty("pluginVersion").get()

repositories {
    mavenCentral()
    intellijPlatform {
        defaultRepositories()
    }
}

val localIde = providers.gradleProperty("localIde").orNull

dependencies {
    intellijPlatform {
        if (localIde != null) {
            local(localIde)
        } else {
            intellijIdea(providers.gradleProperty("platformVersion"))
        }
        bundledPlugin("org.jetbrains.plugins.textmate")
        plugin("com.redhat.devtools.lsp4ij", providers.gradleProperty("lsp4ijVersion").get())
        testFramework(TestFrameworkType.Platform)
    }
    testImplementation("junit:junit:4.13.2")
}

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
    }
}

intellijPlatform {
    // no settings pages to index
    buildSearchableOptions = false
    pluginConfiguration {
        ideaVersion {
            sinceBuild = providers.gradleProperty("sinceBuild")
            untilBuild = provider { null }
        }
    }
    publishing {
        // a token of plugins.jetbrains.com (README.md, "Publishing")
        token = providers.environmentVariable("JETBRAINS_MARKETPLACE_TOKEN")
    }
    pluginVerification {
        ides {
            // the IDE it is built against: the marketplace checks the others itself
            if (localIde != null) {
                local(localIde)
            } else {
                create("IU", providers.gradleProperty("platformVersion").get())
            }
        }
    }
}

// The grammar is the VS Code extension's: one source for every editor. It is a folder
// next to the plugin's jar, since the TextMate plugin reads bundles from disk.
val grammar = copySpec {
    from("textmate")
    from("../vscode") {
        include("language-configuration.json", "syntaxes/suraes.tmLanguage.json")
    }
}

// The set-up of Hermes, one file built from the VS Code extension's sources. Needs Node.js.
val vscode = layout.projectDirectory.dir("../vscode")
val npm = if (System.getProperty("os.name").startsWith("Windows")) listOf("cmd", "/c", "npm") else listOf("npm")
val vscodePackages by tasks.registering(Exec::class) {
    workingDir = vscode.asFile
    commandLine(npm + "ci")
    val esbuild = vscode.dir("node_modules/esbuild").asFile
    onlyIf("they are not there yet") { !esbuild.exists() }
}
val hermesSetup by tasks.registering(Exec::class) {
    dependsOn(vscodePackages)
    workingDir = vscode.asFile
    commandLine("node", "build-hermes-setup.mjs")
    inputs.files(vscode.dir("src"), vscode.dir("hermes"), vscode.file("build-hermes-setup.mjs"))
    outputs.file(vscode.file("dist/hermes-setup.cjs"))
}

tasks {
    buildPlugin {
        // next to the compiler's archives in a release: suraes-jetbrains-<version>.zip
        archiveBaseName = "suraes-jetbrains"
    }
    // the sandbox of the IDE and the one of the tests
    withType<PrepareSandboxTask> {
        into("${rootProject.name}/textmate") {
            with(grammar)
        }
        into("${rootProject.name}/hermes") {
            from(hermesSetup)
        }
    }
}
