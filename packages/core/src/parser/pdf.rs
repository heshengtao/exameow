use super::ParserError;
use lopdf::Document;
use unicode_normalization::UnicodeNormalization;

// macOS Quartz 生成的 PDF 常把汉字映射到 Kangxi 部首/CJK 兼容字符码点
//（如 ⼈⼤⽹），视觉相同但码点不同，按 NFKC 归一化回标准汉字
fn normalize_compat_chars(s: &str) -> String {
    s.chars()
        .flat_map(|c| {
            let cp = c as u32;
            if (0x2E80..=0x2EFF).contains(&cp)
                || (0x2F00..=0x2FDF).contains(&cp)
                || (0xF900..=0xFAFF).contains(&cp)
            {
                c.nfkc().collect::<Vec<char>>()
            } else {
                vec![c]
            }
        })
        .collect()
}

/// Clean one page of extracted text: trim the edges and repair CJK
/// compatibility code points. Nothing else.
///
/// This used to also re-join hyphenated line breaks ("kelime-\nsonu" →
/// "kelimesonu"). That rule cannot be made safe: the same shape is produced by
/// genuine compounds ("self-\nestem", "e-\nposta"), numeric ranges
/// ("2019-\n2020"), URLs, code and chemical names, and it only looked at
/// lowercase letters. Worse, it ran *after* the pages had been concatenated, so
/// a hyphen at the end of one page could swallow the first word of the next.
///
/// The source text is the input of record — the AI prompt and the question text
/// are built from it. A leftover hyphen is visible and harmless; a silently
/// rewritten word is a corrupt exam question. So the line breaks, and the
/// hyphens in front of them, are kept verbatim.
fn clean_page_text(raw: &str) -> String {
    normalize_compat_chars(raw.trim())
}

/// Join cleaned pages in document order, one blank line between pages.
///
/// The blank line is the only page marker the model gets; it also guarantees
/// that nothing is ever joined across a page boundary.
fn concatenate_pages(pages: &[String]) -> String {
    pages.join("\n\n")
}

pub fn extract_pdf(path: &str) -> Result<String, ParserError> {
    match extract_via_lopdf(path) {
        Ok(text) if !text.trim().is_empty() => return Ok(text),
        Ok(_) | Err(_) => {}
    }
    extract_via_pdf_extract(path).map(|t| normalize_compat_chars(&t))
}

fn extract_via_lopdf(path: &str) -> Result<String, ParserError> {
    let doc = Document::load(path)
        .map_err(|e| ParserError::Parse(format!("pdf load error: {e}")))?;

    let mut texts = Vec::new();
    let total = doc.get_pages().len();

    for page_num in 1..=total as u32 {
        match doc.extract_text(&[page_num]) {
            Ok(text) => {
                let cleaned = clean_page_text(&text);
                if !cleaned.is_empty() {
                    texts.push(cleaned);
                }
            }
            Err(e) => {
                eprintln!("[Exameow] lopdf page {}/{} failed: {e}", page_num, total);
            }
        }
    }

    let result = concatenate_pages(&texts);
    if result.trim().is_empty() {
        return Err(ParserError::Parse("lopdf: no extractable text".to_string()));
    }
    Ok(result)
}

fn extract_via_pdf_extract(path: &str) -> Result<String, ParserError> {
    let data = std::fs::read(path)
        .map_err(|e| ParserError::Io(e))?;
    pdf_extract::extract_text_from_mem(&data)
        .map_err(|e| ParserError::Parse(format!("pdf-extract error: {e}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    const TURKISH: &str = "ÇĞİÖŞÜ çğıöşü Işık İstanbul ııı";

    /// The CJK compatibility normalisation must never touch Turkish letters
    /// (they are outside the Kangxi/CJK ranges) and must not transliterate.
    #[test]
    fn compat_normalisation_preserves_turkish() {
        assert_eq!(normalize_compat_chars(TURKISH), TURKISH);
        // A real quote-page Turkish sample, including punctuation and digits.
        let sample = "Türkçe Özet: “Işık hızı” 300.000 km/s; ığüşöçİ.";
        assert_eq!(normalize_compat_chars(sample), sample);
    }

    /// Per-page cleaning is the only place extracted text is rewritten, and it
    /// must not rewrite line breaks. Each sample below is either a word that a
    /// PDF genuinely hyphenated at the line end or a structure marker that the
    /// removed dehyphenation rule used to corrupt.
    #[test]
    fn hyphenated_line_breaks_are_kept_verbatim() {
        let samples = [
            "kelime-\nsonu",            // Turkish word wrapped mid-word
            "self-\nestem",             // English compound wrapped mid-word
            "e-\nposta",                // Turkish compound written with a hyphen
            "2019-\n2020",              // numeric range
            "madde\n- alt madde",       // bullet list item
            "Türk-\nAlman",             // compound with a capitalised half
            "Bir başlık-\nDevam",       // heading wrapped after a hyphen
            "https://ornek.test/a-\nb", // URL split across lines
            "kod: a-1",                 // code fragment, no line break at all
            "bitti -\nsonra",           // punctuation dash with a space in front
            "2019–\n2020",              // en dash
            "ısı —\nölçüm",             // em dash
        ];
        for sample in samples {
            assert_eq!(
                clean_page_text(sample),
                sample,
                "line breaks and hyphens are source text, not formatting: {sample:?}"
            );
        }
    }

    /// Text with no hyphen at all must come back byte for byte, including
    /// paragraphs, Turkish letters and dates.
    #[test]
    fn text_without_hyphens_is_unchanged() {
        let text = "Birinci paragraf.\n\nİkinci paragraf.\nÜçüncü satır.";
        assert_eq!(clean_page_text(text), text);
        let plain = "ÇĞİÖŞÜ çğıöşü 12.12.2026";
        assert_eq!(clean_page_text(plain), plain);
    }

    /// The one rewrite that remains: Kangxi radicals and CJK compatibility
    /// ideographs become standard Han characters (macOS Quartz PDFs).
    #[test]
    fn compat_normalisation_still_repairs_cjk_radicals() {
        assert_eq!(clean_page_text("⼈⼤⽹"), "人大网");
    }

    /// A hyphen at the end of a page must never reach the first word of the
    /// next page: pages are separated by a blank line and are never merged.
    #[test]
    fn page_boundaries_are_never_joined() {
        let pages = vec![
            "Birinci sayfa: kelime-".to_string(),
            "sonu ile devam eder.".to_string(),
        ];
        let text = concatenate_pages(&pages);
        assert_eq!(text, "Birinci sayfa: kelime-\n\nsonu ile devam eder.");
        assert!(!text.contains("kelimesonu"), "pages were welded: {text:?}");
        assert!(
            !text.contains("kelime-\nsonu"),
            "page boundary must stay a blank line: {text:?}"
        );
    }

    /// Page order follows the document order of the file. Empty pages are
    /// dropped before concatenation, so no double blank line is produced.
    #[test]
    fn pages_keep_document_order() {
        let pages = vec![
            "Birinci sayfa.".to_string(),
            "İkinci sayfa.".to_string(),
            "Üçüncü sayfa.".to_string(),
        ];
        let text = concatenate_pages(&pages);
        assert_eq!(text, "Birinci sayfa.\n\nİkinci sayfa.\n\nÜçüncü sayfa.");
        let first = text.find("Birinci").unwrap();
        let second = text.find("İkinci").unwrap();
        let third = text.find("Üçüncü").unwrap();
        assert!(first < second && second < third);
    }
}
