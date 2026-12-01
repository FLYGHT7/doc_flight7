import { type FormEvent, type PropsWithChildren, useEffect, useRef, useState } from "react";
import {
  BlockTypeSelect, BoldItalicUnderlineToggles, CodeToggle, CreateLink, InsertCodeBlock,
  InsertImage, InsertTable, ListsToggle, MDXEditor, StrikeThroughSupSubToggles, UndoRedo,
  closeImageDialog$, codeBlockPlugin, codeMirrorPlugin, directivesPlugin, headingsPlugin,
  imageDialogState$, imagePlugin, imageUploadState$, insertDirective$, linkDialogPlugin, linkPlugin,
  listsPlugin, markdownShortcutPlugin, quotePlugin, saveImage$, tablePlugin, thematicBreakPlugin,
  toolbarPlugin, useCellValue, useMdastNodeUpdater, usePublisher, type DirectiveDescriptor,
} from "@mdxeditor/editor";
import { parseVideoUrl, validateVideo, watchVideoUrl } from "@flight7/content/video";
import "@mdxeditor/editor/style.css";
import { errorMessage } from "../../lib/api-client";
import { editorial } from "./api";
import { editorTranslation } from "./translations";

type Video = { provider: "youtube" | "vimeo"; id: string; title: string };

function MediaDialog({ children, label, close }: PropsWithChildren<{ label: string; close: () => void }>) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog
      className="media-dialog"
      ref={dialog}
      aria-label={label}
      onCancel={(event) => { event.preventDefault(); close(); }}
    >
      {children}
    </dialog>
  );
}

function ImageDialog() {
  const state = useCellValue(imageDialogState$);
  const upload = useCellValue(imageUploadState$);
  const save = usePublisher(saveImage$);
  const close = usePublisher(closeImageDialog$);
  const [formError, setFormError] = useState("");
  if (state.type === "inactive") return null;
  const values = state.type === "editing" ? state.initialValues : undefined;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const altText = String(new FormData(form).get("alt") ?? "").trim();
    const file = form.elements.namedItem("image");
    const files = file instanceof HTMLInputElement ? file.files : null;

    if (!altText || (!files?.length && !values?.src)) {
      setFormError("Elige una imagen y escribe su texto alternativo.");
      return;
    }

    setFormError("");
    save({
      altText,
      src: values?.src,
      title: values?.title,
      file: files?.length ? files : undefined,
    });
  }

  return (
    <MediaDialog label={values ? "Editar imagen" : "Insertar imagen"} close={close}>
      <form onSubmit={submit}>
        <h2>{values ? "Editar imagen" : "Insertar imagen"}</h2>
        <label className="field">
          {values ? "Reemplazar archivo" : "Archivo de imagen"}
          <input name="image" type="file" required={!values} accept="image/jpeg,image/png,image/webp" disabled={upload === "uploading"} />
        </label>
        <label className="field">
          Texto alternativo
          <input name="alt" required maxLength={240} defaultValue={values?.altText} disabled={upload === "uploading"} />
        </label>
        <p className="field-note">Describe lo que se necesita reconocer en la captura.</p>
        {formError && <p className="form-error" role="alert">{formError}</p>}
        {upload === "error" && <p className="form-error" role="alert">La carga falló. Revisa el formato de la imagen y vuelve a intentarlo.</p>}
        <div className="button-row">
          <button className="button button-primary" type="submit" disabled={upload === "uploading"}>
            {upload === "uploading" ? "Subiendo…" : "Guardar imagen"}
          </button>
          <button className="button" type="button" onClick={() => close()}>Cancelar</button>
        </div>
      </form>
    </MediaDialog>
  );
}

function VideoDialog({ initial, save, close }: { initial?: Video; save: (video: Video) => void; close: () => void }) {
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const parsed = parseVideoUrl(String(form.get("url") ?? ""));
      const title = String(form.get("title") ?? "").trim();
      save(validateVideo({ ...parsed, title }));
      close();
    } catch {
      setError("Ingresa un enlace válido de YouTube o Vimeo y un título para el video.");
    }
  }

  return (
    <MediaDialog label={initial ? "Editar video" : "Insertar video"} close={close}>
      <form onSubmit={submit}>
        <h2>{initial ? "Editar video" : "Insertar video"}</h2>
        <label className="field">Enlace del video<input name="url" type="url" required defaultValue={initial && watchVideoUrl(initial)} /></label>
        <label className="field">Título<input name="title" required maxLength={150} defaultValue={initial?.title} /></label>
        <p className="field-note">El video debe estar disponible para quienes lean la guía.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="button-row">
          <button className="button button-primary" type="submit">Guardar video</button>
          <button className="button" type="button" onClick={close}>Cancelar</button>
        </div>
      </form>
    </MediaDialog>
  );
}

