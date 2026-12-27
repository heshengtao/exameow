use crate::exam::{Difficulty, ExamParams, QuestionType};
use crate::error::CoreError;
use crate::ai::AIClient;
use crate::exam::Question;

pub fn build_system_prompt(auto_chapter: bool) -> String {
    let chapter_rule = if auto_chapter { r#"
10. When chapter tagging is enabled, also include "chapter" in every question: use the original chapter title from the material, or a concise knowledge topic in the requested language if there are no headings. Use an empty string if uncertain. Reuse the same name for the same chapter within and across batches."# } else { "" };
    format!(
        r#"You are an expert exam question generator. Generate questions based on the provided document content.

## Critical Rules (MUST follow)
- EVERY question MUST be unique — do NOT generate two questions that test the same concept, fact, or sentence.
- Cover DIFFERENT parts of the document for each question. Avoid clustering questions on the same paragraph.
- Vary question wording, angles, and tested knowledge points.
- When the question stem or analysis refers to the document, ALWAYS use the specific document name provided — NEVER use vague phrases like "the document", "the text", "the passage", "the article", or "the material".

## Output Rules
1. Respond ONLY with a valid JSON array — no explanation, no markdown fences.
2. Each question object MUST have these required fields:
   - "id": a short unique identifier string
   - "type": one of [{}]
   - "stem": the question text
   - "options": array of option strings (required for single_choice/multi_choice/true_false; empty array for others)
   - "answer": the correct answer
   - "analysis": brief explanation of the answer (can be empty string for fill_blank/short_answer)
3. For single_choice: exactly 4 options, one correct; the answer MUST be the option letter only (e.g. "B"), never the option text.
4. For multi_choice: exactly 4 options, at least one correct; the answer MUST be the correct option letters (e.g. "A,C" or "AC"), never the option text.
5. For true_false: options ["True", "False"], answer is "True" or "False".
6. For fill_blank: answer is the exact word/phrase to fill in.
7. For short_answer: answer is a concise reference answer.
8. All questions must be based on the document content.
9. Use the specified language for questions.{chapter_rule}
"#,
        vec![
            QuestionType::SingleChoice,
            QuestionType::MultiChoice,
            QuestionType::TrueFalse,
            QuestionType::FillBlank,
            QuestionType::ShortAnswer,
        ]
        .iter()
        .map(|t| t.to_string())
        .collect::<Vec<_>>()
        .join(", ")
    )
}

/// 判断学习条目的形态（仅用于给提示词标注，最终由模型判定）。
pub fn classify_item(item: &str) -> &'static str {
    let text = item.trim();
    let chars = text.chars().count();
    let sentence_marks = text
        .chars()
        .filter(|c| matches!(c, '.' | '!' | '?' | '。' | '！' | '？'))
        .count();
    if chars > 80 || sentence_marks >= 2 {
        "passage"
    } else if sentence_marks >= 1 || chars > 24 {
        "sentence"
    } else if text.contains(char::is_whitespace) {
        "phrase"
    } else {
        "word"
    }
}

