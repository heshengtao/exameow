use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct ModelInfo {
    pub id: String,
    #[serde(default)]
    pub object: Option<String>,
    #[serde(default)]
    pub created: Option<u64>,
    #[serde(default)]
    pub owned_by: Option<String>,
    /// Human-readable display name (OpenCode and some gateways return one).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    /// Model kind, e.g. `chat`. Used to drop image/embedding entries from the
    /// OpenCode catalog so the picker only offers chat models.
    #[serde(default, rename = "type", skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
    /// Raw pricing metadata. Only read to hide OpenCode's free-tier models,
    /// which reject every third-party client with HTTP 403.
    #[serde(default, skip_serializing)]
    pub cost: Option<serde_json::Value>,
    /// Raw capability metadata (temperature / reasoning effort support). The
    /// frontend uses it to avoid sending parameters a model rejects.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub capabilities: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ModelsResponse {
    pub data: Vec<ModelInfo>,
}
