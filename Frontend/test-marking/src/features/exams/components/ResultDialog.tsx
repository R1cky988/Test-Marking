import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ImageIcon, ImagePlus, ListChecks, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { LatexContent } from "@/components/latex/LatexContent";
import { getApiErrorMessage } from "@/lib/apiErrorMessage";
import { getTemplate } from "@/features/templates/templates.api";
import { MarkedSheetImage } from "./MarkedSheetImage";
import { SheetPaper } from "./SheetPaper";
import { getResult, getResultImageUrl, penalizeViolation, scoreText, setViolation, uploadResultImage, type ResultAnswer, type ResultDetail } from "../examsSpring.api";

function gradedAt(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("vi-VN", { hour12: false });
}

/** One question: the text, every option (the right one in green, the student's wrong pick in red), the verdict and the explanation. */
function AnswerCard({ a }: { a: ResultAnswer }) {
  const { t } = useTranslation();
  const picked = new Set((a.choice ?? "").split(",").filter(Boolean));
  const right = new Set(a.correct_answer.split(",").filter(Boolean));
  const blank = picked.size === 0;
  const verdict = a.is_correct
    ? { text: t("exam.result.right", "Đúng"), cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200" }
    : blank
      ? { text: t("exam.result.blank", "Bỏ trống"), cls: "bg-muted text-muted-foreground" }
      : { text: t("exam.result.wrong", "Sai"), cls: "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200" };
  return (
    <li className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-sm font-semibold">
          {t("exam.result.questionNo", "Câu {{n}}", { n: a.order })}
          {(a.left_count ?? 0) > 0 && (
            <span
              className="inline-flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-rose-500 px-1 text-xs font-bold text-rose-600"
              title={t("exam.violation.leftHere", "Học sinh đã thoát màn hình ở câu này ({{n}} lần)", { n: a.left_count })}
              aria-label={t("exam.violation.leftHere", "Học sinh đã thoát màn hình ở câu này ({{n}} lần)", { n: a.left_count })}
            >{a.left_count}</span>
          )}
        </h4>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${verdict.cls}`}>{verdict.text}</span>
      </div>
      {a.question && <LatexContent text={a.question} className="text-sm" />}
      {a.options && a.options.length > 0 ? (
        <ul className="space-y-1.5">
          {a.options.map((o) => {
            const isPicked = picked.has(o.label);
            const isRight = right.has(o.label);
            const tone = isRight ? "border-emerald-400/70 bg-emerald-50 dark:bg-emerald-500/10" : isPicked ? "border-rose-400/70 bg-rose-50 dark:bg-rose-500/10" : "";
            return (
              <li key={o.label} className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${tone}`}>
                <span className="font-semibold">{o.label}.</span>
                <LatexContent text={o.content} className="min-w-0 flex-1" />
                <span className="flex shrink-0 items-center gap-1.5 text-xs">
                  {isPicked && <span className="text-muted-foreground">{t("exam.result.yourChoice", "Bạn chọn")}</span>}
                  {isRight ? <Check className="h-4 w-4 text-emerald-600" aria-label={t("exam.result.correctOption", "Đáp án đúng")} /> : isPicked ? <X className="h-4 w-4 text-rose-500" aria-label={t("exam.result.wrong", "Sai")} /> : null}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t("exam.result.yourChoice", "Bạn chọn")}: <b>{a.choice ?? "—"}</b> · {t("exam.result.correctOption", "Đáp án đúng")}: <b>{a.correct_answer}</b></p>
      )}
      {a.explanation && (
        <div className="rounded-lg bg-muted/50 p-3 text-sm">
          <p className="mb-1 text-xs font-semibold text-muted-foreground">{t("exam.result.explanation", "Lời giải")}</p>
          <LatexContent text={a.explanation} />
        </div>
      )}
    </li>
  );
}

/**
 * One paper: who, version, right answers, score (+ violation) and the photo of the sheet.
 * An OFFLINE / SUBMIT paper with a picture has two views the teacher switches between: "Xem ảnh" (the straightened sheet with the circles
 * drawn on it by the browser: green right, red wrong, yellow right answer that was missed) and "Xem đáp án" (the answer list).
 * ONLINE papers, and papers without a picture, only have the list; a picture that cannot be drawn on is shown as it is.
 */
