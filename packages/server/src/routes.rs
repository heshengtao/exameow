use axum::{
    body::{Body, Bytes},
    extract::{Multipart, Query, State},
    http::{header, StatusCode},
    response::Response,
    Json,
};
use exameow_core::ai::{chat_tool_loop_stream, endpoint_origin, tool_definitions, AIClient, AIRequestOptions, ChatEvent, ChatMessage, ChatToolConfig, ModelInfo};
use futures_util::StreamExt;
use exameow_core::config::{AIConfigData, ConfigStore};
use exameow_core::exam::{
    answer_question, explain_question, generate_exam, judge_answer, AnswerResult, ExamParams, ExplainResult, JudgeResult, Question,
};
use exameow_core::parser::parse_file;
use exameow_core::fetch::{fetch_pages, FetchResponse};
use exameow_core::search::{search_web, SearchResponse, SearchResult};
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::sync::{Arc, Mutex};

pub struct AppState {
    pub config_store: ConfigStore,
    pub relay: crate::relay::RelayState,
    pub admin_token: Mutex<String>,
}

#[derive(Deserialize)]
pub struct ModelsQuery {
    pub endpoint: Option<String>,
    pub api_key: Option<String>,
}

#[derive(Serialize)]
pub struct GenerateResult {
    pub questions: Vec<Question>,
}

#[derive(Deserialize)]
pub struct ExportQuery {
    pub questions: String,
    /// 导出语言;缺省回落到中文(兼容旧客户端)
    pub locale: Option<String>,
}

/// `/api/export/xlsx` 请求体:旧客户端直接发题目数组,新客户端发 `{questions, locale}`
#[derive(Deserialize)]
#[serde(untagged)]
pub enum ExportXlsxPayload {
    Plain(Vec<Question>),
    WithLocale {
        questions: Vec<Question>,
        locale: Option<String>,
    },
}

fn ai_endpoint() -> String { std::env::var("AI_ENDPOINT").unwrap_or_default() }
fn ai_api_key() -> String { std::env::var("AI_API_KEY").unwrap_or_default() }
fn ai_model() -> String { std::env::var("AI_MODEL").unwrap_or_default() }

/// Resolve the endpoint/key pair for one request.
///
/// A caller-supplied endpoint must come with its own key: falling back to
/// `AI_API_KEY` here would forward the server's stored key to an arbitrary
/// host. The env pair is only used when the request has no endpoint.
fn resolve_ai(
    endpoint: Option<String>,
    api_key: Option<String>,
) -> Result<(String, String), (StatusCode, String)> {
    let endpoint = endpoint.unwrap_or_default();
    let api_key = api_key.unwrap_or_default();
    let endpoint = endpoint.trim();
    let api_key = api_key.trim();

    if endpoint.is_empty() {
        let env_endpoint = ai_endpoint();
        let key = if api_key.is_empty() {
            ai_api_key()
        } else {
            api_key.to_string()
        };
        if env_endpoint.is_empty() || key.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                "No AI config (set AI_ENDPOINT/AI_API_KEY env vars)".to_string(),
            ));
        }
        return Ok((env_endpoint, key));
    }

    if api_key.is_empty() {
        // A custom request may reuse the server key only for the exact same
        // origin it was configured for, never for another host.
        let env_endpoint = ai_endpoint();
        let env_key = ai_api_key();
        let same_origin = endpoint_origin(endpoint).is_some()
            && endpoint_origin(endpoint) == endpoint_origin(&env_endpoint);
        if same_origin && !env_key.is_empty() {
            return Ok((endpoint.to_string(), env_key));
        }
        return Err((
            StatusCode::BAD_REQUEST,
            "An API key is required when a custom endpoint is used".to_string(),
        ));
    }
    Ok((endpoint.to_string(), api_key.to_string()))
}

pub async fn get_models(
    Query(params): Query<ModelsQuery>,
) -> Result<Json<Vec<ModelInfo>>, (StatusCode, String)> {
    fetch_models(params.endpoint, params.api_key).await
}

