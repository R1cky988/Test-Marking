package com.example.testmarking.adapter.persistance.repository;

import com.example.testmarking.domain.entities.SharedQuestionBankUser;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface SharedQuestionBankUserRepository extends JpaRepository<SharedQuestionBankUser, Long> {
    void deleteByQuestionBank_Id(Long bankId);

    boolean existsByQuestionBank_IdAndUser_Id(Long bankId, Long userId);

    Optional<SharedQuestionBankUser> findByQuestionBank_IdAndUser_Id(Long bankId, Long userId);

    /** The people a bank is shared with, the latest share first; the user is fetched for the name, e-mail and avatar. */
    @Query("select s from SharedQuestionBankUser s join fetch s.user where s.questionBank.id = :bankId order by s.id desc")
    List<SharedQuestionBankUser> findByBank(@Param("bankId") Long bankId);

    /** [bank id, number of people it is shared with] for the given banks. */
    @Query("select s.questionBank.id, count(s) from SharedQuestionBankUser s where s.questionBank.id in :ids group by s.questionBank.id")
    List<Object[]> countByBanks(@Param("ids") Collection<Long> ids);
}
