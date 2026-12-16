#!/usr/bin/env python3
"""Sanity check for the hand-written Xcode project (Linux has no Xcode).

Parses the old-style ASCII plist and verifies that every 24-char object ID
referenced anywhere is defined in `objects`. Exit code 1 on problems.
"""
import re
import sys
from pathlib import Path

PATH = Path(__file__).resolve().parent.parent / "App/DummyNews.xcodeproj/project.pbxproj"


class Parser:
    TOKEN = re.compile(r'\s*(?:/\*.*?\*/\s*)*(?:("(?:[^"\\]|\\.)*")|([{}();=,])|([^\s{}();=,"]+))', re.S)

    def __init__(self, text):
        self.text = re.sub(r"^// !\$\*UTF8\*\$!", "", text)
        self.pos = 0

    def next(self):
        m = self.TOKEN.match(self.text, self.pos)
        if not m or m.end() == self.pos:
            raise SyntaxError(f"unexpected input at {self.pos}: {self.text[self.pos:self.pos+40]!r}")
        self.pos = m.end()
        return m.group(1) or m.group(2) or m.group(3)

    def value(self, tok=None):
        tok = tok or self.next()
        if tok == "{":
            d = {}
            while (k := self.next()) != "}":
                if self.next() != "=":
                    raise SyntaxError(f"expected = after {k}")
                d[k.strip('"')] = self.value()
                if self.next() != ";":
                    raise SyntaxError(f"expected ; after {k}")
            return d
        if tok == "(":
            arr = []
            while (t := self.next()) != ")":
                arr.append(self.value(t))
                sep = self.next()
                if sep == ")":
                    break
                if sep != ",":
                    raise SyntaxError("expected , in array")
            return arr
        return tok.strip('"')


def main():
    root = Parser(PATH.read_text()).value()
    objects = root["objects"]
    refs = set(re.findall(r"\b[0-9A-F]{24}\b", PATH.read_text()))
    missing = sorted(r for r in refs if r not in objects)
    if root["rootObject"] not in objects:
        missing.append(root["rootObject"])
    if missing:
        print("undefined object IDs:", missing)
        return 1
    print(f"ok: {len(objects)} objects, all references resolve")
    return 0


if __name__ == "__main__":
    sys.exit(main())