/// POST variant used by the web UI so the API key never appears in a URL or
/// access log. The GET route stays for older clients.
pub async fn get_models_post(
    Json(params): Json<ModelsQuery>,
) -> Result<Json<Vec<ModelInfo>>, (StatusCode, String)> {
    fetch_models(params.endpoint, params.api_key).await
}

async fn fetch_models(
    endpoint: Option<String>,
    api_key: Option<String>,
) -> Result<Json<Vec<ModelInfo>>, (StatusCode, String)> {
    let (endpoint, api_key) = resolve_ai(endpoint, api_key)?;

    let client = AIClient::new(&endpoint, &api_key);
    let models = client
        .fetch_models()
        .await
        .map_err(|e| (StatusCode::BAD_GATEWAY, format!("AI error: {e}")))?;
    Ok(Json(models))
}

pub async fn generate_exam_handler(
    State(_state): State<Arc<AppState>>,
    mut multipart: Multipart,
) -> Result<Json<GenerateResult>, (StatusCode, String)> {
    let mut file_data: Option<Vec<u8>> = None;
    let mut file_name = String::new();
    let mut params_json = String::new();
    let mut endpoint = String::new();
    let mut api_key = String::new();
    let mut model = String::new();
    let mut options_json = String::new();

    while let Ok(Some(field)) = multipart.next_field().await {
        let name = field.name().unwrap_or("").to_string();
        match name.as_str() {
            "file" => {
                file_name = field.file_name().unwrap_or("unknown").to_string();
                file_data = Some(
                    field
                        .bytes()
                        .await
                        .map_err(|e| (StatusCode::BAD_REQUEST, e.to_string()))?
                        .to_vec(),
                );
            }
            "params" => {
                params_json = field
                    .text()
                    .await
                    .map_err(|e| (StatusCode::BAD_REQUEST, e.to_string()))?
            }
            "endpoint" => {
                endpoint = field
                    .text()
                    .await
                    .map_err(|e| (StatusCode::BAD_REQUEST, e.to_string()))?
            }
            "api_key" => {
                api_key = field
                    .text()
                    .await
                    .map_err(|e| (StatusCode::BAD_REQUEST, e.to_string()))?
            }
            "model" => {
                model = field
                    .text()
                    .await
                    .map_err(|e| (StatusCode::BAD_REQUEST, e.to_string()))?
            }
            "options" => {
                options_json = field
                    .text()
                    .await
                    .map_err(|e| (StatusCode::BAD_REQUEST, e.to_string()))?
            }
            _ => {}
        }
    }

    let (endpoint, api_key) = resolve_ai(Some(endpoint), Some(api_key))?;
    let model = if model.is_empty() { ai_model() } else { model };

    if endpoint.is_empty() || api_key.is_empty() {
        return Err((StatusCode::BAD_REQUEST, "No AI config (set AI_ENDPOINT/AI_API_KEY env vars)".to_string()));
    }

    let params: ExamParams = serde_json::from_str(&params_json)
        .map_err(|e| (StatusCode::BAD_REQUEST, format!("Invalid params: {e}")))?;

    let text = match params.text.as_deref() {
        Some(t) if !t.trim().is_empty() => t.to_string(),
        _ => {
            let file_data =
                file_data.ok_or((StatusCode::BAD_REQUEST, "No file uploaded".to_string()))?;

            let ext = file_name.rsplit_once('.').map(|(_, e)| e).unwrap_or("txt");
            let mut temp_file = tempfile::Builder::new()
                .suffix(&format!(".{ext}"))
                .tempfile()
                .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
            temp_file
                .write_all(&file_data)
                .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

            let (_, temp_path) = temp_file
                .keep()
                .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
            let temp_path_str = temp_path.to_string_lossy().to_string();

            let parsed = parse_file(&temp_path_str)
                .map_err(|e| (StatusCode::BAD_REQUEST, format!("Parse error: {e}")))?;

            let _ = std::fs::remove_file(&temp_path_str);
            parsed
        }
    };

    let options: Option<AIRequestOptions> = if options_json.trim().is_empty() {
        None
    } else {
        serde_json::from_str(&options_json)
            .map_err(|e| (StatusCode::BAD_REQUEST, format!("Invalid options: {e}")))?
    };

    let client = AIClient::new(&endpoint, &api_key)
        .with_options(options)
        .map_err(|e| (StatusCode::BAD_REQUEST, format!("Invalid AI options: {e}")))?;
    let questions = generate_exam(&client, &text, &params, &model)
        .await
        .map_err(|e| (StatusCode::BAD_GATEWAY, format!("AI error: {e}")))?;

    Ok(Json(GenerateResult { questions }))
}