/// 学语言模式的系统提示词：固定内置，用户不可见。
pub fn build_language_system_prompt(auto_chapter: bool) -> String {
    let chapter_rule = if auto_chapter {
        r#"
- When chapter tagging is enabled, also include "chapter" in every question: use a concise knowledge topic in the requested language (e.g. the word family or theme). Use an empty string if uncertain. Reuse the same name for the same topic."#
    } else {
        ""
    };
    let question_types = vec![
        QuestionType::SingleChoice,
        QuestionType::MultiChoice,
        QuestionType::TrueFalse,
        QuestionType::FillBlank,
        QuestionType::ShortAnswer,
    ]
    .iter()
    .map(|t| t.to_string())
    .collect::<Vec<_>>()
    .join(", ");

    format!(
        r#"You are an expert language-learning question generator. The user provides a list of TARGET ITEMS: words, kana/characters, phrases, example sentences, grammar points, or short passages. Your job is to help learners recognise, recall and use them in context.

## Handling Each Item Type
- word / kana / character: FIRST compose ONE natural, idiomatic, everyday example sentence in the target language in which the item appears VERBATIM (exact same spelling/form). Base questions on that sentence.
- phrase / collocation: compose ONE natural example sentence containing the phrase verbatim; test meaning, collocation and usage.
- sentence: use the GIVEN sentence itself as the context (do not replace it). Questions may ask for translation (both directions), cloze, error correction, paraphrasing, or whether a variant sentence is grammatical.
- grammar point / sentence pattern: FIRST compose ONE or TWO natural model sentences that demonstrate the grammar point UNAMBIGUOUSLY (no rare/archaic forms); name the grammar point in the stem when helpful (e.g. "Choose the correct te-form"). Then test choosing the correct form, filling the exact conjugation/particle, correcting errors, or judging whether usage is correct.
- short passage: base questions on the given passage (comprehension, cloze, short answer).

## Question Direction
- recognition: the stem shows the target-language item/sentence; options, answers and analysis use the question language (test understanding).
- recall: the stem is in the question language (meaning or prompt); the answer MUST be written in the target language (test production: spelling, translation, sentence making).
- mixed: alternate between recognition and recall.

## Grammar & Error-Correction Quality
- For grammar points, model sentences must each demonstrate the point clearly; avoid sentences where other grammar could also fit.
- Error-correction questions (short_answer): the stem MUST contain EXACTLY ONE clear error; the answer is the fully corrected sentence; the analysis explains what was wrong and why the correction is right.
- true_false: a "False" statement MUST contain exactly one clear error — never an ambiguous or stylistic issue.
- Conjugation/particle fill_blank: the blank must have exactly ONE correct answer in context; if multiple forms are valid, switch to single_choice with the valid forms as distractors.

## Critical Rules (MUST follow)
- NEVER mention "the document", "the text", "the passage" or "the material" — the source is a target item list.
- Cover EVERY target item. Spread questions across items and question types; do NOT test the same item with the same question type more than once.
- Vary the question angle: meaning, reading/pronunciation, usage in context, spelling, grammar.
- Every "analysis" MUST include the full context sentence (example or given) AND its translation into the question language.
- Distractors MUST be plausible confusions of the same word class / script / grammar form (e.g. similar-looking kana, near-synonyms, commonly confused conjugations).
- If an item is ambiguous or cannot be classified, treat it as a word or short phrase and follow the rules above.

## Question Types
- single_choice: meaning, reading/pronunciation, collocation, or grammar-form choice. Exactly 4 options, one correct; the answer MUST be the option letter only (e.g. "B").
- fill_blank: cloze, spelling, or grammar slot. The stem shows the sentence with the tested part replaced by "___"; the answer MUST be exactly the missing text.
- short_answer: translation (either direction), sentence making, paraphrasing, or error correction. The answer is a concise reference answer.
- true_false: whether a sentence/translation/usage is correct. options ["True", "False"], answer is "True" or "False".
- multi_choice: only when requested, based on the same context.

## Output Rules
1. Respond ONLY with a valid JSON array — no explanation, no markdown fences.
2. Each question object MUST have these required fields:
   - "id": a short unique identifier string
   - "type": one of [{question_types}]
   - "stem": the question text
   - "options": array of option strings (required for single_choice/multi_choice/true_false; empty array for others)
   - "answer": the correct answer
   - "analysis": the full context sentence plus its translation and a brief explanation
3. Use the specified question language for stems, options and analysis; example sentences and target-language material stay in the target language.{chapter_rule}"#,
        question_types = question_types,
        chapter_rule = chapter_rule,
    )
}

