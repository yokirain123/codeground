"use client";

import { useEffect, useMemo, useState } from "react";

import {
  SandpackCodeEditor,
  SandpackLayout,
  SandpackPreview,
  SandpackProvider,
  useSandpack,
} from "@codesandbox/sandpack-react";
import { autocompletion } from "@codemirror/autocomplete";
import { Group, Panel, Separator } from "react-resizable-panels";

import { codeQuestSandpackTheme } from "@/app/sandpack/sandpackTheme";
import { useI18n } from "@/components/i18n/I18nProvider";

import CompleteExerciseButton from "./CompleteExerciseButton";
import type { ExerciseData } from "./types";
import { useExerciseCompletion } from "./useExerciseCompletion";

interface WebCodeEditorProps {
  exerciseTitle: string;
  exercise: ExerciseData;
  onCompletionChange?: (isCompleted: boolean) => void;
}

interface EditorActionsProps {
  review: ReturnType<typeof useExerciseCompletion>["review"];
  completeExercise: (files: Record<string, string>) => Promise<void>;
  isChecking: boolean;
  isCompleting: boolean;
  isCompleted: boolean;
}

type PanelOrientation = "horizontal" | "vertical";

function normalizeFilename(filename: string) {
  return filename.startsWith("/") ? filename : `/${filename}`;
}

function usePanelOrientation(): PanelOrientation {
  const [orientation, setOrientation] =
    useState<PanelOrientation>("horizontal");

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setOrientation(media.matches ? "vertical" : "horizontal");

    update();
    media.addEventListener("change", update);

    return () => media.removeEventListener("change", update);
  }, []);

  return orientation;
}

function NewFile() {
  const { sandpack } = useSandpack();
  const { locale } = useI18n();
  const uk = locale === "uk";
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");

  useEffect(() => {
    if (pending && sandpack.files[pending]) {
      sandpack.openFile(pending);
      setPending("");
    }
  }, [pending, sandpack]);

  if (name === null) {
    return (
      <div className="flex shrink-0 justify-end border-b border-[#899DFF]/25 bg-[#10152A] px-3">
        <button type="button" className="py-2 font-pixel text-lg text-[#FFD400] hover:underline"
          onClick={() => { setName(""); setError(""); }}>
          + {uk ? "Новий файл" : "New file"}
        </button>
      </div>
    );
  }

  return (
    <form className="shrink-0 bg-[#10152A] p-2 text-sm" onSubmit={(event) => {
      event.preventDefault();
      const filename = name.trim();
      const path = "/" + filename;
      const paths = Object.keys(sandpack.files);
      if (!/^[\p{L}\d_$-][\p{L}\d_$.-]*\.(?:[jt]sx?|css|html|json|mjs)$/iu.test(filename)
          || filename.includes("..") || filename.length > 100
          || /^(package|tsconfig|jsconfig|sandbox\.config)\.json$/i.test(filename)) {
        setError(uk ? "Вкажи назву без папок, наприклад PlayerCard.js" : "Use a root filename like PlayerCard.js");
      } else if (paths.some(p => normalizeFilename(p).toLowerCase() === path.toLowerCase())) {
        setError(uk ? "Такий файл уже існує" : "File already exists");
      } else if (paths.length >= 20) {
        setError(uk ? "Ліміт: 20 файлів" : "Limit: 20 files");
      } else {
        sandpack.addFile(path, "");
        setPending(path);
        setName(null);
      }
    }}>
      <div className="flex flex-wrap items-center gap-2">
        <input autoFocus value={name} placeholder="PlayerCard.js"
          aria-label={uk ? "Назва файлу" : "File name"}
          className="min-w-0 flex-1 basis-32 border border-[#899DFF] bg-[#07080C] px-2 py-2 text-white"
          onChange={e => { setName(e.target.value); setError(""); }}
          onKeyDown={e => { if (e.key === "Escape") setName(null); }} />
        <button type="submit" className="bg-[#FFD400] px-3 py-2 text-black">{uk ? "Створити" : "Create"}</button>
        <button type="button" className="p-2 text-white" onClick={() => setName(null)}>{uk ? "Скасувати" : "Cancel"}</button>
      </div>
      {error && <p role="alert" className="mt-1 text-red-300">{error}</p>}
    </form>
  );
}