pub async fn export_handler(
    Query(params): Query<ExportQuery>,
) -> Result<Response, (StatusCode, String)> {
    let questions: Vec<Question> = serde_json::from_str(&params.questions)
        .map_err(|e| (StatusCode::BAD_REQUEST, format!("Invalid questions JSON: {e}")))?;

    let mut buf = vec![];
    exameow_core::export::export_csv_to_writer(
        &questions,
        &mut buf,
        params.locale.as_deref().unwrap_or("zh"),
    )
    .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    Response::builder()
        .header(header::CONTENT_TYPE, "text/csv; charset=utf-8")
        .header(
            header::CONTENT_DISPOSITION,
            "attachment; filename=\"questions.csv\"",
        )
        .body(axum::body::Body::from(buf))
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))
}

pub async fn export_xlsx_handler(
    Json(payload): Json<ExportXlsxPayload>,
) -> Result<Response, (StatusCode, String)> {
    let (questions, locale) = match payload {
        ExportXlsxPayload::Plain(q) => (q, "zh".to_string()),
        ExportXlsxPayload::WithLocale { questions, locale } => {
            (questions, locale.unwrap_or_else(|| "zh".to_string()))
        }
    };

    let data = exameow_core::export::export_xlsx_to_writer(&questions, &locale)
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    Response::builder()
        .header(
            header::CONTENT_TYPE,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        .header(
            header::CONTENT_DISPOSITION,
            "attachment; filename=\"exameow_questions.xlsx\"",
        )
        .body(axum::body::Body::from(data))
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))
}

pub async fn save_config_handler(
    State(_state): State<Arc<AppState>>,
    Json(config): Json<AIConfigData>,
) -> Result<StatusCode, (StatusCode, String)> {
    _state
        .config_store
        .save(&config)
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("Save error: {e}")))?;
    Ok(StatusCode::OK)
}

pub async fn load_config_handler(
    State(_state): State<Arc<AppState>>,
) -> Result<Json<Option<AIConfigData>>, (StatusCode, String)> {
    let config = _state
        .config_store
        .load()
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, format!("Load error: {e}")))?;
    Ok(Json(config))
}

#[derive(Deserialize)]
pub struct AnswerRequest {
    pub question: String,
    pub language: Option<String>,
    pub endpoint: Option<String>,
    pub api_key: Option<String>,
    pub model: Option<String>,
    pub options: Option<AIRequestOptions>,
}

pub async fn answer_handler(
    Json(req): Json<AnswerRequest>,
) -> Result<Json<AnswerResult>, (StatusCode, String)> {
    if req.question.trim().is_empty() {
        return Err((StatusCode::BAD_REQUEST, "Question is empty".to_string()));
    }

    let (endpoint, api_key) = resolve_ai(req.endpoint, req.api_key)?;
    let model = req.model.filter(|s| !s.is_empty()).unwrap_or_else(ai_model);

    if endpoint.is_empty() || api_key.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            "No AI config (set AI_ENDPOINT/AI_API_KEY env vars)".to_string(),
        ));
    }

    let language = req.language.filter(|s| !s.is_empty()).unwrap_or_else(|| "Chinese".to_string());

    let client = AIClient::new(&endpoint, &api_key)
        .with_options(req.options)
        .map_err(|e| (StatusCode::BAD_REQUEST, format!("Invalid AI options: {e}")))?;
    let result = answer_question(&client, &req.question, &language, &model)
        .await
        .map_err(|e| (StatusCode::BAD_GATEWAY, format!("AI error: {e}")))?;
    Ok(Json(result))
}

