use crate::exam::{Difficulty, ExamParams, QuestionType};
use crate::error::CoreError;
use crate::ai::AIClient;
use crate::exam::Question;

/// Lowercased primary language subtag (`tr-TR` -> `tr`, `zh_Hans_CN` -> `zh`).
fn primary_subtag(tag: &str) -> &str {
    tag.split(|c| c == '-' || c == '_').next().unwrap_or("")
}

/// Human-readable English name for a language code embedded in a prompt.
///
/// Prompts read `Language: Turkish (tr)` instead of an opaque `tr`. Unknown
/// codes fall back to the code itself, so the label is never empty.
pub fn language_name(language: &str) -> &str {
    let tag = language.trim();
    if tag.is_empty() {
        return tag;
    }
    let lower = tag.to_ascii_lowercase();
    let exact = match lower.as_str() {
        "zh" | "zh-cn" | "zh-sg" | "zh-hans" => Some("Simplified Chinese"),
        "zh-tw" | "zh-hk" | "zh-mo" | "zh-hant" => Some("Traditional Chinese"),
        "en" | "en-us" | "en-gb" | "en-au" | "en-ca" => Some("English"),
        "tr" | "tr-tr" => Some("Turkish"),
        "ja" | "ja-jp" => Some("Japanese"),
        "ko" | "ko-kr" => Some("Korean"),
        "es" | "es-es" | "es-mx" => Some("Spanish"),
        "fr" | "fr-fr" => Some("French"),
        "de" | "de-de" => Some("German"),
        "ru" | "ru-ru" => Some("Russian"),
        "ar" | "ar-sa" => Some("Arabic"),
        _ => None,
    };
    if let Some(name) = exact {
        return name;
    }
    match primary_subtag(&lower) {
        "zh" => {
            if lower.contains("tw") || lower.contains("hk") || lower.contains("mo") || lower.contains("hant") {
                "Traditional Chinese"
            } else {
                "Simplified Chinese"
            }
        }
        "en" => "English",
        "tr" => "Turkish",
        "ja" => "Japanese",
        "ko" => "Korean",
        "es" => "Spanish",
        "fr" => "French",
        "de" => "German",
        "ru" => "Russian",
        "ar" => "Arabic",
        _ => tag,
    }
}

/// True when the requested prompt language is Turkish.
///
/// Accepts BCP-47 codes (`tr`, `tr-TR`, `tr_TR`) and display names
/// (`Turkish`, `Türkçe`), because some callers pass a name instead of a code.
pub fn is_turkish(language: &str) -> bool {
    let tag = language.trim().to_lowercase();
    tag == "tr"
        || tag.starts_with("tr-")
        || tag.starts_with("tr_")
        || tag == "turkish"
        || tag == "türkçe"
        || tag == "turkce"
}

/// Value for a `Language:` prompt line: `Turkish (tr)` for known codes, the
/// raw code otherwise. Stored data and API payloads keep the raw code.
pub fn language_label(language: &str) -> String {
    let code = language.trim();
    let name = language_name(code);
    if name == code {
        code.to_string()
    } else {
        format!("{name} ({code})")
    }
}

/// Extra output-quality rules for Turkish; empty for every other language.
///
/// The instructions stay in English (models follow English instructions most
/// reliably) but they constrain the produced Turkish text, not the analysis.
pub fn quality_rules(language: &str) -> &'static str {
    if !is_turkish(language) {
        return "";
    }
    r#"

## Turkish Output Quality (MANDATORY)
These rules apply to every Turkish word you produce here (stems, options, answers, analyses, explanations, feedback).
- Write natural, fluent, grammatically correct Turkish as used in Turkish schools and universities. Never translate word by word from another language.
- Make every question stem self-contained, unambiguous and measurable. State negations explicitly ("Aşağıdakilerden hangisi yanlıştır?"), so a "which is NOT" question cannot be misread.
- Make every option agree with the stem in person, number and case (ek), and keep options parallel in form and length. The correct option must never be the longest, the most detailed, or the only one written in a different pattern.
- Keep distractors plausible, homogeneous and mutually exclusive. No joke options; do not use "hepsi" / "hiçbiri" unless the source material supports them.
- Never leak the answer through language: no option that is the only one in another grammatical form, no option that solely repeats the stem's wording, no "genellikle" / "çoğunlukla" hedge placed only in the correct option.
- Keep established technical, scientific and medical terms in standard Turkish (TDK, Tıp Terimleri). Put the original Latin/Greek term in parentheses when it helps understanding.
- Preserve the meaning and scientific accuracy of the source. Never add facts that are not in the source document.
- Use Turkish number and date conventions in the text (3,14 / 1.250 / 12.12.2026). Never change machine-readable JSON values (ids, option letters A–H, "True"/"False") for style.
- Write analyses, explanations and feedback in Turkish, in the same language as the questions.

### Source material in another language
- If the source is English or mixed-language, translate it faithfully into Turkish instead of paraphrasing loosely.
- Keep proper nouns, cited formulas and units exactly as written; do not add or drop content; keep the document title recognizable rather than inventing a new one."#
}

