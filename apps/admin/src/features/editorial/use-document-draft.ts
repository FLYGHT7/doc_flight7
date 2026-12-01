import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, errorMessage } from "../../lib/api-client";
import { editorial, type Document, type DraftFields } from "./api";

type Phase = "saved" | "dirty" | "saving" | "failed" | "conflict";
type DraftState = {
  saved: Document;
  fields: DraftFields;
  phase: Phase;
  message: string;
  editorVersion: number;
};

const fieldsFrom = ({ title, description, sidebarPosition, markdown }: Document): DraftFields => ({
  title, description, sidebarPosition, markdown,
});

function sameFields(first: DraftFields, second: DraftFields) {
  return first.title === second.title && first.description === second.description
    && first.sidebarPosition === second.sidebarPosition && first.markdown === second.markdown;
}

function recover(key: string, document: Document): DraftState {
  const initial: DraftState = { saved: document, fields: fieldsFrom(document), phase: "saved", message: "", editorVersion: 0 };
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return initial;
    const { fields, revision, conflict: wasConflicted } = JSON.parse(raw) as {
      fields?: DraftFields; revision?: number; conflict?: boolean;
    };
    if (typeof fields?.title !== "string" || typeof fields.description !== "string"
      || typeof fields.markdown !== "string" || !Number.isInteger(fields.sidebarPosition)
      || sameFields(fields, initial.fields)) return initial;
    const conflict = wasConflicted || revision !== document.revision;
    return {
      ...initial,
      fields,
      phase: conflict ? "conflict" : "dirty",
      message: conflict ? "El servidor tiene una revisión más reciente. Recuperamos los cambios de esta pestaña." : "",
    };
  } catch {
    return initial;
  }
}

export function useDocumentDraft(document: Document, userId: string) {
  const key = `flight7:draft:${userId}:${document.id}`;
  const [state, setState] = useState(() => recover(key, document));
  const inFlight = useRef(false);

  useEffect(() => {
    try {
      if (state.phase === "saved") {
        sessionStorage.removeItem(key);
      } else {
        sessionStorage.setItem(key, JSON.stringify({
          fields: state.fields, revision: state.saved.revision, conflict: state.phase === "conflict",
        }));
      }
    } catch {
      // Editing remains available when the browser disables session storage.
    }
  }, [key, state]);

  useEffect(() => {
    if (state.phase === "saved") return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state.phase]);

  const save = useCallback(async () => {
    if (inFlight.current || (state.phase !== "dirty" && state.phase !== "failed")) return;
    if (!state.fields.title.trim()) {
      setState((current) => ({ ...current, phase: "failed", message: "Escribe un título para guardar la guía." }));
      return;
    }

    inFlight.current = true;
    const submitted = state.fields;
    setState((current) => ({ ...current, phase: "saving", message: "" }));
    try {
      const { document: saved } = await editorial.save(document.id, state.saved.revision, submitted);
      setState((current) => {
        const caughtUp = sameFields(current.fields, submitted);
        return { ...current, saved, phase: caughtUp ? "saved" : "dirty", message: "" };
      });
    } catch (error) {
      const conflict = error instanceof ApiError && error.status === 409;
      setState((current) => ({
        ...current,
        phase: conflict ? "conflict" : "failed",
        message: conflict ? "Otra pestaña o persona guardó una revisión más reciente." : errorMessage(error),
      }));
    } finally {
      inFlight.current = false;
    }
  }, [document.id, state.fields, state.phase, state.saved.revision]);

  useEffect(() => {
    if (state.phase !== "dirty") return;
    const timeout = window.setTimeout(() => void save(), 800);
    return () => window.clearTimeout(timeout);
  }, [save, state.phase]);

  function update(fields: Partial<DraftFields>) {
    setState((current) => {
      const next = { ...current.fields, ...fields };
      if (sameFields(current.fields, next)) return current;

      const phase = current.phase === "saving" || current.phase === "conflict"
        ? current.phase
        : sameFields(fieldsFrom(current.saved), next) ? "saved" : "dirty";
      return { ...current, fields: next, phase, message: phase === "conflict" ? current.message : "" };
    });
  }

  async function resolveConflict(keepLocal: boolean) {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const { document: fresh } = await editorial.document(document.id);
      setState((current) => {
        const fields = keepLocal ? current.fields : fieldsFrom(fresh);
        return {
          saved: fresh,
          fields,
          phase: sameFields(fields, fieldsFrom(fresh)) ? "saved" : "dirty",
          message: "",
          editorVersion: keepLocal ? current.editorVersion : current.editorVersion + 1,
        };
      });
    } catch (error) {
      setState((current) => ({ ...current, message: errorMessage(error) }));
    } finally {
      inFlight.current = false;
    }
  }

  function replaceSaved(saved: Document) {
    setState((current) => {
      if (current.phase !== "saved") {
        return { ...current, saved, phase: "conflict", message: "La versión recuperada se guardó en el servidor mientras editabas." };
      }
      return { saved, fields: fieldsFrom(saved), phase: "saved", message: "", editorVersion: current.editorVersion + 1 };
    });
  }

  return { ...state, update, save, resolveConflict, replaceSaved };
}