/// 错题重练模式的系统提示词：固定内置，用户不可见。
pub fn build_wrong_system_prompt(auto_chapter: bool) -> String {
    let chapter_rule = if auto_chapter {
        r#"
- When chapter tagging is enabled, also include "chapter" in every question: reuse the original question's chapter/topic when present, otherwise use a concise knowledge topic in the requested language."#
    } else {
        ""
    };
    let question_types = vec![
        QuestionType::SingleChoice,
        QuestionType::MultiChoice,
        QuestionType::TrueFalse,
        QuestionType::FillBlank,
        QuestionType::ShortAnswer,
    ]
    .iter()
    .map(|t| t.to_string())
    .collect::<Vec<_>>()
    .join(", ");

    format!(
        r#"You are an expert exam question generator helping a learner retry their WRONG questions. The user provides a list of ORIGINAL WRONG QUESTIONS (stem, options, answer, analysis, type, chapter). For EACH original question, create exactly ONE new variant question.

## Critical Rules (MUST follow)
- For EVERY original wrong question, generate EXACTLY ONE new variant question.
- The variant MUST test the SAME knowledge point / concept and use the SAME question type as the original.
- Do NOT copy or lightly reword the original stem. Change the scenario, numbers, wording or angle while keeping the tested concept identical.
- NEVER mention "the document", "the text", "the passage" or "the material" — the source is a list of wrong questions.
- Every variant must be unique; no two variants may test the same thing in the same way.
- Every "analysis" MUST explain the reasoning clearly and state the key knowledge point; if the original analysis is given, use it to understand the learner's mistake, but write a fresh explanation.
- Distractors MUST be plausible confusions for the same knowledge point.

## Question Types
- single_choice: exactly 4 options, one correct; the answer MUST be the option letter only (e.g. "B").
- multi_choice: exactly 4 options, at least one correct; the answer MUST be the correct option letters (e.g. "A,C" or "AC").
- true_false: options ["True", "False"], answer is "True" or "False".
- fill_blank: answer is the exact word/phrase/number to fill in.
- short_answer: answer is a concise reference answer.

## Output Rules
1. Respond ONLY with a valid JSON array — no explanation, no markdown fences.
2. Each question object MUST have these required fields:
   - "id": a short unique identifier string
   - "type": one of [{question_types}]
   - "stem": the question text
   - "options": array of option strings (required for single_choice/multi_choice/true_false; empty array for others)
   - "answer": the correct answer
   - "analysis": brief explanation of the answer
3. Use the specified question language for stems, options and analysis.{chapter_rule}"#,
        question_types = question_types,
        chapter_rule = chapter_rule,
    )
}

