use crate::error::CoreError;
use crate::exam::Question;
use csv::WriterBuilder;
use std::io::Write;

use super::labels::{difficulty_index, difficulty_label, labels_for, type_index, type_label};

/// UTF-8 byte-order mark.
///
/// Excel (and most spreadsheet apps) decode a CSV without a BOM using the
/// system ANSI codepage, which turns Turkish/CJK/Russian text into mojibake.
/// The BOM is written for every locale; both importer sides strip it (Rust
/// `parser::txt` trims U+FEFF, the frontend `importParser` strips it too).
pub const UTF8_BOM: &[u8] = &[0xEF, 0xBB, 0xBF];

pub fn export_csv(questions: &[Question], path: &str, locale: &str) -> Result<(), CoreError> {
    let file = std::fs::File::create(path)
        .map_err(|e| CoreError::Export(format!("cannot create CSV file: {e}")))?;

    export_csv_to_writer(questions, file, locale)
}

pub fn export_csv_to_writer<W: Write>(
    questions: &[Question],
    mut writer: W,
    locale: &str,
) -> Result<(), CoreError> {
    writer
        .write_all(UTF8_BOM)
        .map_err(|e| CoreError::Export(format!("write error: {e}")))?;

    let mut wtr = WriterBuilder::new()
        .from_writer(writer);

    write_csv_records(questions, &mut wtr, locale)?;

    Ok(())
}

fn write_csv_records<W: Write>(
    questions: &[Question],
    wtr: &mut csv::Writer<W>,
    locale: &str,
) -> Result<(), CoreError> {
    let labels = labels_for(locale);

    wtr.write_record(labels.header_row())
        .map_err(|e| CoreError::Export(format!("write error: {e}")))?;

    for q in questions {
        let qtype_str = q.qtype.to_string();
        let qtype = type_label(&labels, type_index(&qtype_str));
        let difficulty = q
            .difficulty
            .as_ref()
            .map(|d| difficulty_label(&labels, difficulty_index(&d.to_string())))
            .unwrap_or_default();

        let mut row: Vec<String> = vec![
            q.stem.clone(),
            qtype.to_string(),
        ];
        for i in 0..8 {
            row.push(q.options.get(i).cloned().unwrap_or_default());
        }
        row.push(q.answer.clone());
        row.push(q.analysis.clone());
        row.push(q.subject.clone().unwrap_or_default());
        row.push(q.chapter.clone().unwrap_or_default());
        row.push(difficulty.to_string());

        wtr.write_record(&row)
            .map_err(|e| CoreError::Export(format!("write error: {e}")))?;
    }

    wtr.flush()
        .map_err(|e| CoreError::Export(format!("flush error: {e}")))?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::exam::{Question, QuestionType};

    fn turkish_question() -> Question {
        Question {
            id: "q1".to_string(),
            qtype: QuestionType::SingleChoice,
            stem: "Işık hızı nedir? ÇĞİÖŞÜ".to_string(),
            options: vec!["Çok hızlı".to_string(), "Yavaş".to_string()],
            answer: "A".to_string(),
            analysis: "Açıklama: ışık saniyede 300.000 km yol alır.".to_string(),
            ai_analysis: None,
            score: None,
            subject: Some("Fizik".to_string()),
            chapter: Some("Ünite 1".to_string()),
            difficulty: Some(crate::exam::Difficulty::Easy),
            media: None,
        }
    }

    #[test]
    fn csv_starts_with_utf8_bom_and_keeps_turkish_bytes() {
        let mut buf = Vec::new();
        export_csv_to_writer(&[turkish_question()], &mut buf, "tr").unwrap();

        assert!(buf.starts_with(UTF8_BOM), "CSV must start with EF BB BF");
        let text = String::from_utf8(buf).unwrap();
        let body = text.trim_start_matches('\u{feff}');
        assert!(body.starts_with("Soru,Tür,Seçenek A"), "header: {}", body.lines().next().unwrap_or(""));
        assert!(body.contains("Işık hızı nedir? ÇĞİÖŞÜ"));
        assert!(body.contains("Tek Doğru Seçenekli"));
        assert!(body.contains("Fizik,Ünite 1,Kolay"));
        assert_eq!(body.chars().filter(|&c| c == '\u{feff}').count(), 0);
    }
}
