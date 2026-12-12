use serde::{Deserialize, Serialize};
use std::fmt;
use unicode_normalization::UnicodeNormalization;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum QuestionType {
    SingleChoice,
    MultiChoice,
    TrueFalse,
    FillBlank,
    ShortAnswer,
}

impl fmt::Display for QuestionType {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            QuestionType::SingleChoice => write!(f, "single_choice"),
            QuestionType::MultiChoice => write!(f, "multi_choice"),
            QuestionType::TrueFalse => write!(f, "true_false"),
            QuestionType::FillBlank => write!(f, "fill_blank"),
            QuestionType::ShortAnswer => write!(f, "short_answer"),
        }
    }
}

impl QuestionType {
    pub fn to_label_cn(&self) -> &'static str {
        match self {
            QuestionType::SingleChoice => "单选题",
            QuestionType::MultiChoice => "多选题",
            QuestionType::TrueFalse => "判断题",
            QuestionType::FillBlank => "填空题",
            QuestionType::ShortAnswer => "简答题",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Difficulty {
    Easy,
    Medium,
    Hard,
}

impl fmt::Display for Difficulty {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Difficulty::Easy => write!(f, "easy"),
            Difficulty::Medium => write!(f, "medium"),
            Difficulty::Hard => write!(f, "hard"),
        }
    }
}