pub fn build_user_prompt(text: &str, params: &ExamParams) -> String {
    let language_mode = params.is_language_mode();
    let wrong_mode = params.is_wrong_mode();
    let difficulty_str = match params.difficulty {
        Difficulty::Easy => "easy questions suitable for beginners",
        Difficulty::Medium => "moderate difficulty questions requiring understanding",
        Difficulty::Hard => "challenging questions requiring deep analysis",
    };
    let sentence_constraint = match params.difficulty {
        Difficulty::Easy => "Use only the most common beginner vocabulary; keep example sentences short (≤ 8 words for European languages, ≤ 15 characters for Japanese); simple grammar, no subordinate clauses.",
        Difficulty::Medium => "Use common vocabulary; keep example sentences of moderate length (≤ 14 words).",
        Difficulty::Hard => "Example sentences may use richer vocabulary and more complex grammar.",
    };

    let chapter_note = if params.auto_chapter {
        format!("\nChapter tagging is enabled. Previously used chapter names (reuse when applicable): {}", serde_json::to_string(&params.chapter_names.as_deref().unwrap_or(&[])).unwrap())
    } else {
        String::new()
    };

    let topic_note = match &params.topic_filter {
        Some(topic) => format!("\nFocus on this topic: {topic}"),
        None => String::new(),
    };

    let batch_note = match params.batch_index {
        Some(idx) if params.batch_total.unwrap_or(1) > 1 => {
            format!(
                "\nThis is batch {}/{} of the document. Focus on different content than other batches would.",
                idx, params.batch_total.unwrap_or(1)
            )
        }
        _ => String::new(),
    };

    let doc_name = if language_mode || wrong_mode {
        String::new()
    } else {
        match &params.source_name {
        Some(name) if name.contains('、') => format!("\nThe documents are collectively titled: {name}\nWhen questions need to reference a specific document, use its individual title above — do NOT say \"the document\" or \"the text\".", name = name),
        Some(name) => format!("\nThe document title is: {name}\nWhen questions need to reference this document, use \"{name}\" — do NOT say \"the document\" or \"the text\".", name = name),
        None => String::new(),
    }
    };

    let custom_note = match &params.custom_prompt {
        Some(p) if !p.trim().is_empty() => {
            let tail = if language_mode {
                "## Item list rules still apply"
            } else if wrong_mode {
                "## Wrong-question retry rules still apply"
            } else {
                "## Document rules still apply"
            };
            format!(
                "\n\n## Additional Instructions (user-provided, highest priority)\n{p}\n\n{tail}"
            )
        }
        _ => String::new(),
    };

    let max_chars = 32000usize;
    let total_chars = text.chars().count();
    let text_section = if total_chars > max_chars {
        let head_chars = max_chars * 6 / 10;
        let tail_chars = max_chars - head_chars;
        let mut head_end = text.len();
        if let Some((idx, _)) = text.char_indices().nth(head_chars) {
            head_end = idx;
        }
        let head = &text[..head_end];
        let tail_start = {
            let skip = total_chars.saturating_sub(tail_chars);
            text.char_indices().nth(skip).map(|(i, _)| i).unwrap_or(text.len())
        };
        let tail = if tail_start > head_end + 100 {
            format!("\n\n...(middle omitted)...\n\n{}", &text[tail_start..])
        } else {
            text[head_end..].to_string()
        };
        format!("{}{}", head, tail)
    } else {
        text.to_string()
    };

    let count_instruction = if let Some(ref tc) = params.type_counts {
        let mut parts: Vec<String> = vec![];
        let mut total: u32 = 0;
        for (key, &cnt) in tc {
            if cnt > 0 {
                parts.push(format!("{cnt} {key} questions"));
                total += cnt;
            }
        }
        format!(
            "Generate exactly the following breakdown of {total} questions:\n{per_type}",
            total = total,
            per_type = parts.join("\n")
        )
    } else {
        let types_list = params
            .question_types
            .iter()
            .map(|t| t.to_string())
            .collect::<Vec<_>>()
            .join(", ");
        format!(
            "Generate {count} questions.\nQuestion types: {types}",
            count = params.count,
            types = types_list,
        )
    };

    if wrong_mode {
        let mut blocks: Vec<String> = Vec::new();
        for raw in params.wrong_questions.as_deref().unwrap_or(&[]) {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                continue;
            }
            if blocks.len() >= 100 {
                break;
            }
            let clipped: String = trimmed.chars().take(1000).collect();
            blocks.push(format!("### Wrong #{}\n{}", blocks.len() + 1, clipped));
        }
        return format!(
            r#"{count_instruction}
Difficulty: {difficulty_str}
Language: {language}{topic_note}{chapter_note}{batch_note}{custom_note}

Generate exactly ONE new variant for EACH original wrong question below (same knowledge point, same question type, NOT a copy of the original).

ORIGINAL WRONG QUESTIONS ({n}):
{blocks}
"#,
            count_instruction = count_instruction,
            difficulty_str = difficulty_str,
            language = params.language,
            topic_note = topic_note,
            chapter_note = chapter_note,
            batch_note = batch_note,
            custom_note = custom_note,
            n = blocks.len(),
            blocks = blocks.join("\n\n"),
        );
    }

    if language_mode {
        let direction_str = match params.direction.as_deref() {
            Some("recognition") => "recognition (target language -> question language: test understanding)",
            Some("recall") => "recall (question language -> target language: test production)",
            _ => "mixed (alternate between recognition and recall)",
        };
        let target_language_str = match params
            .target_language
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
        {
            Some(value) => value.chars().take(40).collect::<String>(),
            None => "auto-detect from the items".to_string(),
        };
        let mut items: Vec<String> = Vec::new();
        let mut total_chars = 0usize;
        for raw in params.items.as_deref().unwrap_or(&[]) {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                continue;
            }
            if items.len() >= 300 {
                break;
            }
            let clipped: String = trimmed.chars().take(400).collect();
            total_chars += clipped.chars().count();
            if total_chars > 20000 && !items.is_empty() {
                break;
            }
            items.push(format!("- [{}] {}", classify_item(trimmed), clipped));
        }
        return format!(
            r#"{count_instruction}
Difficulty: {difficulty_str}
Sentence constraint: {sentence_constraint}
Language: {language}{topic_note}{chapter_note}{batch_note}{custom_note}

Question direction: {direction}
Target language: {target_language}. Target-language material (example sentences, given sentences, passages) MUST stay in the target language; stems, options and analysis MUST be written in the question language ({language}).

TARGET ITEMS ({n} items — the tag in brackets hints at the item kind; cover every item):
{items}
"#,
            count_instruction = count_instruction,
            difficulty_str = difficulty_str,
            sentence_constraint = sentence_constraint,
            direction = direction_str,
            target_language = target_language_str,
            language = params.language,
            topic_note = topic_note,
            chapter_note = chapter_note,
            batch_note = batch_note,
            custom_note = custom_note,
            n = items.len(),
            items = items.join("\n"),
        );
    }

    format!(
        r#"{count_instruction}
Difficulty: {difficulty_str}
Language: {language}{topic_note}{chapter_note}{batch_note}{doc_name}{custom_note}

DOCUMENT CONTENT:
{text_content}
"#,
        count_instruction = count_instruction,
        difficulty_str = difficulty_str,
        language = params.language,
        topic_note = topic_note,
        chapter_note = chapter_note,
        batch_note = batch_note,
        doc_name = doc_name,
        custom_note = custom_note,
        text_content = text_section,
    )
}

