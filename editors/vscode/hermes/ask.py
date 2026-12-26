# suraes-sandbox 2 (written by the suraes extension; a newer one replaces it)
"""Asks before what Hermes does on Windows, where it has no sandbox (a pre_tool_call hook
of the Hermes profile "suraes", which only the suraes chat uses).

Every tool asks, except those named here: they only read, and reading a file outside the
open folder asks too. Edits of files ask by themselves (Hermes's edit approval policy) and
stay in the open folder (HERMES_WRITE_SAFE_ROOT, whose first folder is the open one).
When anything goes wrong the tool is blocked (exit code 2).
"""
import hashlib
import json
import os
import sys

FREE = {"clarify", "todo", "todo_list", "skills_list", "skill_view", "session_search", "web_search", "write_file", "patch"}
READS = {"read_file", "search_files"}


def inside(path, root):
    path, root = (os.path.normcase(os.path.realpath(p)) for p in (path, root))
    return path == root or path.startswith(root.rstrip(os.sep) + os.sep)


def asks(tool, args, root):
    if tool in FREE:
        return False
    if tool not in READS:
        return True
    if not root:
        return True
    given = [args[k] for k in ("path", "file_path", "paths", "directory") if args.get(k)]
    paths = [p for g in given for p in (g if isinstance(g, list) else [g])]
    return not all(isinstance(p, str) and inside(os.path.join(root, os.path.expanduser(p)), root) for p in paths)


def main():
    call = json.load(sys.stdin)
    tool, args = call.get("tool_name") or "", call.get("tool_input") or {}
    root = os.environ.get("HERMES_WRITE_SAFE_ROOT", "").split(os.pathsep)[0]
    if not asks(tool, args, root):
        return {}
    text = json.dumps(args, sort_keys=True, ensure_ascii=False)
    what = args.get("command") or args.get("code") or args.get("path") or text
    # "always" is about this one call, not about the whole tool
    key = "suraes:" + hashlib.sha256((tool + text).encode()).hexdigest()[:16]
    return {"action": "approve", "message": f"{tool}: {str(what)[:2000]}", "rule_key": key}


if __name__ == "__main__":
    try:
        print(json.dumps(main()))
    except Exception as error:
        print(f"suraes could not check this: {error}", file=sys.stderr)
        sys.exit(2)