function EditorActions({
  review,
  completeExercise,
  isChecking,
  isCompleting,
  isCompleted,
}: EditorActionsProps) {
  const { sandpack } = useSandpack();

  return (
    <footer className="flex shrink-0 justify-end border-t border-[#899DFF]/25 bg-[#10152A] px-4 py-3">
      <CompleteExerciseButton
              review={review}
        isChecking={isChecking}
        isCompleting={isCompleting}
        isCompleted={isCompleted}
        onClick={() => {
          const files = Object.fromEntries(
            Object.entries(sandpack.files).map(([filename, file]) => [
              filename,
              file.code,
            ]),
          );

          void completeExercise(files);
        }}
      />
    </footer>
  );
}

export default function WebCodeEditor({
  exerciseTitle,
  exercise,
  onCompletionChange,
}: WebCodeEditorProps) {
  const { t } = useI18n();
  const panelOrientation = usePanelOrientation();
  const { review, completeExercise, isChecking, isCompleting, isCompleted } =
    useExerciseCompletion(onCompletionChange);

  const files = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(exercise.starterCode).map(([filename, code]) => [
          normalizeFilename(filename),
          code,
        ]),
      ),
    [exercise.starterCode],
  );

  const visibleFiles = useMemo(() => Object.keys(files), [files]);
  const isReactExercise = visibleFiles.some((filename) =>
    /\/(?:App|index)\.(?:jsx?|tsx?)$/i.test(filename),
  );

  const activeFile =
    visibleFiles.find((filename) => /\/App\.(?:jsx?|tsx?)$/i.test(filename)) ??
    visibleFiles.find((filename) => /\/index\.html$/i.test(filename)) ??
    visibleFiles[0];

  return (
    <div
      role="region"
      aria-label={t("{exercise} code playground", {
        exercise: exerciseTitle,
      })}
      className="h-full min-h-0 w-full overflow-hidden bg-[#07080C]"
    >
      <SandpackProvider
  key={exercise.id}
  template={isReactExercise ? "react" : "static"}
  theme={codeQuestSandpackTheme}
  files={files}
  className="h-full min-h-0 w-full overflow-hidden"
  style={{
    width: "100%",
    height: "100%",
    minHeight: 0,
    overflow: "hidden",
  }}
  options={{
    activeFile,
    visibleFiles,
    autorun: true,
    autoReload: true,
    recompileMode: "immediate",
  }}
>
  <SandpackLayout
    className="h-full min-h-0 w-full overflow-hidden"
    style={{
      width: "100%",
      height: "100%",
      minHeight: 0,
      border: 0,
      borderRadius: 0,
      overflow: "hidden",
    }}
  >
    <Group
      key={panelOrientation}
      orientation={panelOrientation}
      className="h-full min-h-0 w-full"
      style={{
        width: "100%",
        height: "100%",
        minHeight: 0,
      }}
    >
            <Panel
  id="web-editor-panel"
  defaultSize="50%"
  minSize="20%"
  maxSize="80%"
  className="h-full min-h-0 min-w-0 overflow-hidden"
>
              <div className="flex h-full min-h-0 flex-col overflow-hidden">
                <NewFile />
                <div className="min-h-0 flex-1 overflow-hidden">
                  <SandpackCodeEditor
                    extensions={[autocompletion({ activateOnTyping: true })]}
                    initMode="immediate"
                    showTabs
                    showLineNumbers
                    showInlineErrors
                    wrapContent={false}
                    style={{ width: "100%", height: "100%", minHeight: 0 }}
                  />
                </div>

                <EditorActions
                  review={review}
                  completeExercise={completeExercise}
                  isChecking={isChecking}
                  isCompleting={isCompleting}
                  isCompleted={isCompleted}
                />
              </div>
            </Panel>

            <Separator
              className={`relative z-20 shrink-0 bg-[#899DFF]/30 transition-colors hover:bg-[#FFD400] focus:bg-[#FFD400] focus:outline-none ${
                panelOrientation === "vertical"
                  ? "h-1 w-full cursor-row-resize"
                  : "h-full w-1 cursor-col-resize"
              }`}
            />

            <Panel
  id="web-preview-panel"
  defaultSize="50%"
  minSize="20%"
  maxSize="80%"
  className="h-full min-h-0 min-w-0 overflow-hidden"
>
              <SandpackPreview
                showNavigator={false}
                showOpenInCodeSandbox={false}
                showRefreshButton={false}
                style={{ width: "100%", height: "100%", minHeight: 0 }}
              />
            </Panel>
          </Group>
        </SandpackLayout>
      </SandpackProvider>
    </div>
  );
}