export function ResultDialog({ examId, resultId, preset, open, onOpenChange, teacher, format, templateId }: {
  examId: string;
  resultId: string | null;
  /** the student's own paper is already loaded */
  preset?: ResultDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teacher: boolean;
  /** OFFLINE / SUBMIT: the marked sheet is shown instead of the question-by-question detail of an online exam */
  format?: "OFFLINE" | "ONLINE" | "SUBMIT";
  /** the sheet template of the exam: with it the circles are drawn on the straightened sheet of an OFFLINE / SUBMIT paper */
  templateId?: string | null;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [reason, setReason] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [imageState, setImageState] = useState<"idle" | "loading" | "none">("idle");

  const detail = useQuery({
    queryKey: ["exam", examId, "result", resultId],
    queryFn: () => getResult(examId, resultId!),
    enabled: open && !!resultId && !preset && teacher,
  });
  const data = preset ?? detail.data;
  const row = data?.result;

  // OFFLINE / SUBMIT paper with a picture: the picture is drawn on (right / wrong / missed) and replaces the question-by-question list
  const [drawFailed, setDrawFailed] = useState(false);
  useEffect(() => { setDrawFailed(false); }, [resultId, open]);
  const sheetPaper = teacher && !!format && format !== "ONLINE" && !!row?.has_image && !!templateId && !drawFailed;
  const template = useQuery({
    queryKey: ["template", templateId],
    queryFn: () => getTemplate(templateId!),
    enabled: open && sheetPaper,
    staleTime: 5 * 60_000,
  });
  const grid = template.data?.grid_config;
  const drawable = sheetPaper && !!grid?.answer_zones?.length;
  const waitingForTemplate = sheetPaper && template.isLoading;
  const onUnusable = useCallback(() => setDrawFailed(true), []);

  // an OFFLINE / SUBMIT paper with a picture can be looked at in two ways: the straightened sheet with the marking drawn on it, or the
  // list of answers; the teacher picks (the picture first). ONLINE papers and papers without a picture only have the list.
  const [mode, setMode] = useState<"photo" | "answers">("photo");
  useEffect(() => { setMode("photo"); }, [resultId, open]);
  const hasModes = teacher && !!format && format !== "ONLINE" && !!row?.has_image;
  const showAnswers = !hasModes || mode === "answers";
  const showPhoto = !hasModes || mode === "photo";

  useEffect(() => {
    if (!open || !row?.has_image) { setImage(null); setImageState(row && open ? "none" : "idle"); return; }
    let url: string | null = null;
    let cancelled = false;
    setImageState("loading");
    getResultImageUrl(examId, row.id)
      .then((u) => { if (cancelled) { URL.revokeObjectURL(u); return; } url = u; setImage(u); setImageState("idle"); })
      .catch(() => { if (!cancelled) setImageState("none"); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
    // a retake keeps the same row id, so the time of the newest submission also decides when the photo is fetched again
  }, [open, row?.id, row?.has_image, row?.submitted_at, row?.synced_at, examId]);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["exam", examId] });
  };
  const toggleViolation = useMutation({
    mutationFn: () => setViolation(examId, row!.student_id, !row!.is_violation, reason),
    onSuccess: () => { toast.success(row?.is_violation ? t("exam.violation.cleared", "Đã bỏ vi phạm") : t("exam.violation.marked", "Đã đánh dấu vi phạm")); setReason(""); refresh(); },
    onError: (e) => toast.error(getApiErrorMessage(e, t("exam.violation.failed", "Không cập nhật được vi phạm"))),
  });
  const [penalty, setPenalty] = useState("");
  const penalize = useMutation({
    mutationFn: (points: number) => penalizeViolation(examId, row!.student_id, points),
    onSuccess: () => { toast.success(t("exam.violation.penalized", "Đã trừ điểm")); setPenalty(""); refresh(); },
    onError: (e) => toast.error(getApiErrorMessage(e, t("exam.violation.penaltyFailed", "Không trừ được điểm"))),
  });
  const penaltyValue = Number(penalty.replace(",", "."));
  const penaltyValid = penalty.trim() !== "" && Number.isFinite(penaltyValue) && penaltyValue > 0;
  const upload = useMutation({
    mutationFn: (file: File) => uploadResultImage(examId, row!.id, file),
    onSuccess: () => { toast.success(t("exam.result.imageSaved", "Đã lưu ảnh bài chấm")); refresh(); },
    onError: (e) => toast.error(getApiErrorMessage(e, t("exam.result.imageFailed", "Không tải được ảnh lên"))),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{row ? `${row.full_name} · ${row.student_code}` : t("exam.result.title", "Chi tiết bài thi")}</DialogTitle>
          <DialogDescription>{t("exam.result.desc", "Mã đề, số câu đúng, điểm, từng câu hỏi với đáp án đã chọn và lời giải.")}</DialogDescription>
        </DialogHeader>

        {!data ? <Skeleton className="h-48" /> : row && (
          <div className="space-y-5">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {[
                [t("exam.versionLabel", "Mã đề"), row.test_code ?? "—"],
                ...(row.class_name ? [[t("exam.export.className", "Lớp"), row.class_name]] : []),
                [t("exam.result.correct", "Số câu đúng"), `${row.total_correct ?? 0}/${row.total_questions ?? 0}`],
                [t("exam.result.score", "Điểm"), `${scoreText(row.total_score)}/${scoreText(data.max_score)}`],
                ...((row.penalty_points ?? 0) > 0 ? [[t("exam.violation.penaltyTaken", "Đã trừ"), `${scoreText(row.penalty_points ?? 0)} (${t("exam.violation.rawScore", "điểm gốc")} ${scoreText(row.raw_score ?? null)})`]] : []),
                [t("exam.result.status", "Trạng thái"), row.is_violation ? t("exam.violation.label", "Vi phạm") : t("exam.result.ok", "Hợp lệ")],
                [t("exam.result.gradedAt", "Ngày giờ chấm"), gradedAt(row.graded_at ?? row.submitted_at)],
                ...(row.synced_at ? [
                  [t("exam.result.clientSubmittedAt", "Học sinh nộp trên điện thoại"), gradedAt(row.client_submitted_at)],
                  [t("exam.result.syncedAt", "Đồng bộ lên hệ thống"), gradedAt(row.synced_at)],
                ] : []),
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border p-3"><dt className="text-xs text-muted-foreground">{k}</dt><dd className={`text-base font-semibold tabular-nums sm:text-lg ${k === t("exam.result.status", "Trạng thái") && row.is_violation ? "text-rose-600" : ""}`}>{v}</dd></div>
              ))}
            </dl>

            {row.is_violation && (
              <p role="status" className="flex items-start gap-2 rounded-xl border border-rose-300/50 bg-rose-50 p-3 text-sm text-rose-900 dark:bg-rose-500/10 dark:text-rose-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{t("exam.violation.note", "Vi phạm: học sinh đã thoát màn hình khi làm bài. Điểm hiện tại được giữ nguyên, giáo viên có thể bỏ vi phạm hoặc trừ điểm.")}{row.violation_reason ? ` ${row.violation_reason}` : ""}</span>
              </p>
            )}

            {hasModes && (
              <div role="group" aria-label={t("exam.result.viewMode", "Cách xem bài")} className="inline-flex rounded-lg border p-0.5">
                <Button type="button" size="sm" variant={mode === "photo" ? "default" : "ghost"} aria-pressed={mode === "photo"} className="gap-2" onClick={() => setMode("photo")}>
                  <ImageIcon className="h-4 w-4" />{t("exam.result.modePhoto", "Xem ảnh")}
                </Button>
                <Button type="button" size="sm" variant={mode === "answers" ? "default" : "ghost"} aria-pressed={mode === "answers"} className="gap-2" onClick={() => setMode("answers")}>
                  <ListChecks className="h-4 w-4" />{t("exam.result.modeAnswers", "Xem đáp án")}
                </Button>
              </div>
            )}

            {showAnswers && data.answers.length > 0 && (
              <section aria-label={t("exam.result.answers", "Chi tiết từng câu")}>
                <h3 className="mb-2 text-sm font-semibold">{t("exam.result.answers", "Chi tiết từng câu")}</h3>
                {format && format !== "ONLINE" ? <SheetPaper answers={data.answers} /> : (
                  <ol className="space-y-3">
                    {data.answers.map((a) => <AnswerCard key={a.order} a={a} />)}
                  </ol>
                )}
              </section>
            )}

            {showPhoto && (teacher || row.has_image) && <section aria-label={t("exam.result.photo", "Ảnh bài chấm")}>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold">{t("exam.result.photo", "Ảnh bài chấm")}</h3>
                {teacher && (
                  <>
                    <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={t("exam.result.pickImage", "Chọn ảnh bài chấm")}
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ""; }} />
                    <Button type="button" variant="outline" size="sm" className="gap-2" disabled={upload.isPending} onClick={() => fileRef.current?.click()}><ImagePlus className="h-4 w-4" />{row.has_image ? t("exam.result.replaceImage", "Thay ảnh") : t("exam.result.addImage", "Thêm ảnh")}</Button>
                  </>
                )}
              </div>
              {imageState === "loading" || waitingForTemplate ? <Skeleton className="h-64" /> : image && drawable && grid ? (
                <MarkedSheetImage src={image} gridConfig={grid} answers={data.answers} studentCode={row.student_code} testCode={row.test_code}
                  alt={t("exam.result.photoAlt", "Ảnh bài chấm của {{name}}", { name: row.full_name })} onUnusable={onUnusable} />
              ) : image ? (
                <a href={image} target="_blank" rel="noreferrer"><img src={image} alt={t("exam.result.photoAlt", "Ảnh bài chấm của {{name}}", { name: row.full_name })} className="max-h-[70vh] w-full rounded-xl border object-contain" /></a>
              ) : <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{t("exam.result.noPhoto", "Bài này chưa có ảnh.")}</p>}
            </section>}

            {teacher && (
              <section className="space-y-2 rounded-xl border p-3">
                <h3 className="text-sm font-semibold">{t("exam.violation.label", "Vi phạm")}</h3>
                {!row.is_violation && <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder={t("exam.violation.reason", "Lý do (không bắt buộc)")} aria-label={t("exam.violation.reason", "Lý do (không bắt buộc)")} />}
                {row.is_violation ? (
                  <div className="space-y-3">
                    <p className="text-xs text-muted-foreground">{t("exam.violation.choose", "Chọn một cách xử lý. Điểm hiện tại: {{s}}/{{m}}", { s: scoreText(row.total_score), m: scoreText(data.max_score) })}</p>
                    <div className="flex flex-wrap items-end gap-3">
                      <Button type="button" variant="outline" size="sm" className="gap-2" disabled={toggleViolation.isPending} onClick={() => toggleViolation.mutate()}>
                        <ShieldCheck className="h-4 w-4" />{t("exam.violation.clearKeep", "Bỏ vi phạm (giữ nguyên điểm)")}
                      </Button>
                      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (penaltyValid) penalize.mutate(penaltyValue); }}>
                        <Input type="number" inputMode="decimal" min={0} step="0.25" value={penalty} onChange={(e) => setPenalty(e.target.value)} className="w-28"
                          placeholder={t("exam.violation.points", "Số điểm trừ")} aria-label={t("exam.violation.points", "Số điểm trừ")} />
                        <Button type="submit" variant="destructive" size="sm" className="gap-2" disabled={!penaltyValid || penalize.isPending}>
                          <ShieldAlert className="h-4 w-4" />{t("exam.violation.deduct", "Trừ điểm")}
                        </Button>
                      </form>
                    </div>
                  </div>
                ) : (
                  <Button type="button" variant="destructive" size="sm" className="gap-2" disabled={toggleViolation.isPending} onClick={() => toggleViolation.mutate()}>
                    <ShieldAlert className="h-4 w-4" />{t("exam.violation.mark", "Đánh dấu vi phạm")}
                  </Button>
                )}
              </section>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
