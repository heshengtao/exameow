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

/// Join words that a PDF line break split across a hyphen ("kelime-\nsonu" →
/// "kelimesonu").
///
/// Only joins when the character before the hyphen and the first character of
/// the next line are both lowercase letters. That keeps genuine compounds whose
/// second half is capitalised ("Türk-\nAlman") intact and never touches list
/// markers or paragraphs, so paragraph structure is preserved. Over-eager
/// joining is worse than a stray hyphen: it silently corrupts the source text
/// the model is asked to read.
fn join_hyphenated_lines(text: &str) -> String {
    let lines: Vec<&str> = text
        .split('\n')
        .map(|line| line.trim_end_matches('\r'))
        .collect();
    let mut out = String::with_capacity(text.len());
    let mut i = 0;
    let mut first_line = true;

    while i < lines.len() {
        let mut current = lines[i].to_string();
        // Chain merges so "kelime-\nson-\nu" also collapses to one word.
        while i + 1 < lines.len() && ends_with_hyphen(&current) {
            let next = lines[i + 1].trim_start();
            if !next.chars().next().is_some_and(char::is_lowercase) {
                break;
            }
            current.pop(); // drop the hyphen
            current.push_str(next);
            i += 1;
        }

        if !first_line {
            out.push('\n');
        }
        out.push_str(&current);
        first_line = false;
        i += 1;
    }

    out
}

/// `true` when joining this line with the next one is even possible: it ends
/// with a hyphen that follows a lowercase letter ("kelime-", not "- madde").
fn ends_with_hyphen(line: &str) -> bool {
    let mut chars = line.chars().rev();
    let Some('-') = chars.next() else { return false };
    chars.next().is_some_and(char::is_lowercase)
}

pub fn extract_pdf(path: &str) -> Result<String, ParserError> {
    match extract_via_lopdf(path) {
        Ok(text) if !text.trim().is_empty() => {
            return Ok(join_hyphenated_lines(&normalize_compat_chars(&text)))
        }
        Ok(_) | Err(_) => {}
    }
    extract_via_pdf_extract(path).map(|t| join_hyphenated_lines(&normalize_compat_chars(&t)))
}

fn extract_via_lopdf(path: &str) -> Result<String, ParserError> {
    let doc = Document::load(path)
        .map_err(|e| ParserError::Parse(format!("pdf load error: {e}")))?;

    let mut texts = Vec::new();
    let total = doc.get_pages().len();

    for page_num in 1..=total as u32 {
        match doc.extract_text(&[page_num]) {
            Ok(text) => {
                let cleaned = text.trim().to_string();
                if !cleaned.is_empty() {
                    texts.push(cleaned);
                }
            }
            Err(e) => {
                eprintln!("[Exameow] lopdf page {}/{} failed: {e}", page_num, total);
            }
        }
    }

    let result = texts.join("\n");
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

    #[test]
    fn hyphenated_line_break_is_joined() {
        assert_eq!(join_hyphenated_lines("kelime-\nsonu"), "kelimesonu");
        assert_eq!(
            join_hyphenated_lines("Türkçe bir ke-\nlimenin devamı"),
            "Türkçe bir kelimenin devamı"
        );
        // Chains of hyphenated lines.
        assert_eq!(join_hyphenated_lines("ke-\nli-\nme"), "kelime");
    }

    #[test]
    fn uppercase_continuation_and_lists_keep_their_hyphen() {
        // Genuine compound split across lines: second half is capitalised.
        assert_eq!(join_hyphenated_lines("Türk-\nAlman"), "Türk-\nAlman");
        // List marker / dash at line start is not a hyphenated word.
        assert_eq!(join_hyphenated_lines("madde\n- alt madde"), "madde\n- alt madde");
        // A dash after a lowercase word (as a punctuation dash) is kept.
        assert_eq!(join_hyphenated_lines("bitti -\nsonra"), "bitti -\nsonra");
    }

    #[test]
    fn paragraphs_are_not_merged() {
        let text = "Birinci paragraf.\n\nİkinci paragraf.\nÜçüncü satır.";
        assert_eq!(join_hyphenated_lines(text), text);
        // Trailing hyphen at end of document is preserved verbatim.
        assert_eq!(join_hyphenated_lines("kelime-"), "kelime-");
    }
}