fn default_question_type() -> QuestionType {
    QuestionType::ShortAnswer
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Question {
    #[serde(default, deserialize_with = "deserialize_string_lenient")]
    pub id: String,
    #[serde(
        rename = "type",
        default = "default_question_type",
        deserialize_with = "deserialize_question_type"
    )]
    pub qtype: QuestionType,
    #[serde(default, deserialize_with = "deserialize_string_lenient")]
    pub stem: String,
    #[serde(default, deserialize_with = "deserialize_options")]
    pub options: Vec<String>,
    #[serde(default, deserialize_with = "deserialize_string_lenient")]
    pub answer: String,
    #[serde(default, deserialize_with = "deserialize_string_lenient")]
    pub analysis: String,
    #[serde(
        default,
        rename = "aiAnalysis",
        deserialize_with = "deserialize_optional_string",
        skip_serializing_if = "Option::is_none"
    )]
    pub ai_analysis: Option<String>,
    #[serde(
        default,
        deserialize_with = "deserialize_optional_f64",
        skip_serializing_if = "Option::is_none"
    )]
    pub score: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub subject: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[serde(deserialize_with = "deserialize_chapter")]
    pub chapter: Option<String>,
    #[serde(
        default,
        deserialize_with = "deserialize_optional_difficulty",
        skip_serializing_if = "Option::is_none"
    )]
    pub difficulty: Option<Difficulty>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub media: Option<Vec<QuestionMedia>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuestionMedia {
    #[serde(default)]
    pub id: String,
    /// "stem" or "option"
    #[serde(default = "default_media_target")]
    pub target: String,
    #[serde(default, rename = "optionIndex", skip_serializing_if = "Option::is_none")]
    pub option_index: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExamParams {
    pub question_types: Vec<QuestionType>,
    pub count: u32,
    pub difficulty: Difficulty,
    pub language: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub topic_filter: Option<String>,
    #[serde(default)]
    pub auto_chapter: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub chapter_names: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub type_counts: Option<std::collections::HashMap<String, u32>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub batch_index: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub batch_total: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub custom_prompt: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_tokens: Option<u32>,
}

fn default_media_target() -> String {
    "stem".to_string()
}

fn value_to_string(value: &serde_json::Value) -> String {
    match value {
        serde_json::Value::String(text) => text.clone(),
        serde_json::Value::Null => String::new(),
        serde_json::Value::Bool(flag) => flag.to_string(),
        serde_json::Value::Number(number) => number.to_string(),
        other => other.to_string(),
    }
}

fn deserialize_string_lenient<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> Result<String, D::Error> {
    let value = serde_json::Value::deserialize(deserializer)?;
    Ok(value_to_string(&value))
}

fn deserialize_optional_string<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<String>, D::Error> {
    let value = Option::<serde_json::Value>::deserialize(deserializer)?;
    Ok(value.and_then(|value| {
        let text = value_to_string(&value).trim().to_string();
        if text.is_empty() { None } else { Some(text) }
    }))
}

fn deserialize_chapter<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<String>, D::Error> {
    let value = Option::<serde_json::Value>::deserialize(deserializer)?;
    Ok(value.and_then(|value| {
        value
            .as_str()
            .map(str::trim)
            .filter(|text| !text.is_empty())
            .map(str::to_owned)
    }))
}

fn deserialize_optional_f64<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<f64>, D::Error> {
    let value = Option::<serde_json::Value>::deserialize(deserializer)?;
    Ok(value.and_then(|value| match value {
        serde_json::Value::Number(number) => number.as_f64(),
        serde_json::Value::String(text) => text.trim().parse::<f64>().ok(),
        _ => None,
    }))
}

fn deserialize_options<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> Result<Vec<String>, D::Error> {
    let value = Option::<serde_json::Value>::deserialize(deserializer)?;
    Ok(match value {
        Some(serde_json::Value::Array(items)) => items
            .iter()
            .map(value_to_string)
            .map(|text| text.trim().to_string())
            .collect(),
        Some(serde_json::Value::String(text)) => text
            .split(|ch| ch == '\n' || ch == ';' || ch == '|')
            .map(str::trim)
            .filter(|part| !part.is_empty())
            .map(str::to_owned)
            .collect(),
        _ => Vec::new(),
    })
}

/// Case-folding for user-visible labels (question types, difficulties).
///
/// `str::to_lowercase` is not Turkish-aware: it maps `'I'` to `'i'` (Turkish
/// needs `'ı'`) and `'İ'` to `"i\u{0307}"` (i + combining dot above), so
/// "ÇOKTAN SEÇMELİ", "Çoktan Seçmeli" and "çoktan seçmeli" would not match
/// each other. Fold the dotted/dotless pair explicitly, lowercase, then drop
/// the stray combining dot.
///
/// Because `I → ı` is wrong for every other Latin language ("MULTIPLE CHOICE"
/// would become "multıple"), label matching always tests **both** this folded
/// form and a plain `to_lowercase()` form — see [`label_haystacks`].
///
/// Input is NFC-normalised first so the decomposed `I` + U+0307 spelling (NFD
/// `İ`) folds exactly like the precomposed character, matching the TypeScript
/// `turkishLower` in `frontend/src/utils/turkish.ts`.
pub fn fold_label(text: &str) -> String {
    let composed: String = text.trim().nfc().collect();
    let mut folded = String::with_capacity(composed.len());
    for ch in composed.chars() {
        match ch {
            'I' => folded.push('ı'),
            'İ' => folded.push('i'),
            _ => folded.push(ch),
        }
    }
    folded.to_lowercase().replace('\u{0307}', "")
}

/// The two folded forms a label is matched against: Turkish-aware and plain.
fn label_haystacks(text: &str) -> [String; 2] {
    let composed: String = text.trim().nfc().collect();
    let plain = composed
        .to_lowercase()
        .replace('\u{0307}', "");
    [fold_label(text), plain]
}

fn contains_any(haystacks: &[String; 2], needles: &[&str]) -> bool {
    needles
        .iter()
        .any(|needle| haystacks.iter().any(|haystack| haystack.contains(needle)))
}

fn equals_any(haystacks: &[String; 2], values: &[&str]) -> bool {
    values
        .iter()
        .any(|value| haystacks.iter().any(|haystack| haystack == value))
}

fn deserialize_question_type<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> Result<QuestionType, D::Error> {
    let value = Option::<serde_json::Value>::deserialize(deserializer)?;
    let Some(serde_json::Value::String(text)) = value else {
        return Ok(QuestionType::ShortAnswer);
    };
    let hay = label_haystacks(&text);
    Ok(if contains_any(&hay, &["multi", "多选", "多選", "複数", "복수", "çoktan seçmeli"]) {
        QuestionType::MultiChoice
    } else if contains_any(
        &hay,
        &[
            "true",
            "false",
            "判断",
            "判斷",
            // Turkish "Doğru/Yanlış" / "Doğru Yanlış". The slash and space forms
            // are deliberate: a bare "doğru" would also match "Tek Doğru Seçenekli".
            "doğru/yanlış",
            "doğru yanlış",
        ],
    ) {
        QuestionType::TrueFalse
    } else if contains_any(&hay, &["fill", "blank", "填空", "boşluk doldurma"]) {
        QuestionType::FillBlank
    } else if contains_any(
        &hay,
        &[
            "single",
            "单选",
            "單選",
            "選択",
            "단일",
            // Turkish "Tek Doğru Seçenekli" / "Tek Seçenekli"
            "tek doğru seçenekli",
            "tek seçenekli",
        ],
    ) {
        QuestionType::SingleChoice
    } else {
        QuestionType::ShortAnswer
    })
}

fn deserialize_optional_difficulty<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<Difficulty>, D::Error> {
    let value = Option::<serde_json::Value>::deserialize(deserializer)?;
    let Some(value) = value else { return Ok(None) };
    let hay = label_haystacks(&value_to_string(&value));
    Ok(if equals_any(
        &hay,
        &[
            "easy", "简单", "簡單", "易", "簡単", "쉬움", "fácil", "facile", "leicht",
            "легко", "سهل", "kolay",
        ],
    ) {
        Some(Difficulty::Easy)
    } else if equals_any(
        &hay,
        &[
            "medium", "中等", "适中", "適中", "中", "普通", "보통", "medio", "moyen",
            "mittel", "средне", "متوسط", "orta",
        ],
    ) {
        Some(Difficulty::Medium)
    } else if equals_any(
        &hay,
        &[
            "hard", "困难", "困難", "难", "難", "難しい", "어려움", "difícil", "difficile",
            "schwer", "сложно", "صعب", "zor",
        ],
    ) {
        Some(Difficulty::Hard)
    } else {
        None
    })
}

#[cfg(test)]
mod compat_tests {
    use super::*;

    #[test]
    fn deserializes_minimal_legacy_question() {
        let question: Question = serde_json::from_str(r#"{"stem":"Q"}"#).unwrap();
        assert_eq!(question.stem, "Q");
        assert_eq!(question.qtype, QuestionType::ShortAnswer);
        assert!(question.options.is_empty());
        assert_eq!(question.answer, "");
        assert_eq!(question.analysis, "");
        assert!(question.media.is_none());
    }

    #[test]
    fn accepts_legacy_labels_and_scalar_types() {
        let question: Question = serde_json::from_str(
            r#"{"type":"单选题","subject":"Math","chapter":"Ch3","difficulty":"简单","score":"2.5","options":"A\nB"}"#,
        )
        .unwrap();
        assert_eq!(question.qtype, QuestionType::SingleChoice);
        assert_eq!(question.subject.as_deref(), Some("Math"));
        assert_eq!(question.chapter.as_deref(), Some("Ch3"));
        assert_eq!(question.difficulty, Some(Difficulty::Easy));
        assert_eq!(question.score, Some(2.5));
        assert_eq!(question.options, vec!["A", "B"]);
    }

    #[test]
    fn media_defaults_to_stem() {
        let question: Question = serde_json::from_str(r#"{"media":[{"id":"img1"}]}"#).unwrap();
        let media = question.media.unwrap();
        assert_eq!(media[0].id, "img1");
        assert_eq!(media[0].target, "stem");
    }

    fn parse(qtype: &str, difficulty: Option<&str>) -> Question {
        let mut value = serde_json::json!({ "stem": "Soru", "type": qtype });
        if let Some(difficulty) = difficulty {
            value["difficulty"] = serde_json::Value::String(difficulty.to_string());
        }
        serde_json::from_value(value).unwrap()
    }

    /// The three Turkish casings a spreadsheet can hold must all resolve.
    #[test]
    fn parses_turkish_question_type_labels_in_every_case() {
        for label in [
            "Tek Doğru Seçenekli",
            "tek doğru seçenekli",
            "TEK DOĞRU SEÇENEKLİ",
            "Tek Seçenekli",
            "TEK SEÇENEKLİ",
        ] {
            assert_eq!(parse(label, None).qtype, QuestionType::SingleChoice, "{label}");
        }

        for label in ["Çoktan Seçmeli", "çoktan seçmeli", "ÇOKTAN SEÇMELİ"] {
            assert_eq!(parse(label, None).qtype, QuestionType::MultiChoice, "{label}");
        }

        for label in ["Doğru/Yanlış", "doğru/yanlış", "DOĞRU/YANLIŞ", "Doğru Yanlış"] {
            assert_eq!(parse(label, None).qtype, QuestionType::TrueFalse, "{label}");
        }

        for label in ["Boşluk Doldurma", "boşluk doldurma", "BOŞLUK DOLDURMA"] {
            assert_eq!(parse(label, None).qtype, QuestionType::FillBlank, "{label}");
        }

        for label in ["Açık Uçlu", "açık uçlu", "AÇIK UÇLU"] {
            assert_eq!(parse(label, None).qtype, QuestionType::ShortAnswer, "{label}");
        }
    }

    #[test]
    fn parses_turkish_difficulty_labels() {
        for label in ["Kolay", "kolay", "KOLAY"] {
            assert_eq!(parse("short_answer", Some(label)).difficulty, Some(Difficulty::Easy), "{label}");
        }
        for label in ["Orta", "orta", "ORTA"] {
            assert_eq!(parse("short_answer", Some(label)).difficulty, Some(Difficulty::Medium), "{label}");
        }
        for label in ["Zor", "zor", "ZOR"] {
            assert_eq!(parse("short_answer", Some(label)).difficulty, Some(Difficulty::Hard), "{label}");
        }
    }

    /// Turkish `İ` must not degrade into "i + combining dot" and `I` must not
    /// silently become `i`; both would break the label matches above.
    #[test]
    fn turkish_label_folding_is_locale_correct() {
        assert_eq!(fold_label("İÇERİK"), "içerik");
        assert_eq!(fold_label("IŞIK"), "ışık");
        assert_eq!(fold_label("ÇOKTAN SEÇMELİ"), "çoktan seçmeli");
        assert_eq!(fold_label("  Zor  "), "zor");
        assert_eq!(fold_label("单选题"), "单选题");
        assert_eq!(fold_label("Easy"), "easy");
    }

    /// NFD spells `İ` as `I` + U+0307. That must fold like the precomposed
    /// character (i), not like a dotless `I` (ı). Mirrors the TS NFC-first fold.
    #[test]
    fn decomposed_turkish_labels_fold_like_precomposed_ones() {
        assert_eq!(fold_label("I\u{0307}STANBUL"), "istanbul");
        assert_eq!(fold_label("İSTANBUL"), "istanbul");
        let decomposed = "ÇOKTAN SEÇMELİ".replace('İ', "I\u{0307}");
        assert_eq!(parse(&decomposed, None).qtype, QuestionType::MultiChoice);
    }

    /// Folding `I → ı` is Turkish-only; every other Latin locale must still
    /// understand its upper-case labels ("MULTIPLE CHOICE" contains an I).
    #[test]
    fn uppercase_latin_labels_still_resolve() {
        let cases = [
            ("SINGLE CHOICE", QuestionType::SingleChoice),
            ("MULTIPLE CHOICE", QuestionType::MultiChoice),
            ("TRUE OR FALSE", QuestionType::TrueFalse),
            ("FILL IN THE BLANK", QuestionType::FillBlank),
            ("SHORT ANSWER", QuestionType::ShortAnswer),
        ];
        for (label, expected) in cases {
            assert_eq!(parse(label, None).qtype, expected, "{label}");
        }
        for (label, expected) in [("EASY", Difficulty::Easy), ("MEDIUM", Difficulty::Medium), ("HARD", Difficulty::Hard)] {
            assert_eq!(parse("short_answer", Some(label)).difficulty, Some(expected), "{label}");
        }
    }

    #[test]
    fn turkish_and_legacy_labels_still_round_trip_through_json() {
        let question: Question =
            serde_json::from_str(r#"{"type":"Doğru/Yanlış","stem":"Türkiye?","difficulty":"Zor"}"#)
                .unwrap();
        assert_eq!(question.qtype, QuestionType::TrueFalse);
        assert_eq!(question.difficulty, Some(Difficulty::Hard));

        // Canonical serialisation is unchanged, so old readers keep working.
        let json = serde_json::to_string(&question).unwrap();
        assert!(json.contains(r#""type":"true_false""#));
        assert!(json.contains(r#""difficulty":"hard""#));
    }
}
