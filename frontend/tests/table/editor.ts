import * as monaco from "monaco-editor";
import "../../src/components/ui/MonacoEditor";

const editor = monaco.editor.create(document.getElementById("editor")!, {
  language: "plaintext",
  value: "",
  automaticLayout: true,
});
Object.assign(window, { monaco, editor });
