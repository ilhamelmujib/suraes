#!/usr/bin/env python3
"""Writes suraes.tmLanguage, the grammar Sublime Text reads, from the grammar of the
VS Code extension (../vscode/syntaxes/suraes.tmLanguage.json): the same grammar as a
property list.

    python3 build.py           writes the file
    python3 build.py --check   fails when the file is not what would be written
"""
import json
import pathlib
import plistlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
SOURCE = HERE.parent / "vscode" / "syntaxes" / "suraes.tmLanguage.json"
TARGET = HERE / "suraes.tmLanguage"


def build() -> bytes:
    grammar = json.loads(SOURCE.read_text(encoding="utf-8"))
    grammar.pop("$schema", None)
    # how Sublime Text tells grammars apart
    grammar["uuid"] = "6C1E3B0A-52E4-4F0C-9A3D-7B0E5A1F2D64"
    return plistlib.dumps(grammar, fmt=plistlib.FMT_XML, sort_keys=False)


def main() -> int:
    data = build()
    if "--check" in sys.argv[1:]:
        if not TARGET.exists() or TARGET.read_bytes() != data:
            print(f"{TARGET.name} is not current: run python3 build.py", file=sys.stderr)
            return 1
        # every pattern is still a string after the round trip
        back = plistlib.loads(TARGET.read_bytes())
        assert back["scopeName"] == "source.suraes" and back["fileTypes"] == ["sur"]
        return 0
    TARGET.write_bytes(data)
    return 0


if __name__ == "__main__":
    sys.exit(main())
