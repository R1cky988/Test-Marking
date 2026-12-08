package com.example.testmarking.application.imp;

import com.example.testmarking.adapter.persistance.repository.*;
import com.example.testmarking.adapter.rest.dtos.request.BankShareRequest;
import com.example.testmarking.adapter.rest.dtos.request.QuestionBankRequest;
import com.example.testmarking.adapter.rest.dtos.response.BankShareResponse;
import com.example.testmarking.adapter.rest.dtos.response.DifficultyCountsResponse;
import com.example.testmarking.adapter.rest.dtos.response.MessageResponse;
import com.example.testmarking.adapter.rest.dtos.response.QuestionBankResponse;
import com.example.testmarking.domain.entities.QuestionBank;
import com.example.testmarking.domain.entities.SharedQuestionBankUser;
import com.example.testmarking.domain.entities.User;
import com.example.testmarking.domain.entities.enums.QuestionDifficulty;
import com.example.testmarking.template.exception.TemplateException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;

/**
 * Question banks. Like classes, a bank belongs to the person who created it (QuestionBank.createdUser): he alone may change,
 * delete or share it, whatever his global role. He can share it by e-mail with other users (shared_question_bank_users): they
 * may read its questions and build an exam from it, nothing more. A bank that is neither mine nor shared with me answers 403,
 * an unknown id 404.
 */
@Service
public class QuestionBankImp {

    public static final int MAX_NAME = 200;
    public static final int MAX_SUBJECT = 100;
    public static final int MAX_DESCRIPTION = 2000;

    private final QuestionBankRepository banks;
    private final QuestionRepository questions;
    private final TestCodeQuestionRepository used;
    private final ExaminationRepository exams;
    private final SharedQuestionBankUserRepository shared;
    private final UserRepository users;

    public QuestionBankImp(QuestionBankRepository banks, QuestionRepository questions, TestCodeQuestionRepository used,
                           ExaminationRepository exams, SharedQuestionBankUserRepository shared,
                           UserRepository users) {
        this.banks = banks;
        this.questions = questions;
        this.used = used;
        this.exams = exams;
        this.shared = shared;
        this.users = users;
    }

    /** The bank, when it is mine. Used by the question service too. */
    QuestionBank requireOwned(User me, UUID bankId) {
        QuestionBank bank = banks.findByUuid(bankId)
                .orElseThrow(() -> TemplateException.notFound("QUESTION_BANK_NOT_FOUND", "Không tìm thấy ngân hàng câu hỏi"));
        if (bank.getCreatedUser() == null || !Objects.equals(bank.getCreatedUser().getId(), me.getId())) {
            throw TemplateException.forbidden("Đây không phải ngân hàng câu hỏi của bạn");
        }
        return bank;
    }

    private static boolean isOwner(User me, QuestionBank bank) {
        return bank.getCreatedUser() != null && Objects.equals(bank.getCreatedUser().getId(), me.getId());
    }

    /** The bank, when I created it or it is shared with me (reading, and building an exam from it). */
    QuestionBank requireReadable(User me, UUID bankId) {
        QuestionBank bank = banks.findByUuid(bankId)
                .orElseThrow(() -> TemplateException.notFound("QUESTION_BANK_NOT_FOUND", "Không tìm thấy ngân hàng câu hỏi"));
        if (!isOwner(me, bank) && !shared.existsByQuestionBank_IdAndUser_Id(bank.getId(), me.getId())) {
            throw TemplateException.forbidden("Bạn không có quyền xem ngân hàng câu hỏi này");
        }
        return bank;
    }