/// Extra grading rules for Turkish short answers; empty for other languages.
///
/// Only affects how the model compares answers — the `correct`/`feedback` JSON
/// contract is unchanged.
pub fn grading_quality_rules(language: &str) -> &'static str {
    if !is_turkish(language) {
        return "";
    }
    r#"

## Turkish Grading Rules (MANDATORY)
- The question and the reference answer are in Turkish. Accept answers that are semantically equivalent even when Turkish suffixes or case markers differ ("osmoz" ≈ "osmozla", "İstanbul" ≈ "istanbul").
- Tolerate diacritic slips (ç/c, ğ/g, ı/i, ö/o, ş/s, ü/u) and capitalization differences only when the meaning is unaffected.
- Require the key concept, not exact wording. Keep the JSON fields exactly "correct" (boolean) and "feedback" (string), and write "feedback" in Turkish."#
}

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

/// System prompt for exam generation in a specific language.
///
/// Keeps `build_system_prompt` untouched for callers/tests that do not need the
/// language-specific output rules, and appends the Turkish quality block only
/// when Turkish is requested.
pub fn build_system_prompt_for_language(auto_chapter: bool, language: &str) -> String {
    let rules = quality_rules(language);
    let base = build_system_prompt(auto_chapter);
    if rules.is_empty() {
        base
    } else {
        format!("{base}{rules}")
    }
}

