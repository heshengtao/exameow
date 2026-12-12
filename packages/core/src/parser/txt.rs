use super::ParserError;

pub fn extract_txt(path: &str) -> Result<String, ParserError> {
    read_text_lossy(path)
}

pub(crate) fn read_text_lossy(path: &str) -> Result<String, ParserError> {
    let bytes = std::fs::read(path)?;
    read_text_from_bytes(&bytes)
}

pub(crate) fn read_text_from_bytes(bytes: &[u8]) -> Result<String, ParserError> {
    let text = if bytes.starts_with(&[0xFF, 0xFE]) {
        decode_or_reject(encoding_rs::UTF_16LE, bytes)?
    } else if bytes.starts_with(&[0xFE, 0xFF]) {
        decode_or_reject(encoding_rs::UTF_16BE, bytes)?
    } else if bytes.iter().take(8192).any(|&b| b == 0) {
        return Err(ParserError::Unsupported(
            "binary or unknown-encoding file".to_string(),
        ));
    } else {
        match std::str::from_utf8(bytes) {
            Ok(s) => s.to_string(),
            Err(_) => decode_or_reject(encoding_rs::GB18030, bytes)?,
        }
    };
    let text = text.trim_start_matches('\u{feff}').to_string();
    if text.trim().is_empty() {
        return Err(ParserError::Parse("file is empty".to_string()));
    }
    Ok(text)
}

fn decode_or_reject(
    encoding: &'static encoding_rs::Encoding,
    bytes: &[u8],
) -> Result<String, ParserError> {
    let (cow, _, had_errors) = encoding.decode(bytes);
    let replaced = cow.chars().filter(|&c| c == '\u{FFFD}').count();
    let total = cow.chars().count().max(1);
    if had_errors && replaced * 20 > total {
        return Err(ParserError::Unsupported(
            "binary or unknown-encoding file".to_string(),
        ));
    }
    Ok(cow.into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn utf8_bom_is_stripped_and_turkish_kept() {
        let mut bytes = vec![0xEF, 0xBB, 0xBF];
        bytes.extend_from_slice("İÇERİK: ışık şiddeti çok yüksek".as_bytes());
        let text = read_text_from_bytes(&bytes).unwrap();
        assert_eq!(text, "İÇERİK: ışık şiddeti çok yüksek");
        assert!(!text.starts_with('\u{feff}'));
    }

    /// Valid UTF-8 must never go through a lossy decode.
    #[test]
    fn valid_utf8_turkish_is_byte_exact() {
        let source = "ÇĞİÖŞÜ çğıöşü — Işık, İstanbul.";
        let decoded = read_text_from_bytes(source.as_bytes()).unwrap();
        assert_eq!(decoded, source);
        assert!(!decoded.contains('\u{FFFD}'));
    }

    #[test]
    fn utf16le_turkish_is_decoded_without_loss() {
        let source = "Türkçe Özet — ışık şiddeti";
        let mut bytes = vec![0xFF, 0xFE];
        for unit in source.encode_utf16() {
            bytes.extend_from_slice(&unit.to_le_bytes());
        }
        assert_eq!(read_text_from_bytes(&bytes).unwrap(), source);
    }
}