    /** scope: "all" (default) = created by me and shared with me, "mine", "shared". */
    @Transactional(readOnly = true)
    public List<QuestionBankResponse> list(User me, String search, String scope) {
        int mode = "mine".equalsIgnoreCase(scope) ? 1 : "shared".equalsIgnoreCase(scope) ? 2 : 0;
        List<QuestionBank> mine = banks.findVisible(me.getId(), mode, search == null ? "" : search.trim().toLowerCase(Locale.ROOT));
        Map<Long, Integer> sharedCounts = new HashMap<>();
        if (!mine.isEmpty()) {
            List<Long> ids = new ArrayList<>();
            for (QuestionBank b : mine) ids.add(b.getId());
            for (Object[] row : shared.countByBanks(ids)) sharedCounts.put((Long) row[0], ((Number) row[1]).intValue());
        }
        Map<Long, int[]> counts = new HashMap<>();   // bank id -> [easy, medium, hard]
        if (!mine.isEmpty()) {
            List<Long> ids = new ArrayList<>();
            for (QuestionBank b : mine) ids.add(b.getId());
            for (Object[] row : questions.countByBankAndDifficulty(ids)) {
                int[] c = counts.computeIfAbsent((Long) row[0], k -> new int[3]);
                c[((QuestionDifficulty) row[1]).ordinal()] = ((Number) row[2]).intValue();
            }
        }
        List<QuestionBankResponse> out = new ArrayList<>();
        for (QuestionBank b : mine) out.add(response(me, b, counts.getOrDefault(b.getId(), new int[3]), sharedCounts.getOrDefault(b.getId(), 0)));
        return out;
    }

    @Transactional(readOnly = true)
    public QuestionBankResponse get(User me, UUID bankId) {
        return responseOf(me, requireReadable(me, bankId));
    }

    @Transactional
    public QuestionBankResponse create(User me, QuestionBankRequest req) {
        QuestionBank bank = new QuestionBank();
        bank.setUuid(UUID.randomUUID());
        bank.setCreatedUser(me);
        bank.setNumberOfQuestions(0);
        bank.setIsPrivate(true);
        apply(bank, req);
        bank.setCreatedAt(LocalDate.now());
        bank.setUpdatedAt(LocalDate.now());
        return responseOf(me, banks.save(bank));
    }

    @Transactional
    public QuestionBankResponse update(User me, UUID bankId, QuestionBankRequest req) {
        QuestionBank bank = requireOwned(me, bankId);
        apply(bank, req);
        bank.setUpdatedAt(LocalDate.now());
        return responseOf(me, banks.save(bank));
    }

    /** A bank an exam was built from, or with a question already printed on a paper, cannot be deleted: the exam would lose it. */
    @Transactional
    public MessageResponse delete(User me, UUID bankId) {
        QuestionBank bank = requireOwned(me, bankId);
        if (exams.existsByQuestionBank_Id(bank.getId()) || used.existsByQuestion_QuestionBank_Id(bank.getId())) {
            throw TemplateException.badRequestWithCode("QUESTION_BANK_IN_USE",
                    "Ngân hàng đang được một kỳ thi sử dụng nên không thể xóa");
        }
        shared.deleteByQuestionBank_Id(bank.getId());
        questions.deleteAll(questions.findByQuestionBank_Id(bank.getId()));   // answers go with them (cascade)
        banks.delete(bank);
        return new MessageResponse("Đã xóa ngân hàng câu hỏi");
    }

    /** Keeps QuestionBank.numberOfQuestions equal to the real count after every change of its questions. */
    void refreshCount(QuestionBank bank) {
        bank.setNumberOfQuestions((int) questions.countByQuestionBank_Id(bank.getId()));
        bank.setUpdatedAt(LocalDate.now());
        banks.save(bank);
    }

    // ─── helpers ─────────────────────────────────────────────────

    private static void apply(QuestionBank bank, QuestionBankRequest req) {
        if (req == null) throw TemplateException.badRequest("Thiếu dữ liệu", "body: is required");
        String name = req.name() == null ? "" : req.name().trim();
        if (name.isEmpty()) throw TemplateException.badRequestWithCode("INVALID_QUESTION_BANK", "Tên ngân hàng không được để trống", "name: is required");
        if (name.length() > MAX_NAME) throw TemplateException.badRequestWithCode("INVALID_QUESTION_BANK", "Tên ngân hàng tối đa " + MAX_NAME + " ký tự", "name: too long");
        String subject = req.subject() == null ? "" : req.subject().trim();
        if (subject.length() > MAX_SUBJECT) throw TemplateException.badRequestWithCode("INVALID_QUESTION_BANK", "Môn học tối đa " + MAX_SUBJECT + " ký tự", "subject: too long");
        String description = req.description() == null ? "" : req.description().trim();
        if (description.length() > MAX_DESCRIPTION) throw TemplateException.badRequestWithCode("INVALID_QUESTION_BANK", "Mô tả tối đa " + MAX_DESCRIPTION + " ký tự", "description: too long");
        bank.setName(name);
        bank.setSubject(subject.isEmpty() ? null : subject);
        bank.setDescription(description.isEmpty() ? null : description);
    }

