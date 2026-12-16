import "server-only";

export interface GradableQuestion {
  id: string;
  question_type: string;
  marks: number;
  negative_marks: number;
  correct_answer: string | null;
  accepted_answers: unknown;
  question_options: Array<{
    id: string;
    option_label: string;
    option_text: string;
    is_correct: boolean;
  }>;
}

export interface StudentResponseInput {
  selectedOptionIds: string[];
  answerText: string | null;
}

export interface GradedQuestionResult {
  isCorrect: boolean | null;
  marksAwarded: number;
  requiresManualGrading: boolean;
  isAnswered: boolean;
}

export function gradeQuestionResponse(
  question: GradableQuestion,
  response: StudentResponseInput | undefined,
  negativeMarkingEnabled: boolean
): GradedQuestionResult {
  const selectedIds = response?.selectedOptionIds ?? [];
  const answerText = (response?.answerText ?? "").trim();

  const isOptionType =
    question.question_type === "mcq" ||
    question.question_type === "multi_select" ||
    question.question_type === "true_false" ||
    question.question_type === "image_based";

  if (isOptionType) {
    if (selectedIds.length === 0) {
      return {
        isCorrect: false,
        marksAwarded: 0,
        requiresManualGrading: false,
        isAnswered: false,
      };
    }

    const correctIds = question.question_options
      .filter((o) => o.is_correct)
      .map((o) => o.id)
      .sort();
    const chosenSorted = [...new Set(selectedIds)].sort();

    const exactMatch =
      correctIds.length > 0 &&
      correctIds.length === chosenSorted.length &&
      correctIds.every((id, idx) => id === chosenSorted[idx]);

    if (exactMatch) {
      return {
        isCorrect: true,
        marksAwarded: Number(question.marks),
        requiresManualGrading: false,
        isAnswered: true,
      };
    }

    return {
      isCorrect: false,
      marksAwarded: negativeMarkingEnabled ? -Math.abs(Number(question.negative_marks || 0)) : 0,
      requiresManualGrading: false,
      isAnswered: true,
    };
  }

  if (question.question_type === "fill_blank") {
    if (!answerText) {
      return {
        isCorrect: false,
        marksAwarded: 0,
        requiresManualGrading: false,
        isAnswered: false,
      };
    }

    const normalized = answerText.toLowerCase();
    const candidates = [
      ...(question.correct_answer ? [question.correct_answer] : []),
      ...(Array.isArray(question.accepted_answers)
        ? question.accepted_answers.map(String)
        : []),
    ]
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const matched = candidates.includes(normalized);
    if (matched) {
      return {
        isCorrect: true,
        marksAwarded: Number(question.marks),
        requiresManualGrading: false,
        isAnswered: true,
      };
    }

    return {
      isCorrect: false,
      marksAwarded: negativeMarkingEnabled ? -Math.abs(Number(question.negative_marks || 0)) : 0,
      requiresManualGrading: false,
      isAnswered: true,
    };
  }

  // Descriptive, coding, and SQL require manual evaluation by default
  return {
    isCorrect: null,
    marksAwarded: 0,
    requiresManualGrading: true,
    isAnswered: answerText.length > 0 || selectedIds.length > 0,
  };
}

export function deterministicShuffle<T>(items: T[], seed: string): T[] {
  const arr = [...items];
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let i = arr.length - 1; i > 0; i--) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const j = Math.abs(hash) % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