function InsertVideo() {
  const insert = usePublisher(insertDirective$);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="editor-video-button" type="button" onClick={() => setOpen(true)}>Video</button>
      {open && (
        <VideoDialog
          save={(video) => insert({ name: "video", type: "leafDirective", attributes: video })}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

const VideoBlock: DirectiveDescriptor["Editor"] = ({ mdastNode }) => {
  const update = useMdastNodeUpdater<typeof mdastNode>();
  const [open, setOpen] = useState(false);
  let video: Video | undefined;
  try {
    video = validateVideo(mdastNode.attributes ?? {});
  } catch {
    // A malformed imported directive can be replaced without executing its contents.
  }

  return (
    <div className="editor-video" contentEditable={false}>
      <span><strong>{video?.title ?? "Video por corregir"}</strong>{video && ` · ${video.provider === "youtube" ? "YouTube" : "Vimeo"}`}</span>
      <button className="button" type="button" onClick={() => setOpen(true)}>Editar video</button>
      {open && <VideoDialog initial={video} save={(attributes) => update({ attributes })} close={() => setOpen(false)} />}
    </div>
  );
};

const videoDescriptor: DirectiveDescriptor = {
  name: "video",
  type: "leafDirective",
  testNode: (node) => node.type === "leafDirective" && node.name === "video",
  attributes: ["provider", "id", "title"],
  hasChildren: false,
  Editor: VideoBlock,
};

function isEditableLink(url: string) {
  if (!url || /^[\s\u0000-\u001f]|[\\\u0000-\u001f\u007f]/.test(url) || url.startsWith("//")) return false;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) return true;
  try {
    const parsed = new URL(url);
    return ["https:", "http:", "mailto:"].includes(parsed.protocol) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

function imagePreviewUrl(source: string, documentId: string) {
  if (/^\/api\/media\/[a-f0-9-]{36}$/i.test(source)) return source;
  const path = source.replace(/^\.\//, "");
  if (!/^[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)*\.(?:png|jpe?g|webp|gif|avif)$/i.test(path)
    || path.split("/").some((segment) => segment === "." || segment === "..")) return "about:blank";
  return `/api/documents/${encodeURIComponent(documentId)}/assets/${path}`;
}

export function MarkdownEditor({
  documentId,
  markdown,
  onChange,
  onParseError,
}: {
  documentId: string;
  markdown: string;
  onChange: (markdown: string) => void;
  onParseError: (error: string) => void;
}) {
  const [uploadError, setUploadError] = useState("");

  async function upload(file: File) {
    setUploadError("");
    try {
      const { url } = await editorial.upload(file);
      return url;
    } catch (error) {
      setUploadError(errorMessage(error));
      throw error;
    }
  }

  return (
    <>
      <MDXEditor
        className="visual-editor"
        contentEditableClassName="visual-editor-content"
        markdown={markdown}
        translation={editorTranslation}
        suppressHtmlProcessing
        placeholder="Escribe los pasos de la guía…"
        onChange={(value, initializing) => {
          if (initializing) return;
          onParseError("");
          onChange(value);
        }}
        onError={() => onParseError("El contenido incluye un formato que el editor visual no puede recuperar. El Markdown guardado sigue disponible.")}
        plugins={[
          headingsPlugin(), quotePlugin(), listsPlugin(), linkPlugin({ validateUrl: isEditableLink }), linkDialogPlugin(),
          tablePlugin(), thematicBreakPlugin(), markdownShortcutPlugin(),
          codeBlockPlugin({ defaultCodeBlockLanguage: "" }),
          codeMirrorPlugin({ codeBlockLanguages: { "": "Texto", bash: "Bash", javascript: "JavaScript", json: "JSON", python: "Python", sql: "SQL", xml: "XML" } }),
          imagePlugin({
            imageUploadHandler: upload,
            imagePreviewHandler: async (source) => imagePreviewUrl(source, documentId),
            ImageDialog,
            disableImageResize: true,
            allowSetImageDimensions: false,
          }),
          directivesPlugin({ directiveDescriptors: [videoDescriptor] }),
          toolbarPlugin({
            toolbarContents: () => (
              <>
                <UndoRedo />
                <BlockTypeSelect />
                <BoldItalicUnderlineToggles options={["Bold", "Italic"]} />
                <StrikeThroughSupSubToggles options={["Strikethrough"]} />
                <CodeToggle />
                <ListsToggle options={["bullet", "number", "check"]} />
                <CreateLink />
                <InsertTable />
                <InsertImage />
                <InsertVideo />
                <InsertCodeBlock />
              </>
            ),
          }),
        ]}
      />
      <p className="field-note">Puedes pegar o arrastrar capturas. Selecciona cada imagen para agregar su texto alternativo.</p>
      {uploadError && <p className="form-error" role="alert">{uploadError}</p>}
    </>
  );
}