    private QuestionBankResponse responseOf(User me, QuestionBank bank) {
        int[] c = new int[3];
        for (Object[] row : questions.countByDifficulty(bank.getId())) c[((QuestionDifficulty) row[0]).ordinal()] = ((Number) row[1]).intValue();
        int sharedCount = isOwner(me, bank) ? (int) shared.findByBank(bank.getId()).size() : 0;
        return response(me, bank, c, sharedCount);
    }

    private static QuestionBankResponse response(User me, QuestionBank b, int[] c, int sharedCount) {
        // QuestionDifficulty order: EASY, MEDIUM, HARD
        boolean owner = isOwner(me, b);
        return new QuestionBankResponse(b.getUuid(), b.getName(), b.getSubject(), b.getDescription(),
                c[0] + c[1] + c[2], new DifficultyCountsResponse(c[0], c[1], c[2]), b.getCreatedAt(), b.getUpdatedAt(),
                owner ? "OWNER" : "SHARED", b.getCreatedUser() == null ? null : ClassJson.person(b.getCreatedUser()), owner ? sharedCount : 0);
    }

    // ─── sharing ─────────────────────────────────────────────────

    private static BankShareResponse shareOf(SharedQuestionBankUser s) {
        User u = s.getUser();
        return new BankShareResponse(u.getUuid(), ClassJson.displayName(u), u.getEmail(), u.getAvatarUrl(), s.getSharedAt());
    }

    /** Who the bank is shared with (owner only). */
    @Transactional(readOnly = true)
    public List<BankShareResponse> shares(User me, UUID bankId) {
        QuestionBank bank = requireOwned(me, bankId);
        List<BankShareResponse> out = new ArrayList<>();
        for (SharedQuestionBankUser s : shared.findByBank(bank.getId())) out.add(shareOf(s));
        return out;
    }

    /** Shares the bank with the user who owns this e-mail. 404 when nobody has it, 400 when it is me or already shared. */
    @Transactional
    public BankShareResponse share(User me, UUID bankId, BankShareRequest req) {
        QuestionBank bank = requireOwned(me, bankId);
        String email = req == null || req.email() == null ? "" : req.email().trim();
        if (email.isEmpty() || !email.contains("@")) {
            throw TemplateException.badRequestWithCode("INVALID_EMAIL", "Email không hợp lệ", "email: is required");
        }
        User target = users.findByEmailIgnoreCase(email)
                .orElseThrow(() -> TemplateException.notFound("USER_NOT_FOUND", "Không tìm thấy người dùng có email này"));
        if (Objects.equals(target.getId(), me.getId())) {
            throw TemplateException.badRequestWithCode("SHARE_WITH_SELF", "Bạn là chủ của ngân hàng này");
        }
        if (shared.existsByQuestionBank_IdAndUser_Id(bank.getId(), target.getId())) {
            throw TemplateException.badRequestWithCode("ALREADY_SHARED", "Đã chia sẻ cho người này rồi");
        }
        SharedQuestionBankUser row = new SharedQuestionBankUser();
        row.setQuestionBank(bank);
        row.setUser(target);
        row.setSharedAt(LocalDate.now());
        return shareOf(shared.save(row));
    }

    /** Takes the access back (owner only). */
    @Transactional
    public MessageResponse unshare(User me, UUID bankId, UUID userId) {
        QuestionBank bank = requireOwned(me, bankId);
        for (SharedQuestionBankUser s : shared.findByBank(bank.getId())) {
            if (Objects.equals(s.getUser().getUuid(), userId)) {
                shared.delete(s);
                return new MessageResponse("Đã thu hồi quyền truy cập");
            }
        }
        throw TemplateException.notFound("SHARE_NOT_FOUND", "Người này không có quyền truy cập ngân hàng");
    }
}
