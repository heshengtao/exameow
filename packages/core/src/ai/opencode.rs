//! OpenCode hosted-model API helpers.
//!
//! Zen (pay-as-you-go) and Go share one OpenAI-compatible request shape, so the
//! only provider-specific details are the extra session/User-Agent headers.

use std::sync::OnceLock;

/// OpenCode Zen ("Console" pay-as-you-go) OpenAI-compatible base URL.
pub const ZEN_BASE: &str = "https://opencode.ai/inference/openai/v1";
/// OpenCode Go subscription OpenAI-compatible base URL.
pub const GO_BASE: &str = "https://opencode.ai/inference/go/openai/v1";

pub const USER_AGENT: &str = "Exameow";

/// True for the OpenCode hosts only, never for lookalike domains.
pub fn is_opencode_endpoint(endpoint: &str) -> bool {
    let Ok(url) = reqwest::Url::parse(endpoint.trim()) else {
        return false;
    };
    match url.host_str() {
        Some(host) => {
            let host = host.to_ascii_lowercase();
            host == "opencode.ai" || host.ends_with(".opencode.ai")
        }
        None => false,
    }
}

/// Stable per-process session id. OpenCode uses it for routing and prompt-cache
/// reuse; Go requires the header on every request.
pub fn session_id() -> &'static str {
    static SESSION: OnceLock<String> = OnceLock::new();
    SESSION.get_or_init(|| format!("ses_{}", uuid::Uuid::new_v4().simple()))
}

/// `scheme://host:port` with the scheme's default port filled in. Used to stop
/// an API key from being forwarded to a different host by an endpoint override.
pub fn endpoint_origin(endpoint: &str) -> Option<String> {
    let url = reqwest::Url::parse(endpoint.trim()).ok()?;
    let host = url.host_str()?.to_ascii_lowercase();
    let port = url.port_or_known_default()?;
    Some(format!("{}://{host}:{port}", url.scheme()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_only_opencode_hosts() {
        assert!(is_opencode_endpoint(ZEN_BASE));
        assert!(is_opencode_endpoint(GO_BASE));
        assert!(is_opencode_endpoint("https://opencode.ai/zen/v1"));
        assert!(!is_opencode_endpoint("https://evilopencode.ai/v1"));
        assert!(!is_opencode_endpoint("https://opencode.ai.example.com/v1"));
        assert!(!is_opencode_endpoint("https://api.openai.com/v1"));
        assert!(!is_opencode_endpoint("not a url"));
    }

    #[test]
    fn session_id_is_stable_and_prefixed() {
        let first = session_id();
        assert!(first.starts_with("ses_"));
        assert_eq!(first, session_id());
    }

    #[test]
    fn endpoint_origin_normalizes_scheme_host_and_port() {
        assert_eq!(
            endpoint_origin("https://opencode.ai/inference/openai/v1").as_deref(),
            Some("https://opencode.ai:443")
        );
        assert_eq!(
            endpoint_origin("http://127.0.0.1:8080/v1").as_deref(),
            Some("http://127.0.0.1:8080")
        );
        assert_eq!(
            endpoint_origin("https://api.example.com/v1").as_deref(),
            endpoint_origin("https://API.example.com:443/other").as_deref()
        );
        assert_ne!(
            endpoint_origin("https://api.example.com/v1").as_deref(),
            endpoint_origin("https://evil.example.com/v1").as_deref()
        );
        assert_eq!(endpoint_origin("not a url"), None);
    }
}
