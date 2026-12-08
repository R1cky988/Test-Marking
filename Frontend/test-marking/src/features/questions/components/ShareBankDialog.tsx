import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { PersonAvatar } from "@/components/detail/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { getApiErrorMessage } from "@/lib/apiErrorMessage";
import { getBankShares, shareQuestionBank, unshareQuestionBank, type QuestionBankInfo } from "../questionBanks.api";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Share a bank by e-mail: the field to add someone on top, the people who can open the bank below. */
export function ShareBankDialog({ bank, onOpenChange }: { bank: QuestionBankInfo | null; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const bankId = bank?.id ?? "";
  const key = ["question-bank", bankId, "shares"];

  const shares = useQuery({ queryKey: key, queryFn: () => getBankShares(bankId), enabled: Boolean(bankId) });
  const afterChange = () => {
    void qc.invalidateQueries({ queryKey: key });
    void qc.invalidateQueries({ queryKey: ["question-banks"] });
  };

  const add = useMutation({
    mutationFn: (value: string) => shareQuestionBank(bankId, value),
    onSuccess: (s) => { toast.success(t("qb.share.added", "Đã chia sẻ cho {{name}}", { name: s.name })); setEmail(""); afterChange(); },
    onError: (e) => toast.error(getApiErrorMessage(e, t("qb.share.failed", "Không chia sẻ được ngân hàng"))),
  });
  const remove = useMutation({
    mutationFn: (userId: string) => unshareQuestionBank(bankId, userId),
    onSuccess: () => { toast.success(t("qb.share.removed", "Đã thu hồi quyền truy cập")); afterChange(); },
    onError: (e) => toast.error(getApiErrorMessage(e, t("qb.share.removeFailed", "Không thu hồi được quyền truy cập"))),
  });

  const valid = EMAIL.test(email.trim());
  const list = shares.data ?? [];

  return (
    <Dialog open={Boolean(bank)} onOpenChange={(o) => { if (!o) setEmail(""); onOpenChange(o); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("qb.share.title", "Chia sẻ ngân hàng câu hỏi")}</DialogTitle>
          <DialogDescription>{t("qb.share.desc", "Người được chia sẻ xem được câu hỏi và dùng ngân hàng \"{{name}}\" để tạo kỳ thi, nhưng không sửa hay xóa được.", { name: bank?.name ?? "" })}</DialogDescription>
        </DialogHeader>

        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (valid) add.mutate(email.trim()); }}>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("qb.share.email", "Nhập email người dùng")} aria-label={t("qb.share.email", "Nhập email người dùng")} autoComplete="off" />
          <Button type="submit" className="gap-1.5" disabled={!valid || add.isPending}><Plus className="h-4 w-4" />{t("qb.share.add", "Thêm")}</Button>
        </form>

        <section aria-label={t("qb.share.people", "Người có quyền truy cập")} className="space-y-2">
          <h3 className="text-sm font-semibold">{t("qb.share.people", "Người có quyền truy cập")}</h3>
          {shares.isLoading ? <Skeleton className="h-14 rounded-xl" /> : shares.isError ? (
            <p role="alert" className="text-sm text-destructive">{getApiErrorMessage(shares.error, t("qb.share.loadFailed", "Không tải được danh sách"))}</p>
          ) : list.length === 0 ? (
            <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">{t("qb.share.none", "Chưa chia sẻ cho ai.")}</p>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto">
              {list.map((s) => (
                <li key={s.user_id} className="flex items-center gap-3 rounded-xl border p-2.5">
                  <PersonAvatar person={{ name: s.name, avatar_url: s.avatar_url }} className="h-10 w-10" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{s.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{s.email}</p>
                  </div>
                  <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" disabled={remove.isPending}
                    onClick={() => remove.mutate(s.user_id)} aria-label={t("qb.share.remove", "Thu hồi quyền của {{name}}", { name: s.name })}>
                    <X className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}