#[derive(Deserialize)]
pub struct JudgeRequest {
    pub stem: String,
    pub reference_answer: String,
    pub analysis: Option<String>,
    pub user_answer: String,
    pub language: Option<String>,
    pub endpoint: Option<String>,
    pub api_key: Option<String>,
    pub model: Option<String>,
    pub options: Option<AIRequestOptions>,
}

pub async fn judge_handler(
    Json(req): Json<JudgeRequest>,
) -> Result<Json<JudgeResult>, (StatusCode, String)> {
    if req.user_answer.trim().is_empty() {
        return Err((StatusCode::BAD_REQUEST, "User answer is empty".to_string()));
    }

    let (endpoint, api_key) = resolve_ai(req.endpoint, req.api_key)?;
    let model = req.model.filter(|s| !s.is_empty()).unwrap_or_else(ai_model);

    if endpoint.is_empty() || api_key.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            "No AI config (set AI_ENDPOINT/AI_API_KEY env vars)".to_string(),
        ));
    }

    let language = req.language.filter(|s| !s.is_empty()).unwrap_or_else(|| "Chinese".to_string());
    let analysis = req.analysis.unwrap_or_default();

    let client = AIClient::new(&endpoint, &api_key)
        .with_options(req.options)
        .map_err(|e| (StatusCode::BAD_REQUEST, format!("Invalid AI options: {e}")))?;
    let result = judge_answer(
        &client,
        &req.stem,
        &req.reference_answer,
        &analysis,
        &req.user_answer,
        &language,
        &model,
    )
    .await
    .map_err(|e| (StatusCode::BAD_GATEWAY, format!("AI error: {e}")))?;
    Ok(Json(result))
}

#[derive(Deserialize)]
pub struct ExplainRequest {
    pub stem: String,
    pub reference_answer: String,
    pub analysis: Option<String>,
    pub language: Option<String>,
    pub endpoint: Option<String>,
    pub api_key: Option<String>,
    pub model: Option<String>,
    pub options: Option<AIRequestOptions>,
    #[serde(default)]
    pub search_results: Option<Vec<SearchResult>>,
}

pub async fn explain_handler(
    Json(req): Json<ExplainRequest>,
) -> Result<Json<ExplainResult>, (StatusCode, String)> {
    if req.stem.trim().is_empty() {
        return Err((StatusCode::BAD_REQUEST, "Question is empty".to_string()));
    }

    let (endpoint, api_key) = resolve_ai(req.endpoint, req.api_key)?;
    let model = req.model.filter(|s| !s.is_empty()).unwrap_or_else(ai_model);

    if endpoint.is_empty() || api_key.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            "No AI config (set AI_ENDPOINT/AI_API_KEY env vars)".to_string(),
        ));
    }

    let language = req.language.filter(|s| !s.is_empty()).unwrap_or_else(|| "Chinese".to_string());
    let analysis = req.analysis.unwrap_or_default();

    let client = AIClient::new(&endpoint, &api_key)
        .with_options(req.options)
        .map_err(|e| (StatusCode::BAD_REQUEST, format!("Invalid AI options: {e}")))?;
    let search_results = req.search_results.unwrap_or_default();
    let result = explain_question(
        &client,
        &req.stem,
        &req.reference_answer,
        &analysis,
        &language,
        &model,
        &search_results,
    )
    .await
    .map_err(|e| (StatusCode::BAD_GATEWAY, format!("AI error: {e}")))?;
    Ok(Json(result))
}

#[derive(Deserialize)]
pub struct SearchRequest {
    pub provider: String,
    pub api_key: String,
    pub query: String,
    pub max_results: Option<u32>,
}

