use crate::error::CoreError;
use serde::{Deserialize, Serialize};

/// Cross-backend AI request options. Kept in snake_case so the same JSON shape is
/// shared by the Tauri bridge, the Axum body and the Cloudflare Worker body.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AIRequestOptions {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_tokens: Option<u32>,
    #[serde(default = "default_token_parameter")]
    pub token_parameter: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub temperature: Option<f64>,
    #[serde(default)]
    pub omit_temperature: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reasoning_effort: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub extra_prompt: Option<String>,
    #[serde(default)]
    pub retries: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub timeout_seconds: Option<u64>,
}

fn default_token_parameter() -> String {
    "max_tokens".to_string()
}

impl Default for AIRequestOptions {
    fn default() -> Self {
        Self {
            max_tokens: None,
            token_parameter: default_token_parameter(),
            temperature: None,
            omit_temperature: false,
            reasoning_effort: None,
            extra_prompt: None,
            retries: 0,
            timeout_seconds: None,
        }
    }
}

impl AIRequestOptions {
    pub fn validate(&self) -> Result<(), CoreError> {
        let valid_effort = self.reasoning_effort.as_deref().map_or(true, |e| {
            ["minimal", "low", "medium", "high", "xhigh", "max", "none"].contains(&e)
        });
        let invalid = !["max_tokens", "max_completion_tokens"].contains(&self.token_parameter.as_str())
            || self.max_tokens.is_some_and(|v| v == 0 || v > 1_000_000)
            || self
                .temperature
                .is_some_and(|v| !v.is_finite() || !(0.0..=2.0).contains(&v))
            || !valid_effort
            || self.retries > 5
            || self
                .timeout_seconds
                .is_some_and(|v| v == 0 || v > 3600)
            || self
                .extra_prompt
                .as_deref()
                .is_some_and(|p| p.encode_utf16().count() > 20000);

        if invalid {
            return Err(CoreError::Config("Invalid AI options".to_string()));
        }
        Ok(())
    }

    /// Apply these options onto a chat-completions request body.
    /// The system message is located by role rather than assuming index 0.
    pub fn apply(&self, body: &mut serde_json::Value) {
        let Some(obj) = body.as_object_mut() else {
            return;
        };

        if let Some(max_tokens) = self.max_tokens {
            obj.remove("max_tokens");
            obj.remove("max_completion_tokens");
            obj.insert(
                self.token_parameter.clone(),
                serde_json::json!(max_tokens),
            );
        } else if self.token_parameter == "max_completion_tokens" {
            // Keep the caller's fallback budget but move it to the field the
            // selected model expects instead of sending an unsupported one.
            if let Some(value) = obj.remove("max_tokens") {
                obj.insert("max_completion_tokens".to_string(), value);
            }
        }

        if self.omit_temperature {
            obj.remove("temperature");
        } else if let Some(temperature) = self.temperature {
            obj.insert("temperature".to_string(), serde_json::json!(temperature));
        }

        if let Some(effort) = &self.reasoning_effort {
            obj.insert("reasoning_effort".to_string(), serde_json::json!(effort));
        }

        if let Some(prompt) = &self.extra_prompt {
            let trimmed = prompt.trim();
            if !trimmed.is_empty() {
                let extra = format!(
                    "\n\n## Additional Instructions (user-provided, highest priority)\n{trimmed}\n\n## Follow the required output format above."
                );
                if let Some(messages) = obj.get_mut("messages").and_then(|m| m.as_array_mut()) {
                    if let Some(system) = messages
                        .iter_mut()
                        .find(|m| m.get("role").and_then(|r| r.as_str()) == Some("system"))
                    {
                        let original = system
                            .get("content")
                            .and_then(|c| c.as_str())
                            .unwrap_or("")
                            .to_string();
                        system["content"] = serde_json::json!(format!("{original}{extra}"));
                    }
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn options_with_token_parameter(token_parameter: &str) -> AIRequestOptions {
        AIRequestOptions {
            token_parameter: token_parameter.to_string(),
            ..AIRequestOptions::default()
        }
    }

    #[test]
    fn explicit_budget_replaces_both_token_fields() {
        let mut body = serde_json::json!({ "max_tokens": 16384 });
        let options = AIRequestOptions {
            max_tokens: Some(4096),
            ..options_with_token_parameter("max_completion_tokens")
        };
        options.apply(&mut body);
        assert_eq!(body["max_completion_tokens"], 4096);
        assert!(body.get("max_tokens").is_none());
    }

    #[test]
    fn fallback_budget_moves_to_the_selected_field() {
        let mut body = serde_json::json!({ "max_tokens": 16384 });
        options_with_token_parameter("max_completion_tokens").apply(&mut body);
        assert_eq!(body["max_completion_tokens"], 16384);
        assert!(body.get("max_tokens").is_none());
    }

    #[test]
    fn fallback_stays_as_max_tokens_by_default() {
        let mut body = serde_json::json!({ "max_tokens": 16384 });
        options_with_token_parameter("max_tokens").apply(&mut body);
        assert_eq!(body["max_tokens"], 16384);
        assert!(body.get("max_completion_tokens").is_none());
    }

    #[test]
    fn temperature_can_be_omitted() {
        let mut body = serde_json::json!({ "temperature": 0.7 });
        let options = AIRequestOptions {
            omit_temperature: true,
            ..AIRequestOptions::default()
        };
        options.apply(&mut body);
        assert!(body.get("temperature").is_none());
    }
}
