package io.github.ilhamelmujib.suraes;

import com.intellij.openapi.editor.highlighter.HighlighterIterator;
import com.intellij.psi.PsiFile;
import com.intellij.testFramework.fixtures.BasePlatformTestCase;
import org.jetbrains.plugins.textmate.TextMateService;

import java.util.LinkedHashMap;
import java.util.Map;

/** The grammar of the VS Code extension reaches the IDE: {@code .sur} files are highlighted with it. */
public class SuraesGrammarTest extends BasePlatformTestCase {
    public void testTheBundleIsFound() {
        assertEquals(1, new SuraesBundleProvider().getBundles().size());
        assertNotNull(TextMateService.getInstance().getLanguageDescriptorByExtension("sur"));
    }

    public void testSurFilesAreHighlighted() {
        String source = "// adds\nfun add(a: Int, b: Int): Int {\n    return a + b\n}\n\nlet name = \"sur\"\n";
        PsiFile file = myFixture.configureByText("main.sur", source);
        assertEquals("textmate", file.getFileType().getName());

        Map<String, String> scopes = new LinkedHashMap<>();
        HighlighterIterator tokens = myFixture.getEditor().getHighlighter().createIterator(0);
        while (!tokens.atEnd()) {
            String text = source.substring(tokens.getStart(), tokens.getEnd());
            scopes.putIfAbsent(text, String.valueOf(tokens.getTokenType()));
            tokens.advance();
        }
        assertTrue(scopes.toString(), scopes.get("fun").contains("storage.type.function"));
        assertTrue(scopes.toString(), scopes.get("return").contains("keyword"));
        assertTrue(scopes.toString(), scopes.get(" adds").contains("comment.line"));
        assertTrue(scopes.toString(), scopes.get("sur").contains("string.quoted"));
        assertTrue(scopes.toString(), scopes.get("Int").contains("support.type"));
    }

    public void testTheFileIcon() {
        PsiFile file = myFixture.configureByText("main.sur", "fun main() {}\n");
        assertSame(SuraesIconProvider.FILE,
                new SuraesIconProvider().getIcon(file.getVirtualFile(), 0, getProject()));
        PsiFile other = myFixture.configureByText("notes.txt", "sur\n");
        assertNull(new SuraesIconProvider().getIcon(other.getVirtualFile(), 0, getProject()));
    }
}