pub fn build_user_prompt(text: &str, params: &ExamParams) -> String {
    let difficulty_str = match params.difficulty {
        Difficulty::Easy => "easy questions suitable for beginners",
        Difficulty::Medium => "moderate difficulty questions requiring understanding",
        Difficulty::Hard => "challenging questions requiring deep analysis",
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

    let doc_name = match &params.source_name {
        // Multiple uploaded documents are joined with ", " by the frontend;
        // "、" is kept for data saved by older versions.
        Some(name) if name.contains(", ") || name.contains('、') => format!("\nThe documents are collectively titled: {name}\nWhen questions need to reference a specific document, use its individual title above — do NOT say \"the document\" or \"the text\".", name = name),
        Some(name) => format!("\nThe document title is: {name}\nWhen questions need to reference this document, use \"{name}\" — do NOT say \"the document\" or \"the text\".", name = name),
        None => String::new(),
    };

    let custom_note = match &params.custom_prompt {
        Some(p) if !p.trim().is_empty() => format!(
            "\n\n## Additional Instructions (user-provided, highest priority)\n{p}\n\n## Document rules still apply"
        ),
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

    format!(
        r#"{count_instruction}
Difficulty: {difficulty_str}
Language: {language}{topic_note}{chapter_note}{batch_note}{doc_name}{custom_note}

DOCUMENT CONTENT:
{text_content}
"#,
        count_instruction = count_instruction,
        difficulty_str = difficulty_str,
        language = language_label(&params.language),
        topic_note = topic_note,
        chapter_note = chapter_note,
        batch_note = batch_note,
        doc_name = doc_name,
        custom_note = custom_note,
        text_content = text_section,
    )
}

pub fn parse_questions(json_str: &str) -> Result<Vec<Question>, CoreError> {
    let payload = extract_json_payload(json_str)?;
    let value: serde_json::Value = serde_json::from_str(&payload)
        .map_err(|e| CoreError::Exam(format!("JSON parse error: {e}")))?;

    // Accept either a bare array or the common `{ "questions": [...] }` wrapper.
    let questions_value = if value.is_array() {
        value
    } else if let Some(questions) = value.get("questions") {
        if !questions.is_array() {
            return Err(CoreError::Exam(
                "AI response has no questions array".to_string(),
            ));
        }
        questions.clone()
    } else {
        return Err(CoreError::Exam(
            "AI response is neither an array nor { questions: [...] }".to_string(),
        ));
    };

    let questions: Vec<Question> = serde_json::from_value(questions_value)
        .map_err(|e| CoreError::Exam(format!("JSON parse error: {e}")))?;

    if questions.is_empty() {
        return Err(CoreError::Exam("AI returned empty questions array".to_string()));
    }

    Ok(questions)
}

/// Pull the first complete JSON array/object out of a model reply, tolerating a
/// leading sentence or a Markdown fence. Truncated or unbalanced JSON is an
/// error, never a success: brackets inside strings are ignored.
fn extract_json_payload(input: &str) -> Result<String, CoreError> {
    let trimmed = input.trim();
    let start = trimmed
        .find(['[', '{'])
        .ok_or_else(|| CoreError::Exam("AI response contains no JSON".to_string()))?;
    let slice = &trimmed[start..];

    let mut stack: Vec<char> = Vec::new();
    let mut in_string = false;
    let mut escaped = false;
    for (index, ch) in slice.char_indices() {
        if in_string {
            if escaped {
                escaped = false;
            } else if ch == '\\' {
                escaped = true;
            } else if ch == '"' {
                in_string = false;
            }
            continue;
        }
        match ch {
            '"' => in_string = true,
            '[' | '{' => stack.push(ch),
            ']' | '}' => {
                let open = stack
                    .pop()
                    .ok_or_else(|| CoreError::Exam("AI response has unbalanced JSON".to_string()))?;
                let matches = (open == '[' && ch == ']') || (open == '{' && ch == '}');
                if !matches {
                    return Err(CoreError::Exam("AI response has unbalanced JSON".to_string()));
                }
                if stack.is_empty() {
                    return Ok(slice[..index + ch.len_utf8()].to_string());
                }
            }
            _ => {}
        }
    }

    Err(CoreError::Exam(
        "AI response JSON is truncated (unclosed array or object)".to_string(),
    ))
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
    let system_prompt = build_system_prompt_for_language(params.auto_chapter, &params.language);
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
    fn language_name_maps_codes_and_passes_through_unknown() {
        for (code, name) in [
            ("zh", "Simplified Chinese"),
            ("zh-CN", "Simplified Chinese"),
            ("zh-Hans", "Simplified Chinese"),
            ("zh-TW", "Traditional Chinese"),
            ("zh-Hant", "Traditional Chinese"),
            ("en", "English"),
            ("en-US", "English"),
            ("tr", "Turkish"),
            ("tr-TR", "Turkish"),
            ("ja", "Japanese"),
            ("ko", "Korean"),
            ("es", "Spanish"),
            ("fr", "French"),
            ("de", "German"),
            ("ru", "Russian"),
            ("ar", "Arabic"),
        ] {
            assert_eq!(language_name(code), name, "code {code}");
        }
        // Unknown tags fall back to the raw code instead of an empty label.
        assert_eq!(language_name("xx-YY"), "xx-YY");
        assert_eq!(language_label("xx-YY"), "xx-YY");
        assert_eq!(language_label("tr"), "Turkish (tr)");
    }

    #[test]
    fn turkish_quality_rules_only_for_turkish() {
        for lang in ["tr", "tr-TR", "tr_TR", "Turkish", "Türkçe"] {
            assert!(is_turkish(lang), "{lang} should be detected as Turkish");
            let system = build_system_prompt_for_language(false, lang);
            assert!(system.contains("Turkish Output Quality"), "{lang}");
            assert!(system.contains("Aşağıdakilerden hangisi yanlıştır"), "{lang}");
            assert!(system.contains("Source material in another language"), "{lang}");
        }
        for lang in ["en", "en-US", "zh-CN", "zh-TW", "ar", ""] {
            assert!(!is_turkish(lang), "{lang} should not be Turkish");
            let system = build_system_prompt_for_language(false, lang);
            assert!(!system.contains("Turkish Output Quality"), "{lang}");
            assert_eq!(system, build_system_prompt(false), "{lang} must not add rules");
        }
    }

    #[test]
    fn user_prompt_shows_language_name_and_code() {
        let mut params = sample_params(None);
        params.language = "tr-TR".into();
        assert!(build_user_prompt("x", &params).contains("Language: Turkish (tr-TR)"));
        // Existing invariant: the raw code is still present for callers/tests.
        assert!(build_user_prompt("x", &sample_params(None)).contains("zh-CN"));
        // Prompt shape is unchanged apart from the label.
        let prompt = build_user_prompt("x", &params);
        assert!(prompt.contains("DOCUMENT CONTENT:"));
        assert!(prompt.contains("Difficulty:"));
    }

    const ONE_QUESTION: &str = r#"[{"id":"q1","type":"single_choice","stem":"S?","options":["A","B"],"answer":"A","analysis":""}]"#;

    #[test]
    fn parses_bare_and_fenced_question_arrays() {
        assert_eq!(parse_questions(ONE_QUESTION).unwrap().len(), 1);
        let fenced = format!("```json\n{ONE_QUESTION}\n```");
        assert_eq!(parse_questions(&fenced).unwrap().len(), 1);
    }

    #[test]
    fn tolerates_a_leading_sentence_and_trailing_text() {
        let reply = format!("Here are your questions:\n{ONE_QUESTION}\nGood luck!");
        assert_eq!(parse_questions(&reply).unwrap().len(), 1);
    }

    #[test]
    fn accepts_a_questions_wrapper_object() {
        let wrapped = format!(r#"{{"questions":{ONE_QUESTION}}}"#);
        assert_eq!(parse_questions(&wrapped).unwrap().len(), 1);
    }

    #[test]
    fn truncated_or_unbalanced_json_is_rejected() {
        let truncated = &ONE_QUESTION[..ONE_QUESTION.len() - 3];
        assert!(parse_questions(truncated).is_err());
        assert!(parse_questions(r#"[{"id":"q1","stem":"S?"}"#).is_err());
        assert!(parse_questions("no json here").is_err());
    }

    #[test]
    fn empty_question_array_is_rejected() {
        assert!(parse_questions("[]").is_err());
        assert!(parse_questions(r#"{"questions":[]}"#).is_err());
    }

    #[test]
    fn brackets_inside_strings_do_not_end_the_payload() {
        let reply = r#"[{"id":"q1","type":"single_choice","stem":"A [ bracket } brace?","options":["A","B"],"answer":"A","analysis":""}]"#;
        assert_eq!(parse_questions(reply).unwrap()[0].stem, "A [ bracket } brace?");
    }
}