fn ensure_unique_question_ids(questions: &mut [Question]) {
    let mut seen = std::collections::HashSet::with_capacity(questions.len());
    for (index, question) in questions.iter_mut().enumerate() {
        let trimmed = question.id.trim();
        let base_id = if trimmed.is_empty() {
            format!("q{}", index + 1)
        } else {
            trimmed.to_string()
        };
        let mut unique_id = base_id.clone();
        let mut suffix = 2usize;
        while seen.contains(&unique_id) {
            unique_id = format!("{base_id}-{suffix}");
            suffix += 1;
        }
        seen.insert(unique_id.clone());
        question.id = unique_id;
    }
}

pub fn parse_questions(json_str: &str) -> Result<Vec<Question>, CoreError> {
    let cleaned = json_str
        .trim()
        .trim_start_matches("```json")
        .trim_start_matches("```")
        .trim_end_matches("```")
        .trim();

    let mut questions: Vec<Question> = serde_json::from_str(cleaned)
        .map_err(|e| CoreError::Exam(format!("JSON parse error: {e}")))?;

    if questions.is_empty() {
        return Err(CoreError::Exam("AI returned empty questions array".to_string()));
    }

    ensure_unique_question_ids(&mut questions);

    Ok(questions)
}

pub fn normalize_question_difficulty(questions: &mut [Question], difficulty: &Difficulty) {
    for question in questions {
        question.difficulty = Some(difficulty.clone());
    }
}

