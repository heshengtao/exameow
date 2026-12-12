pub(crate) fn clean_cell(s: &str) -> String {
    s.replace('|', "\\|")
        .replace(['\r', '\n'], " ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

pub(crate) fn rows_to_markdown(rows: &[Vec<String>]) -> String {
    let cols = rows.iter().map(|r| r.len()).max().unwrap_or(0);
    let mut out = String::new();
    for (i, row) in rows.iter().enumerate() {
        let mut cells = row.clone();
        cells.resize(cols, String::new());
        out.push_str("| ");
        out.push_str(&cells.join(" | "));
        out.push_str(" |\n");
        if i == 0 {
            out.push('|');
            out.push_str(&" --- |".repeat(cols));
            out.push('\n');
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clean_cell_keeps_turkish_letters() {
        assert_eq!(clean_cell("  Türkçe   ışık\nşiddeti "), "Türkçe ışık şiddeti");
        assert_eq!(clean_cell("İÇERİK|Özet"), "İÇERİK\\|Özet");
        // Multi-byte characters are never split by whitespace collapsing.
        assert_eq!(clean_cell("ÇĞ İÖ ŞÜ"), "ÇĞ İÖ ŞÜ");
    }

    #[test]
    fn rows_to_markdown_preserves_turkish_values() {
        let rows = vec![
            vec!["Soru".to_string(), "Tür".to_string()],
            vec!["Işık nedir?".to_string(), "Tek Doğru Seçenekli".to_string()],
        ];
        let markdown = rows_to_markdown(&rows);
        assert!(markdown.contains("| Soru | Tür |"));
        assert!(markdown.contains("| Işık nedir? | Tek Doğru Seçenekli |"));
    }
}