pub async fn search_handler(
    Json(req): Json<SearchRequest>,
) -> Result<Json<SearchResponse>, (StatusCode, String)> {
    let result = search_web(
        &req.provider,
        &req.api_key,
        &req.query,
        req.max_results.unwrap_or(5),
    )
    .await
    .map_err(|e| (StatusCode::BAD_GATEWAY, format!("Search error: {e}")))?;
    Ok(Json(result))
}

#[derive(Deserialize)]
pub struct FetchRequest {
    pub provider: String,
    #[serde(default)]
    pub api_key: String,
    #[serde(default)]
    pub urls: Vec<String>,
    pub mode: Option<String>,
    pub max_chars: Option<u32>,
    pub limit: Option<u32>,
}

pub async fn fetch_handler(
    Json(req): Json<FetchRequest>,
) -> Result<Json<FetchResponse>, (StatusCode, String)> {
    let result = fetch_pages(
        &req.provider,
        &req.api_key,
        &req.urls,
        req.mode.as_deref().unwrap_or("extract"),
        req.max_chars.unwrap_or(4_000),
        req.limit.unwrap_or(5),
    )
    .await
    .map_err(|e| (StatusCode::BAD_GATEWAY, format!("Fetch error: {e}")))?;
    Ok(Json(result))
}

#[derive(Deserialize)]
pub struct ChatRequest {
    pub messages: Vec<ChatMessage>,
    pub endpoint: Option<String>,
    pub api_key: Option<String>,
    pub model: Option<String>,
    pub options: Option<AIRequestOptions>,
    #[serde(default)]
    pub tools: Option<Vec<String>>,
    #[serde(default)]
    pub tool_config: Option<ChatToolConfig>,
}

/// SSE framing for the normalized chat protocol. The tool loop emits its own
/// terminal `done` (or `error`) event.
fn sse_frame(event: &ChatEvent) -> Bytes {
    let payload = serde_json::to_string(event)
        .unwrap_or_else(|_| r#"{"type":"error","message":"serialize error"}"#.to_string());
    Bytes::from(format!("data: {payload}\n\n"))
}

pub async fn chat_handler(
    Json(req): Json<ChatRequest>,
) -> Result<Response, (StatusCode, String)> {
    if req.messages.is_empty() {
        return Err((StatusCode::BAD_REQUEST, "Messages are empty".to_string()));
    }

    let (endpoint, api_key) = resolve_ai(req.endpoint, req.api_key)?;
    let model = req.model.filter(|s| !s.is_empty()).unwrap_or_else(ai_model);

    if endpoint.is_empty() || api_key.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            "No AI config (set AI_ENDPOINT/AI_API_KEY env vars)".to_string(),
        ));
    }

    let client = AIClient::new(&endpoint, &api_key)
        .with_options(req.options)
        .map_err(|e| (StatusCode::BAD_REQUEST, format!("Invalid AI options: {e}")))?;
    let tool_config = req.tool_config.unwrap_or_default();
    let definitions = tool_definitions(&req.tools.unwrap_or_default(), &tool_config);
    let events = chat_tool_loop_stream(client, req.messages, model, definitions, tool_config);

    let frames = events.map(|item| match item {
        Ok(event) => Ok::<Bytes, std::convert::Infallible>(sse_frame(&event)),
        Err(e) => Ok(sse_frame(&ChatEvent::Error {
            message: e.to_string(),
        })),
    });

    Response::builder()
        .header(header::CONTENT_TYPE, "text/event-stream")
        .header(header::CACHE_CONTROL, "no-cache")
        .header("X-Accel-Buffering", "no")
        .body(Body::from_stream(frames))
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))
}

#[derive(Serialize)]
pub struct ServerConfigInfo {
    pub has_env_ai: bool,
    pub endpoint: String,
    pub model: String,
}

pub async fn server_config_info_handler() -> Json<ServerConfigInfo> {
    let endpoint = ai_endpoint();
    let api_key = ai_api_key();
    let model = ai_model();
    Json(ServerConfigInfo {
        has_env_ai: !endpoint.is_empty() && !api_key.is_empty(),
        endpoint,
        model,
    })
}
