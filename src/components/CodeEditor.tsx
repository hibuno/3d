import { useEffect, useRef } from "react";
import { EditorView, lineNumbers, keymap } from "@codemirror/view";
import { EditorState } from "@codemirror/state";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import {
  StreamLanguage,
  syntaxHighlighting,
  HighlightStyle,
  bracketMatching,
} from "@codemirror/language";
import { tags } from "@lezer/highlight";

const language = StreamLanguage.define({
  token(stream) {
    if (stream.eatSpace()) return null;
    if (stream.match(/#.*/)) return "comment";
    if (stream.match(/"[^"]*"?/)) return "string";
    if (stream.match(/\d+(\.\d+)?/)) return "number";
    if (stream.match(/\w+(?=\()/)) return "typeName";
    if (stream.match(/(for|in|def|true|false|pi)\b/)) return "keyword";
    if (stream.match(/\w+/)) return "variableName";
    if (stream.match(/[|=+*/-]/)) return "operator";
    stream.next();
    return null;
  },
});
const syntax = HighlightStyle.define([
  { tag: tags.comment, color: "var(--comment)", fontStyle: "italic" },
  { tag: tags.typeName, color: "var(--blue)" },
  { tag: tags.string, color: "var(--green)" },
  { tag: tags.number, color: "var(--num)" },
  { tag: [tags.keyword, tags.operator], color: "var(--purple)" },
]);
export default function CodeEditor({
  value,
  onChange,
  onRun,
  editor: editorRef,
}: {
  value: string;
  onChange: (s: string) => void;
  onRun: () => void;
  editor: React.RefObject<EditorView | null>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const run = useRef(onRun);
  useEffect(() => {
    run.current = onRun;
  }, [onRun]);
  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      extensions: [
        lineNumbers(),
        history(),
        bracketMatching(),
        language,
        syntaxHighlighting(syntax),
        EditorState.tabSize.of(2),
        EditorView.contentAttributes.of({ "aria-label": "Sculta-Pipe script" }),
        keymap.of([
          {
            key: "Mod-Enter",
            run: () => {
              run.current();
              return true;
            },
          },
          indentWithTab,
          ...defaultKeymap,
          ...historyKeymap,
        ]),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) onChange(u.state.doc.toString());
        }),
      ],
    });
    editorRef.current = v;
    return () => v.destroy();
  }, [editorRef, onChange]);
  useEffect(() => {
    const v = editorRef.current!;
    if (v.state.doc.toString() !== value)
      v.dispatch({
        changes: { from: 0, to: v.state.doc.length, insert: value },
        selection: { anchor: 0 },
        scrollIntoView: true,
      });
  }, [value, editorRef]);
  return <div className="editor" ref={host} />;
}
