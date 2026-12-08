package com.example.testmarking.adapter.persistance.repository;

import com.example.testmarking.domain.entities.QuestionBank;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface QuestionBankRepository extends JpaRepository<QuestionBank, Long> {

    /** Owner is fetched: the access check reads it after the query. */
    @Query("select b from QuestionBank b join fetch b.createdUser where b.uuid = :uuid")
    Optional<QuestionBank> findByUuid(@Param("uuid") UUID uuid);

    /** My banks, newest first. search: "" = no filter (already lower-cased by the service). */
    @Query("select b from QuestionBank b where b.createdUser.id = :userId "
            + "and (:search = '' or lower(b.name) like concat('%', :search, '%') or lower(coalesce(b.subject, '')) like concat('%', :search, '%')) "
            + "order by b.id desc")
    List<QuestionBank> findOwned(@Param("userId") Long userId, @Param("search") String search);

    /**
     * The banks I can see, newest first. scope: 0 = created by me or shared with me, 1 = created by me, 2 = shared with me.
     * search as in findOwned.
     */
    @Query("select b from QuestionBank b where "
            + "((:scope <> 2 and b.createdUser.id = :userId) "
            + "or (:scope <> 1 and exists (select 1 from SharedQuestionBankUser s where s.questionBank = b and s.user.id = :userId))) "
            + "and (:search = '' or lower(b.name) like concat('%', :search, '%') or lower(coalesce(b.subject, '')) like concat('%', :search, '%')) "
            + "order by b.id desc")
    List<QuestionBank> findVisible(@Param("userId") Long userId, @Param("scope") int scope, @Param("search") String search);
}
