mod chat;
mod client;
mod models;
mod opencode;
mod options;
mod tool_loop;

pub use chat::{
    chat, ChatEvent, ChatMessage, ChatResult, FunctionCall, FunctionDefinition, ToolCall,
    ToolDefinition,
};
pub use client::{AIClient, ChatStreamChunk};
pub use models::ModelInfo;
pub use opencode::{
    endpoint_origin, is_opencode_endpoint, GO_BASE as OPENCODE_GO_BASE, ZEN_BASE as OPENCODE_ZEN_BASE,
};
pub use options::AIRequestOptions;
pub use tool_loop::{
    chat_tool_loop_stream, tool_definitions, ChatToolConfig, FetchToolConfig, SearchToolConfig,
};
