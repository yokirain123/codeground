"use client";

import { useEffect, useRef } from "react";
import type { Review } from "./useExerciseCompletion";
import { Sparkles } from "lucide-react";
import { Check, Loader2 } from "lucide-react";

import { useI18n } from "@/components/i18n/I18nProvider";
import { Button } from "@/components/ui/shadcn/button";

interface CompleteExerciseButtonProps {
  review: Review | null;
  isChecking: boolean;
  isCompleting: boolean;
  isCompleted: boolean;
  onClick: () => void;
}

export default function CompleteExerciseButton({
  review,
  isChecking,
  isCompleting,
  isCompleted,
  onClick,
}: CompleteExerciseButtonProps) {
  const { t, locale } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const uk = locale === "uk";
  const ai = review && ["ai", "passed", "rule-guidance"].includes(review.stage);
  const title = ai ? (uk ? "Аналіз ШІ" : "AI review") : (uk ? "Перевірка" : "Review");
  useEffect(() => {
    if (review && review.stage !== "passed") dialog.current?.showModal();
  }, [review]);
  const isBusy = isChecking || isCompleting;

  return (
    <>
    {review && (
      <>
        <button type="button" aria-haspopup="dialog" title={title} aria-label={title}
          className="flex shrink-0 items-center gap-2 border border-[#899DFF] bg-[#10152A] px-2 font-pixel text-lg text-[#FFD400] hover:bg-[#232D50]"
          onClick={() => dialog.current?.showModal()}>
          <Sparkles size={18}/><span className="hidden xl:inline">{title}</span>
        </button>
        <dialog ref={dialog} aria-label={title}
          className="fixed inset-0 m-auto max-h-[86dvh] w-[min(92vw,510px)] overflow-y-auto border-2 border-[#899DFF] bg-[#0B0D19] p-0 text-white shadow-[5px_5px_0_#384379] backdrop:bg-black/75">
          <div className="flex items-center justify-between border-b border-[#899DFF]/30 bg-[#10152A] px-5 py-3 font-pixel text-xl text-[#FFD400]">
            {title}{ai && " · OpenAI"}
            <button type="button" className="size-9 text-white hover:text-[#FFD400]"
              aria-label={uk ? "Закрити" : "Close"} onClick={() => dialog.current?.close()}>×</button>
          </div>
          <div className="space-y-4 p-5 font-sans">
            <h2 className="font-pixel text-2xl leading-tight">
              {review.stage === "passed" ? t("Exercise completed!")
                : review.stage === "rule-guidance" || review.stage === "rules"
                ? uk ? "Перевірка за правилами не пройдена" : "Rule check failed"
                : review.stage === "unavailable" ? uk ? "ШІ тимчасово недоступний" : "AI temporarily unavailable"
                : review.stage === "starter" ? uk ? "Проблема з умовою вправи" : "Exercise setup issue"
                : uk ? "Що варто виправити" : "What to improve"}
            </h2>
            <p className="whitespace-pre-wrap text-base leading-relaxed text-slate-100 [overflow-wrap:anywhere]">
              {review.stage === "unavailable" && uk ? "Спробуй перевірити розв’язок пізніше." : review.message}
            </p>
            {review.aiUnavailable && <p>{uk ? "Порада ШІ зараз недоступна." : "AI guidance is unavailable."}</p>}
            <p className="text-sm text-[#AAB8FF]">{uk ? "Перегляд пояснення не знімає XP." : "Viewing this feedback costs no XP."}</p>
            <button type="button" onClick={() => dialog.current?.close()}
              className="w-full bg-[#FFD400] py-2 font-pixel text-xl text-black hover:bg-yellow-300">
              {uk ? "До редактора" : "Back to editor"}
            </button>
          </div>
        </dialog>
      </>
    )}
    <Button
      type="button"
      disabled={isBusy || isCompleted}
      onClick={onClick}
      className="h-10 cursor-pointer rounded-none border-2 border-[#62FB60] bg-[#62FB60] px-4 font-pixel text-lg text-[#07080C] shadow-[4px_4px_0_0_#049F2B] transition-all hover:translate-x-0.5 hover:translate-y-0.5 hover:bg-[#62FB60] hover:shadow-[2px_2px_0_0_#049F2B] active:translate-x-1 active:translate-y-1 active:shadow-none disabled:pointer-events-none disabled:opacity-60"
    >
      {isBusy ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <Check className="size-4" />
      )}
      {isChecking
  ? t("Loading status...")
  : isCompleting
    ? t("Checking solution...")
    : isCompleted
      ? t("Completed")
      : t("Check solution")}
    </Button>
    </>
  );
}