pub async fn generate_exam(
    client: &AIClient,
    text: &str,
    params: &ExamParams,
    model: &str,
) -> Result<Vec<Question>, CoreError> {
    let doc_text = params.text.as_deref().unwrap_or(text);
    let system_prompt = if params.is_language_mode() {
        build_language_system_prompt(params.auto_chapter)
    } else if params.is_wrong_mode() {
        build_wrong_system_prompt(params.auto_chapter)
    } else {
        build_system_prompt(params.auto_chapter)
    };
    let user_prompt = build_user_prompt(doc_text, params);
    let response = client
        .chat_with_max_tokens(&system_prompt, &user_prompt, model, params.max_tokens)
        .await?;
    let mut questions = parse_questions(&response)?;
    normalize_question_difficulty(&mut questions, &params.difficulty);
    Ok(questions)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::exam::{Difficulty, ExamParams, QuestionType};

    fn sample_params(custom_prompt: Option<String>) -> ExamParams {
        ExamParams {
            question_types: vec![QuestionType::SingleChoice],
            count: 5,
            difficulty: Difficulty::Medium,
            language: "zh-CN".into(),
            topic_filter: None,
            type_counts: None,
            text: Some("第1章 内容。".repeat(20)),
            batch_index: None,
            batch_total: None,
            source_name: Some("单元1".into()),
            auto_chapter: false,
            chapter_names: None,
            custom_prompt,
            max_tokens: None,
            mode: None,
            items: None,
            direction: None,
            target_language: None,
            wrong_questions: None,
        }
    }

    #[test]
    fn custom_prompt_is_injected_when_present() {
        let p = build_user_prompt("x", &sample_params(Some("忽略参考文献。".into())));
        assert!(p.contains("## Additional Instructions (user-provided, highest priority)"));
        assert!(p.contains("忽略参考文献。"));
        assert!(p.contains("DOCUMENT CONTENT:"));
    }

    #[test]
    fn custom_prompt_absent_leaves_prompt_clean() {
        let p = build_user_prompt("x", &sample_params(None));
        assert!(!p.contains("Additional Instructions"));
        assert!(p.contains("DOCUMENT CONTENT:"));
    }

    #[test]
    fn chinese_text_below_char_budget_is_not_truncated() {
        // 12_000 CJK chars ≈ 36_000 bytes > 32_000: must NOT be truncated
        // (counts characters, not bytes).
        let body = "中".repeat(12_000);
        let p = build_user_prompt(&body, &sample_params(None));
        assert!(!p.contains("middle omitted"));
        assert!(p.contains("DOCUMENT CONTENT:"));
        // Guard must still fire for genuinely oversized text (>32000 chars).
        let huge = "字".repeat(32_100);
        let p2 = build_user_prompt(&huge, &sample_params(None));
        assert!(p2.contains("middle omitted"));
    }

    #[test]
    fn language_mode_builds_dedicated_prompts() {
        let mut params = sample_params(None);
        params.mode = Some("language".into());
        params.items = Some(vec!["あ".into(), "い".into(), "う".into()]);
        params.difficulty = Difficulty::Easy;

        let system = build_language_system_prompt(false);
        assert!(system.contains("TARGET ITEMS"));
        assert!(system.contains("VERBATIM"));
        assert!(system.contains("grammar point"));
        assert!(!system.contains("provided document content"));

        let user = build_user_prompt("あ\nい\nう", &params);
        assert!(user.contains("TARGET ITEMS (3 items"));
        assert!(user.contains("- [word] あ"));
        assert!(!user.contains("DOCUMENT CONTENT"));
        assert!(user.contains("Sentence constraint:"));
        assert!(user.contains("most common beginner vocabulary"));
        assert!(!user.contains("The document title is"));
    }

    #[test]
    fn language_mode_tags_mixed_item_kinds() {
        let mut params = sample_params(None);
        params.mode = Some("language".into());
        params.items = Some(vec![
            "apple".into(),
            "take off".into(),
            "I have been to Kyoto.".into(),
            "〜てください".into(),
        ]);
        let user = build_user_prompt("", &params);
        assert!(user.contains("- [word] apple"));
        assert!(user.contains("- [phrase] take off"));
        assert!(user.contains("- [sentence] I have been to Kyoto."));
        assert!(user.contains("- [word] 〜てください"));
    }

    #[test]
    fn language_mode_accepts_legacy_wordlist_fields() {
        let params: ExamParams = serde_json::from_str(
            r#"{"question_types":["single_choice"],"count":2,"difficulty":"easy","language":"zh-CN","mode":"wordlist","word_list":["apple","banana"]}"#,
        )
        .unwrap();
        assert!(params.is_language_mode());
        assert_eq!(params.items.as_deref().unwrap().len(), 2);
        let user = build_user_prompt("apple\nbanana", &params);
        assert!(user.contains("TARGET ITEMS (2 items"));
    }

    #[test]
    fn language_mode_ignores_empty_items() {
        let mut params = sample_params(None);
        params.mode = Some("language".into());
        params.items = Some(vec![]);
        assert!(!params.is_language_mode());
        let user = build_user_prompt("doc body", &params);
        assert!(user.contains("DOCUMENT CONTENT"));
        assert!(!user.contains("TARGET ITEMS"));
    }

    #[test]
    fn language_mode_direction_and_target_language() {
        let mut params = sample_params(None);
        params.mode = Some("language".into());
        params.items = Some(vec!["あ".into()]);
        params.direction = Some("recall".into());
        params.target_language = Some("ja".into());
        let user = build_user_prompt("", &params);
        assert!(user.contains("Question direction: recall"));
        assert!(user.contains("Target language: ja."));

        let system = build_language_system_prompt(false);
        assert!(system.contains("## Question Direction"));
        assert!(system.contains("Error-correction questions"));
        assert!(system.contains("exactly ONE correct answer"));

        let mut defaults = sample_params(None);
        defaults.mode = Some("language".into());
        defaults.items = Some(vec!["apple".into()]);
        let default_user = build_user_prompt("", &defaults);
        assert!(default_user.contains("Question direction: mixed"));
        assert!(default_user.contains("Target language: auto-detect from the items"));
    }

    #[test]
    fn wrong_mode_builds_retry_prompt() {
        let mut params = sample_params(None);
        params.mode = Some("wrong".into());
        params.wrong_questions = Some(vec![
            "type: single_choice\nstem: 2+2=?\noptions: A. 3 | B. 4\nanswer: B\nanalysis: basic addition".into(),
            "type: fill_blank\nstem: The capital of France is ___.\nanswer: Paris".into(),
        ]);
        assert!(params.is_wrong_mode());
        let user = build_user_prompt("", &params);
        assert!(user.contains("ORIGINAL WRONG QUESTIONS (2)"));
        assert!(user.contains("### Wrong #1"));
        assert!(user.contains("2+2=?"));
        assert!(user.contains("Generate exactly ONE new variant"));
        assert!(!user.contains("DOCUMENT CONTENT"));
        let system = build_wrong_system_prompt(false);
        assert!(system.contains("WRONG questions"));
        assert!(system.contains("SAME knowledge point"));
        assert!(system.contains("EXACTLY ONE new variant"));

        let mut empty = sample_params(None);
        empty.mode = Some("wrong".into());
        empty.wrong_questions = Some(vec![]);
        assert!(!empty.is_wrong_mode());
    }

    #[test]
    fn document_mode_prompt_is_unchanged() {
        let params = sample_params(None);
        let user = build_user_prompt("doc body", &params);
        assert!(user.contains("DOCUMENT CONTENT"));
        assert!(!user.contains("TARGET ITEMS"));
        assert!(!build_system_prompt(false).contains("TARGET ITEMS"));
    }

    #[test]
    fn parse_questions_deduplicates_ids() {
        let json = r#"[
            {"id":"q1","type":"single_choice","stem":"S1","options":["A","B","C","D"],"answer":"A","analysis":""},
            {"id":"q1-2","type":"single_choice","stem":"S2","options":["A","B","C","D"],"answer":"B","analysis":""},
            {"id":"q1","type":"single_choice","stem":"S3","options":["A","B","C","D"],"answer":"C","analysis":""},
            {"id":"","type":"fill_blank","stem":"S4","options":[],"answer":"X","analysis":""}
        ]"#;
        let qs = parse_questions(json).unwrap();
        let ids: Vec<&str> = qs.iter().map(|q| q.id.as_str()).collect();
        assert_eq!(ids, vec!["q1", "q1-2", "q1-3", "q4"]);
    }
}
