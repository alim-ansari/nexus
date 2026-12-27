import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TaskList } from "@tiptap/extension-task-list";
import { TaskItem } from "@tiptap/extension-task-item";
import { TableKit } from "@tiptap/extension-table";
import { Markdown } from "@tiptap/markdown";
import {
  Bold,
  Italic,
  Heading2,
  List,
  ListOrdered,
  ListChecks,
  Quote,
  Code2,
  Table,
  MessageSquareText,
  Undo2,
  Redo2,
} from "lucide-react";
export default function Rich({
  body,
  update,
}: {
  body: string;
  update: (s: string) => void;
}) {
  const editor = useEditor({
    injectCSS: false,
    extensions: [
      StarterKit.configure({ link: false, underline: false }),
      TaskList,
      TaskItem.configure({ nested: true }),
      TableKit,
      Markdown,
    ],
    // Imported Markdown has no authority to insert HTML or load remote resources.
    content: body.replaceAll("<", "&lt;"),
    contentType: "markdown",
    editorProps: {
      attributes: {
        "aria-label": "Rich text",
        role: "textbox",
        "aria-multiline": "true",
      },
      handleDOMEvents: {
        paste(view, event) {
          event.preventDefault();
          const text = event.clipboardData?.getData("text/plain");
          if (text) view.dispatch(view.state.tr.insertText(text));
          return true;
        },
        drop(_, event) {
          event.preventDefault();
          return true;
        },
      },
    },
    onUpdate: ({ editor: e }) => update(e.getMarkdown()),
  });
  if (!editor) return <p>Opening editor…</p>;
  const tools = [
    ["Bold", Bold, () => editor.chain().focus().toggleBold().run()],
    ["Italic", Italic, () => editor.chain().focus().toggleItalic().run()],
    [
      "Heading",
      Heading2,
      () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    ],
    [
      "Bullet list",
      List,
      () => editor.chain().focus().toggleBulletList().run(),
    ],
    [
      "Ordered list",
      ListOrdered,
      () => editor.chain().focus().toggleOrderedList().run(),
    ],
    [
      "Checklist",
      ListChecks,
      () => editor.chain().focus().toggleTaskList().run(),
    ],
    ["Quote", Quote, () => editor.chain().focus().toggleBlockquote().run()],
    [
      "Callout",
      MessageSquareText,
      () =>
        editor.chain().focus().setBlockquote().insertContent("Note: ").run(),
    ],
    ["Code block", Code2, () => editor.chain().focus().toggleCodeBlock().run()],
    [
      "Insert table",
      Table,
      () =>
        editor
          .chain()
          .focus()
          .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
          .run(),
    ],
    ["Undo formatting", Undo2, () => editor.chain().focus().undo().run()],
    ["Redo formatting", Redo2, () => editor.chain().focus().redo().run()],
  ] as const;
  return (
    <div className="rich">
      <div className="tools">
        {tools.map(([name, Icon, action]) => (
          <button
            key={name}
            type="button"
            onClick={action}
            title={name}
            aria-label={name}
          >
            <Icon size={17} />
          </button>
        ))}
        {editor.isActive("table") && (
          <>
            <button
              type="button"
              onClick={() => editor.chain().focus().addRowAfter().run()}
            >
              + Row
            </button>
            <button
              type="button"
              onClick={() => editor.chain().focus().addColumnAfter().run()}
            >
              + Column
            </button>
            <button
              type="button"
              onClick={() => editor.chain().focus().deleteTable().run()}
            >
              Remove table
            </button>
          </>
        )}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
