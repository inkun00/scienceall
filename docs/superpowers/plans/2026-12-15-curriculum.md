# 교육과정 검수 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 기존 149개 퀘스트의 학기·수준·내용을 지도서 8권과 대조해 오류를 고친다.

**Architecture:** app/catalog.js의 단원과 퀘스트 식별자를 기준으로 차시, 문항 네 종류, 해설, 탐구 활동과 기록을 비교한다. 같은 교육과정 검수자가 수정본을 재판정한다.

**Tech Stack:** PyMuPDF, Node.js, React, Playwright

**Spec:** AGENTS.md, 지도서/초_과학3-1(정용재)_지도서.pdf부터 6-2까지 각론, 사용자 요청

## Global Constraints

학생용 탐구와 교사용 자료를 구별한다. 직접 조작과 저장 식별자를 보존한다. 매 코드 변경 직후 독립 검사와 해시 대조를 한다.

## Review Focus

출처 오류, 싹 트기와 자람 혼동, 심화 개념을 묻는 문항, 숫자를 알아야 통과하는 관찰, 예전 기록의 재노출을 확인한다.

### 1. 출처와 학습 조건

- [x] app/content/grade*.js와 upperGrade.js를 8권의 5쪽 및 114~115쪽과 대조한다. 3-1 414~415쪽과 성장 정답·해설을 비교한다.
- [x] app/Screens.jsx에서 모든 단원의 자료명과 쪽 범위를 확인하고 test/curriculum.test.mjs로 누락을 막는다.

### 2. 범위와 정확성

- [x] 32개 단원의 학습 목표와 유의점에 따라 app/content, app/labs, app/physics의 문항·실험·저장 경로를 조사한다.
- [x] 지적된 항목을 수정하고 해당 단원 테스트와 화면에서 오답, 재시도, 기록 복원, 초기화를 확인한다.

### 3. 재판정

- [x] npm test 및 npm run build를 실행하고 149개 ID와 지도서 근거를 대조한다. 미통과 항목은 2번으로 돌아간다.
- [x] docs/verification-ledger.md에 검사본과 독립 판정, 확인 범위를 기록한다.

[항목별 최종 판정](../../curriculum-audit.md) · [회차별 재검사 기록](../../verification-ledger.md)
