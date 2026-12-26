//! Leafbind on the web: the PdfCraft Rust engine compiled to WebAssembly via `wasm-bindgen`.
//!
//! Pure in-memory byte API mirroring Android's `MobileSession` (`apps/pdfcraft-android/src/lib.rs`)
//! with no OS filesystem dependency, plus browser-friendly hooks for:
//! - real wall-clock time & timezone (`Session::with_wall_clock`)
//! - in-memory OCR model loading (`Ocr::load_bytes`)
//! - external signing callback (`PrivateKey::external`) for Web Crypto RSA `.p12`/`.pfx` signing
//! - full create, combine, extract, split, compress, export (Office/image/text), scan & edit tools.
#![forbid(unsafe_code)]
#![deny(clippy::unwrap_used, clippy::expect_used, clippy::panic, clippy::unimplemented, clippy::todo, clippy::unreachable)]

use std::collections::HashMap;
use std::sync::Arc;

use pdfcraft_annot::{
    AttachIcon, FillMark, LineEnding, Markup, NewAnnotation, NoteIcon, ReviewState, Shape, Style, rect_quad,
};
use pdfcraft_engine::camera::{find_document_in_photo, warp};
use pdfcraft_engine::camera_clean::{Look, Pixels as CleanPixels, apply as apply_clean};
use pdfcraft_engine::compare::OfficeFormat;
use pdfcraft_engine::export::{Exporter, ImageFormat};
use pdfcraft_engine::ocr::{Ocr, OcrSettings};
use pdfcraft_engine::{BoxSpec, Changes, DocId, Document, Edit, PageBox, Printing, Protection, Session, SignOptions};
use pdfcraft_forms::FieldValue;
use pdfcraft_render::{OpenError, PageInfo as RenderPageInfo, PageRenderer, PageText, RenderConfig, RenderRequest, RequestKind, Tile};
use pdfcraft_sign::pdf::{Appearance, AppearanceLabels};
use pdfcraft_sign::{PublicKey, SignError, pkcs12};
use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

const RENDERERS_PER_DOC: usize = 3;
const MAX_ID_FILE: usize = 1 << 20;

fn js_err(msg: impl Into<String>) -> JsValue {
    JsValue::from_str(&msg.into())
}

fn to_js_json<T: Serialize>(value: &T) -> Result<String, JsValue> {
    serde_json::to_string(value).map_err(|e| js_err(format!("JSON encode failed: {e}")))
}

fn js_now_secs() -> i64 {
    (js_sys::Date::now() / 1000.0) as i64
}

fn js_utc_offset_secs() -> i64 {
    // JS getTimezoneOffset() returns minutes WEST of UTC; engine expects seconds EAST of UTC.
    let date = js_sys::Date::new_0();
    -(date.get_timezone_offset() as i64) * 60
}

#[derive(Serialize)]
struct PageInfoDto {
    width: f32,
    height: f32,
    label: String,
    rotation: u16,
}

#[derive(Serialize)]
struct DocumentInfoDto {
    id: u64,
    name: String,
    pages: Vec<PageInfoDto>,
    title: Option<String>,
    author: Option<String>,
    subject: Option<String>,
    keywords: Option<String>,
    creator: Option<String>,
    producer: Option<String>,
    created: Option<String>,
    modified: Option<String>,
    pdf_version: String,
    file_size: u64,
    encrypted: bool,
    tagged: bool,
    read_only_reason: Option<String>,
    allows_printing: bool,
    allows_copying: bool,
    allows_annotation: bool,
    allows_form_filling: bool,
    allows_assembly: bool,
    dirty: bool,
    undo: Option<String>,
    redo: Option<String>,
    fields: u32,
    has_outline: bool,
    attachments: u32,
    signed: bool,
    comments_hidden: bool,
    generation: u64,
}

#[derive(Serialize)]
struct OutlineEntryDto {
    title: String,
    level: u32,
    page: Option<u32>,
    children: u32,
}

#[derive(Serialize)]
struct TextRangeDto {
    page: u32,
    start: u32,
    end: u32,
}

#[derive(Serialize)]
struct ReadingBlockDto {
    text: String,
    range: TextRangeDto,
    glyph_of_char: Vec<u32>,
}

#[derive(Serialize)]
struct SearchHitDto {
    range: TextRangeDto,
    rects: Vec<f32>,
    context: String,
}

#[derive(Serialize)]
struct LinkInfoDto {
    rect: Vec<f32>,
    uri: Option<String>,
    page: Option<u32>,
    top: Option<f32>,
}

#[derive(Serialize)]
struct CommentInfoDto {
    page: u32,
    index: u32,
    subtype: String,
    kind: String,
    author: Option<String>,
    contents: Option<String>,
    modified: Option<String>,
    rect: Vec<f32>,
    color: Option<u32>,
    name: Option<String>,
    reply_to: Option<String>,
    state: Option<String>,
    locked: bool,
    fill_sign: bool,
    opacity: f32,
    width: Option<f32>,
}

#[derive(Serialize)]
struct WidgetInfoDto {
    field: String,
    kind: String,
    page: u32,
    rect: Vec<f32>,
    export: Option<String>,
    on: bool,
    value: Option<String>,
    options: Vec<String>,
    read_only: bool,
    multiline: bool,
    password: bool,
    max_length: Option<u32>,
    editable: bool,
    multi_select: bool,
}

#[derive(Serialize)]
struct AttachmentInfoDto {
    name: String,
    description: Option<String>,
    size: Option<u64>,
    on_page: bool,
}

#[derive(Serialize)]
struct DigitalIdInfoDto {
    name: String,
    issuer: String,
    email: Option<String>,
    valid_from: i64,
    valid_to: i64,
    self_signed: bool,
    sha256: String,
    algorithm: String,
    requires_external_signer: bool,
    problem: Option<String>,
}

/// Sign options passed from TypeScript.
#[derive(Deserialize)]
struct SignOptsInput {
    field: Option<String>,
    page: usize,
    rect: Option<[f64; 4]>,
    reason: Option<String>,
    location: Option<String>,
    contact: Option<String>,
    certify: Option<u8>,
}

/// Rendered image returned across the WASM boundary without extra base64 overhead.
#[wasm_bindgen]
pub struct WebRenderedImage {
    width: u32,
    height: u32,
    rgba: Vec<u8>,
}

#[wasm_bindgen]
impl WebRenderedImage {
    #[wasm_bindgen(getter)]
    pub fn width(&self) -> u32 {
        self.width
    }

    #[wasm_bindgen(getter)]
    pub fn height(&self) -> u32 {
        self.height
    }

    pub fn rgba(&self) -> Vec<u8> {
        self.rgba.clone()
    }
}

struct TextCache {
    bytes: Arc<Vec<u8>>,
    renderer: PageRenderer,
    pages: Vec<Option<Arc<PageText>>>,
}

/// Headless Leafbind engine session compiled to WebAssembly.
#[wasm_bindgen]
pub struct LeafbindWebSession {
    session: Session,
    renderers: HashMap<u64, (Arc<Vec<u8>>, Vec<PageRenderer>)>,
    texts: HashMap<u64, TextCache>,
    ocr: Option<Arc<Ocr>>,
}

#[wasm_bindgen]
pub fn engine_version() -> String {
    env!("CARGO_PKG_VERSION").into()
}

/// Generate a thumbnail directly from PDF bytes without adding the file to the open session.
#[wasm_bindgen]
pub fn file_thumbnail(bytes: &[u8], max_side: u32) -> Result<WebRenderedImage, JsValue> {
    let mut r = PageRenderer::new(Arc::new(bytes.to_vec()), RenderConfig::default());
    if r.page_count() == 0 {
        return Err(js_err("the file has no pages"));
    }
    let probe = r.render(RenderRequest { page: 0, kind: RequestKind::Pixels, tile: None, scale: 0.05, tag: 0, preview: true });
    if let Some(e) = probe.error {
        return Err(js_err(e));
    }
    let (w, h) = (probe.width.max(1) as f32 / 0.05, probe.height.max(1) as f32 / 0.05);
    let scale = (max_side.clamp(16, 2048) as f32 / w.max(h)).max(0.01);
    let out = r.render(RenderRequest { page: 0, kind: RequestKind::Pixels, tile: None, scale, tag: 0, preview: true });
    if let Some(e) = out.error {
        return Err(js_err(e));
    }
    Ok(WebRenderedImage { width: out.width, height: out.height, rgba: out.rgba.to_vec() })
}

/// Inspect a `.p12` / `.pfx` digital ID file entirely in memory.
#[wasm_bindgen]
pub fn digital_id_info(bytes: &[u8], password: &str) -> Result<String, JsValue> {
    if bytes.len() > MAX_ID_FILE {
        return Err(js_err("this is not a digital ID file (it is too large)"));
    }
    let id = pkcs12::open(bytes, password).map_err(|e| match e {
        SignError::WrongPassword => js_err("WRONG_PASSWORD"),
        e => js_err(e.to_string()),
    })?;
    let c = &id.certificate;
    let is_rsa = matches!(id.key.public_key(), PublicKey::Rsa { .. });
    let dto = DigitalIdInfoDto {
        name: c.display_name(),
        issuer: c.issuer.display(),
        email: c.subject.email().map(str::to_string),
        valid_from: c.not_before.unix(),
        valid_to: c.not_after.unix(),
        self_signed: c.is_self_signed(),
        sha256: c.fingerprint(),
        algorithm: id.key.public_key().describe(),
        requires_external_signer: is_rsa,
        problem: c.signing_problem().map(|d| d.message),
    };
    to_js_json(&dto)
}

/// Detect document corners in a camera/photo image (`[x0,y0, x1,y1, x2,y2, x3,y3]` normalized 0..1).
#[wasm_bindgen]
pub fn detect_scan_corners(bytes: &[u8]) -> Option<Vec<f64>> {
    let quad = find_document_in_photo(bytes)?;
    Some(quad.iter().flat_map(|p| [p[0], p[1]]).collect())
}

/// Apply scan look filter (`original`, `colour`/`color`, `greyscale`/`gray`, `bw`) to an RGB buffer for live preview.
#[wasm_bindgen]
pub fn preview_scan_look(rgb: &[u8], width: u32, height: u32, look: &str, level: u8) -> Result<Vec<u8>, JsValue> {
    let normalized = match look {
        "color" | "auto" => "colour",
        "gray" => "greyscale",
        other => other,
    };
    let chosen = Look::from_name(normalized).unwrap_or(Look::Colour);
    match apply_clean(rgb, width, height, chosen, level) {
        Some(CleanPixels::Rgb(data)) => Ok(data),
        Some(CleanPixels::Grey(data)) => Ok(data.into_iter().flat_map(|g| [g, g, g]).collect()),
        None => Err(js_err("could not process scan preview")),
    }
}

/// Perspective-warp a scan RGBA frame to a rectangle using normalized corner coordinates.
#[wasm_bindgen]
pub fn warp_scan_frame(rgba: &[u8], width: u32, height: u32, corners: &[f64]) -> Result<WebRenderedImage, JsValue> {
    if corners.len() != 8 {
        return Err(js_err("expected 8 corner coordinates"));
    }
    let (wf, hf) = (width as f64, height as f64);
    let quad = [
        [corners[0] * wf, corners[1] * hf],
        [corners[2] * wf, corners[3] * hf],
        [corners[4] * wf, corners[5] * hf],
        [corners[6] * wf, corners[7] * hf],
    ];
    let w = warp(rgba, width, height, quad).map_err(js_err)?;
    let rgba = w.rgb.chunks_exact(3).flat_map(|p| [p[0], p[1], p[2], 255]).collect();
    Ok(WebRenderedImage { width: w.width, height: w.height, rgba })
}

#[wasm_bindgen]
impl LeafbindWebSession {
    #[wasm_bindgen(constructor)]
    pub fn new() -> LeafbindWebSession {
        let session = Session::new().with_wall_clock(js_now_secs, js_utc_offset_secs);
        LeafbindWebSession { session, renderers: HashMap::new(), texts: HashMap::new(), ocr: None }
    }

    pub fn open(&mut self, name: &str, bytes: &[u8], password: Option<String>) -> Result<String, JsValue> {
        let id = self
            .session
            .open(name.to_string(), None, Arc::new(bytes.to_vec()), password.as_deref())
            .map_err(|e| match e {
                OpenError::NeedsPassword => js_err("NEEDS_PASSWORD"),
                OpenError::WrongPassword => js_err("WRONG_PASSWORD"),
                other => js_err(other.to_string()),
            })?;
        self.document(id.0)
    }

    pub fn close(&mut self, doc: u64) {
        self.session.close(DocId(doc));
        self.renderers.remove(&doc);
        self.texts.remove(&doc);
    }

    pub fn documents(&self) -> Vec<u64> {
        self.session.docs().iter().map(|d| d.id.0).collect()
    }

    pub fn document(&self, doc: u64) -> Result<String, JsValue> {
        let d = self.get_doc(doc)?;
        to_js_json(&document_info(d))
    }

    pub fn outline(&self, doc: u64) -> Result<String, JsValue> {
        let d = self.get_doc(doc)?;
        let mut out = Vec::new();
        flatten_outline(&d.info.outline, 0, &mut out);
        to_js_json(&out)
    }

    pub fn render_page(
        &mut self,
        doc: u64,
        page: u32,
        scale: f32,
        has_tile: bool,
        tile_x: u32,
        tile_y: u32,
        tile_w: u32,
        tile_h: u32,
    ) -> Result<WebRenderedImage, JsValue> {
        if !(scale.is_finite() && scale > 0.0) {
            return Err(js_err(format!("scale must be positive, not {scale}")));
        }
        let (bytes, config, pages) = {
            let d = self.get_doc(doc)?;
            let config = RenderConfig {
                password: d.password.as_deref().map(Arc::from),
                hide_comments: d.comments_hidden(),
                hide_notes: true,
                ..RenderConfig::default()
            };
            (d.display.clone(), config, d.info.pages.len())
        };
        let index = page as usize;
        if index >= pages {
            return Err(js_err(format!("page {} out of range ({pages} pages)", index.saturating_add(1))));
        }
        let mut renderer = self.take_renderer(doc, &bytes, config);
        let tile = has_tile.then_some(Tile { x: tile_x, y: tile_y, w: tile_w, h: tile_h });
        let out = renderer.render(RenderRequest { page: index, kind: RequestKind::Pixels, tile, scale, tag: 0, preview: false });
        self.return_renderer(doc, &bytes, renderer);
        if let Some(e) = out.error {
            return Err(js_err(format!("page {} render failed: {e}", index.saturating_add(1))));
        }
        Ok(WebRenderedImage { width: out.width, height: out.height, rgba: out.rgba.to_vec() })
    }

    pub fn save_bytes(&self, doc: u64) -> Result<Vec<u8>, JsValue> {
        self.session.save_bytes(DocId(doc)).map(|b| b.as_ref().clone()).map_err(|e| js_err(e.to_string()))
    }

    pub fn save_full_bytes(&self, doc: u64) -> Result<Vec<u8>, JsValue> {
        self.session.save_full_bytes(DocId(doc)).map(|b| b.as_ref().clone()).map_err(|e| js_err(e.to_string()))
    }

    pub fn undo(&mut self, doc: u64) -> Result<String, JsValue> {
        let label = self.session.undo(DocId(doc)).map_err(|e| js_err(e.to_string()))?;
        Ok(label.to_string())
    }

    pub fn redo(&mut self, doc: u64) -> Result<String, JsValue> {
        let label = self.session.redo(DocId(doc)).map_err(|e| js_err(e.to_string()))?;
        Ok(label.to_string())
    }

    pub fn links(&self, doc: u64, page: u32) -> Result<String, JsValue> {
        let d = self.get_doc(doc)?;
        let Some(p) = d.info.pages.get(page as usize) else { return to_js_json(&Vec::<LinkInfoDto>::new()) };
        let links: Vec<LinkInfoDto> = d
            .info
            .links
            .iter()
            .filter(|l| l.page == page as usize)
            .filter_map(|l| {
                let (uri, target, top) = match &l.target {
                    pdfcraft_render::LinkTarget::Uri(u) => (Some(u.clone()), None, None),
                    pdfcraft_render::LinkTarget::Page(n, view) => {
                        let top = match view {
                            pdfcraft_render::DestView::Xyz { top: Some(t), .. } | pdfcraft_render::DestView::FitH { top: Some(t) } => {
                                d.info.pages.get(*n).map(|tp| tp.user_to_view(0.0, *t)[1])
                            }
                            _ => None,
                        };
                        (None, u32::try_from(*n).ok(), top)
                    }
                    _ => return None,
                };
                Some(LinkInfoDto { rect: view_rect(p, l.rect), uri, page: target, top })
            })
            .collect();
        to_js_json(&links)
    }

    pub fn comments(&self, doc: u64) -> Result<String, JsValue> {
        let d = self.get_doc(doc)?;
        let comments: Vec<CommentInfoDto> = d
            .info
            .annotations
            .iter()
            .filter(|a| a.subtype != "Link" && a.subtype != "Widget" && a.subtype != "Popup")
            .map(|a| CommentInfoDto {
                page: u32::try_from(a.page).unwrap_or(u32::MAX),
                index: u32::try_from(a.index).unwrap_or(u32::MAX),
                subtype: a.subtype.clone(),
                kind: pdfcraft_engine::comment_kind(a).to_string(),
                author: a.author.clone(),
                contents: a.contents.clone(),
                modified: a.modified_raw.clone().or_else(|| a.modified.clone()),
                rect: d.info.pages.get(a.page).map(|p| view_rect(p, a.rect)).unwrap_or_default(),
                color: a.color.map(rgb_u32),
                name: a.name.clone(),
                reply_to: a.in_reply_to.clone(),
                state: a.state.clone(),
                locked: a.locked,
                fill_sign: a.fill_sign,
                opacity: a.opacity,
                width: a.width,
            })
            .collect();
        to_js_json(&comments)
    }

    pub fn widgets(&self, doc: u64) -> Result<String, JsValue> {
        use pdfcraft_engine::{FormFieldKind as K, field_flags as fl};
        let d = self.get_doc(doc)?;
        let mut out = Vec::new();
        for f in d.form.iter() {
            let kind = match f.kind {
                K::Text => "text",
                K::CheckBox => "checkbox",
                K::Radio => "radio",
                K::PushButton => "button",
                K::Combo => "combo",
                K::List => "list",
                K::Signature => "signature",
            };
            for (i, w) in f.widgets.iter().enumerate() {
                if w.hidden {
                    continue;
                }
                let Some(page) = w.page else { continue };
                let Some(p) = d.info.pages.get(page) else { continue };
                let r = [w.rect[0] as f32, w.rect[1] as f32, w.rect[2] as f32, w.rect[3] as f32];
                let on = match (&w.on_state, f.value.first()) {
                    (Some(s), Some(v)) => s == v,
                    _ => false,
                };
                out.push(WidgetInfoDto {
                    field: f.name.clone(),
                    kind: kind.into(),
                    page: u32::try_from(page).unwrap_or(u32::MAX),
                    rect: view_rect(p, r),
                    export: f.export_of(i).map(str::to_string),
                    on,
                    value: f.value.first().cloned(),
                    options: f.options.iter().flat_map(|(e, l)| [e.clone(), l.clone()]).collect(),
                    read_only: f.read_only(),
                    multiline: f.has(fl::MULTILINE),
                    password: f.has(fl::PASSWORD),
                    max_length: f.max_len.and_then(|m| u32::try_from(m).ok()),
                    editable: f.has(fl::EDIT),
                    multi_select: f.has(fl::MULTI_SELECT),
                });
            }
        }
        to_js_json(&out)
    }

    pub fn attachments(&self, doc: u64) -> Result<String, JsValue> {
        let d = self.get_doc(doc)?;
        let out: Vec<AttachmentInfoDto> = d
            .info
            .attachments
            .iter()
            .map(|a| AttachmentInfoDto {
                name: a.name.clone(),
                description: a.description.clone(),
                size: a.size.map(|s| s as u64),
                on_page: matches!(a.source, pdfcraft_render::AttachmentSource::Annotation { .. }),
            })
            .collect();
        to_js_json(&out)
    }

    pub fn attachment_bytes(&self, doc: u64, index: u32) -> Result<Vec<u8>, JsValue> {
        let d = self.get_doc(doc)?;
        let att = d
            .info
            .attachments
            .get(index as usize)
            .ok_or_else(|| js_err(format!("no attachment {}", index.saturating_add(1))))?;
        pdfcraft_render::attachment_data(&d.bytes, d.password.as_deref(), att).map_err(js_err)
    }

    pub fn sound_wav_bytes(&self, doc: u64, page: u32, index: u32) -> Result<Vec<u8>, JsValue> {
        let d = self.get_doc(doc)?;
        pdfcraft_render::sound_wav(&d.bytes, d.password.as_deref(), page as usize, index as usize).map_err(js_err)
    }

    pub fn signer_certificate(&self, doc: u64, field: &str) -> Result<Vec<u8>, JsValue> {
        let d = self.get_doc(doc)?;
        Ok(d.signatures
            .iter()
            .find(|s| s.signed && s.field == field)
            .and_then(|s| s.certificate.as_ref())
            .map(|c| c.raw.clone())
            .unwrap_or_default())
    }

    pub fn release_memory(&mut self) {
        self.renderers.clear();
        self.texts.clear();
    }

    // ── Text extraction, selection, reading order & search ────────────────────────────

    pub fn word_at(&mut self, doc: u64, page: u32, x: f32, y: f32, slop: f32) -> Result<String, JsValue> {
        let text = self.page_text(doc, page)?;
        let Some(i) = text.nearest(x, y) else { return Ok("null".into()) };
        let Some(g) = text.glyphs.get(i) else { return Ok("null".into()) };
        let [x0, y0, x1, y1] = g.rect;
        let slop = if slop.is_finite() { slop.max(0.0) } else { 0.0 };
        if x < x0 - slop || x > x1 + slop || y < y0 - slop || y > y1 + slop {
            return Ok("null".into());
        }
        let range = text.word_at(i).map(|(s, e)| TextRangeDto { page, start: s as u32, end: e.saturating_add(1) as u32 });
        to_js_json(&range)
    }

    pub fn nearest_glyph(&mut self, doc: u64, page: u32, x: f32, y: f32) -> Result<i32, JsValue> {
        Ok(self.page_text(doc, page)?.nearest(x, y).and_then(|i| i32::try_from(i).ok()).unwrap_or(-1))
    }

    pub fn glyph_count(&mut self, doc: u64, page: u32) -> Result<u32, JsValue> {
        Ok(u32::try_from(self.page_text(doc, page)?.glyphs.len()).unwrap_or(u32::MAX))
    }

    pub fn text_rects(&mut self, doc: u64, page: u32, start: u32, end: u32) -> Result<Vec<f32>, JsValue> {
        let text = self.page_text(doc, page)?;
        let n = text.glyphs.len();
        let s = (start as usize).min(n);
        let e = (end as usize).clamp(s, n);
        Ok(text.line_rects(s..e).iter().flat_map(|r| r.iter().copied()).collect())
    }

    pub fn glyph_rect(&mut self, doc: u64, page: u32, index: u32) -> Result<Vec<f32>, JsValue> {
        let text = self.page_text(doc, page)?;
        Ok(text.glyphs.get(index as usize).map(|g| g.rect.to_vec()).unwrap_or_default())
    }

    pub fn text_of(&mut self, doc: u64, page: u32, start: u32, end: u32) -> Result<String, JsValue> {
        let text = self.page_text(doc, page)?;
        let n = text.glyphs.len();
        let s = (start as usize).min(n);
        let e = (end as usize).clamp(s, n);
        Ok(text.text_of(s..e))
    }

    pub fn reading_blocks(&mut self, doc: u64, page: u32) -> Result<String, JsValue> {
        let text = self.page_text(doc, page)?;
        to_js_json(&reading_blocks(&text, page))
    }

    pub fn page_plain_text(&mut self, doc: u64, page: u32) -> Result<String, JsValue> {
        Ok(self.page_text(doc, page)?.plain_text())
    }

    pub fn find_in_page(&mut self, doc: u64, page: u32, query: &str, case_sensitive: bool, whole_words: bool) -> Result<String, JsValue> {
        if query.trim().is_empty() {
            return Ok("[]".into());
        }
        let text = self.page_text(doc, page)?;
        let hits: Vec<SearchHitDto> = text
            .find_opts(query, case_sensitive, whole_words)
            .into_iter()
            .map(|r| {
                let context = text.line_at(r.start).map(|(s, e)| text.text_of(s..e.saturating_add(1))).unwrap_or_default();
                let rects = text.line_rects(r.clone()).iter().flat_map(|b| b.iter().copied()).collect();
                SearchHitDto { range: TextRangeDto { page, start: r.start as u32, end: r.end as u32 }, rects, context }
            })
            .collect();
        to_js_json(&hits)
    }

    // ── Digital signatures (.p12 / .pfx; P-256/P-384 native + RSA via Web Crypto) ─────

    pub fn sign_with_pkcs12(&self, doc: u64, p12_bytes: &[u8], password: &str, opts_json: &str) -> Result<Vec<u8>, JsValue> {
        let id = pkcs12::open(p12_bytes, password).map_err(|e| match e {
            SignError::WrongPassword => js_err("WRONG_PASSWORD"),
            e => js_err(e.to_string()),
        })?;
        let input: SignOptsInput = serde_json::from_str(opts_json).map_err(|e| js_err(e.to_string()))?;
        let opts = SignOptions {
            field: input.field,
            page: input.page,
            rect: input.rect,
            new_field_name: None,
            reason: input.reason,
            location: input.location,
            contact: input.contact,
            date: self.session.signing_date(),
            certify: input.certify,
            appearance: Appearance::default(),
            appearance_labels: AppearanceLabels::default(),
            graphic: None,
        };
        self.session.sign(DocId(doc), &id, opts).map(|b| b.as_ref().clone()).map_err(|e| js_err(e.to_string()))
    }

    // ── OCR (in-memory models fetched lazily in Web Worker & cached offline) ──────────

    pub fn load_ocr_models(&mut self, detection: &[u8], recognition: &[u8]) -> Result<(), JsValue> {
        let ocr = Ocr::load_bytes(detection, recognition).map_err(|e| js_err(e.to_string()))?;
        self.ocr = Some(Arc::new(ocr));
        Ok(())
    }

    pub fn ocr_ready(&self) -> bool {
        self.ocr.is_some()
    }

    pub fn run_ocr_page(&mut self, doc: u64, page: u32, dpi: f32) -> Result<u32, JsValue> {
        let ocr = self.ocr.clone().ok_or_else(|| js_err("OCR models are not loaded yet"))?;
        let settings = OcrSettings { dpi: dpi.clamp(72.0, 600.0), language: "en".into(), skip_text_pages: false, native_text_only: false };
        let job = self.session.ocr_job(DocId(doc), &[page as usize], settings).ok_or_else(|| js_err(format!("no open document with id {doc}")))?;
        let results = job.run(&ocr, |_, _| true);
        let words: usize = results.iter().map(|r| r.words.len()).sum();
        self.session.apply_ocr(DocId(doc), &results).map_err(|e| js_err(e.to_string()))?;
        Ok(u32::try_from(words).unwrap_or(u32::MAX))
    }

    // ── Document creation, combine, extract, compress & export ────────────────────────

    pub fn create_blank(&self, width: f64, height: f64, pages: u32) -> Result<Vec<u8>, JsValue> {
        self.session.create_blank(width, height, pages as usize).map(|b| b.as_ref().clone()).map_err(|e| js_err(e.to_string()))
    }

    pub fn create_from_text(&self, title: &str, text: &str) -> Result<Vec<u8>, JsValue> {
        self.session.create_from_text(title, text).map(|b| b.as_ref().clone()).map_err(|e| js_err(e.to_string()))
    }

    pub fn create_from_office(&self, name: &str, bytes: &[u8]) -> Result<Vec<u8>, JsValue> {
        self.session.create_from_office(name, bytes).map(|b| b.as_ref().clone()).map_err(|e| js_err(e.to_string()))
    }

    pub fn create_from_images(&self, images_json: &str) -> Result<Vec<u8>, JsValue> {
        use base64::Engine;
        let items: Vec<(String, String)> = serde_json::from_str(images_json).map_err(|e| js_err(e.to_string()))?;
        let mut decoded = Vec::with_capacity(items.len());
        for (name, b64) in items {
            let bytes = base64::engine::general_purpose::STANDARD.decode(b64).map_err(|e| js_err(e.to_string()))?;
            decoded.push((name, bytes));
        }
        self.session.create_from_images(&decoded).map(|b| b.as_ref().clone()).map_err(|e| js_err(e.to_string()))
    }

    pub fn combine_pdfs(&self, sources_json: &str) -> Result<Vec<u8>, JsValue> {
        use base64::Engine;
        let items: Vec<(String, String)> = serde_json::from_str(sources_json).map_err(|e| js_err(e.to_string()))?;
        let mut sources = Vec::with_capacity(items.len());
        for (name, b64) in items {
            let bytes = base64::engine::general_purpose::STANDARD.decode(b64).map_err(|e| js_err(e.to_string()))?;
            sources.push((name, Arc::new(bytes)));
        }
        self.session.combine(&sources).map(|b| b.as_ref().clone()).map_err(|e| js_err(e.to_string()))
    }

    pub fn extract_pages(&self, doc: u64, pages: &[u32]) -> Result<Vec<u8>, JsValue> {
        let p: Vec<usize> = pages.iter().map(|&n| n as usize).collect();
        self.session.extract(DocId(doc), &p).map(|b| b.as_ref().clone()).map_err(|e| js_err(e.to_string()))
    }

    pub fn compress(&self, doc: u64) -> Result<Vec<u8>, JsValue> {
        let (bytes, _, _) = self.session.reduced_bytes(DocId(doc)).map_err(|e| js_err(e.to_string()))?;
        Ok(bytes.as_ref().clone())
    }

    pub fn export_image(&self, doc: u64, page: u32, dpi: f64, format: &str, quality: u8) -> Result<Vec<u8>, JsValue> {
        let d = self.get_doc(doc)?;
        let fmt = match format.to_ascii_lowercase().as_str() {
            "jpeg" | "jpg" => ImageFormat::Jpeg { quality: quality.clamp(1, 100) },
            "tiff" | "tif" => ImageFormat::Tiff,
            _ => ImageFormat::Png,
        };
        Exporter::new(d).image(page as usize, dpi, fmt).map_err(js_err)
    }

    pub fn export_data(&self, doc: u64, format: &str, comments: bool, fields: bool) -> Result<Vec<u8>, JsValue> {
        let fmt = pdfcraft_engine::DataFormat::from_extension(format)
            .ok_or_else(|| js_err(format!("unsupported data export format: {format}")))?;
        self.session.export_data(DocId(doc), fmt, comments, fields).map_err(|e| js_err(e.to_string()))
    }

    pub fn export_text(&self, doc: u64) -> Result<String, JsValue> {
        let d = self.get_doc(doc)?;
        let count = d.info.pages.len();
        let all: Vec<usize> = (0..count).collect();
        Exporter::new(d).text_of(&all).map_err(js_err)
    }

    pub fn export_office(&self, doc: u64, format: &str) -> Result<Vec<u8>, JsValue> {
        let d = self.get_doc(doc)?;
        let fmt = match format.to_ascii_lowercase().as_str() {
            "docx" | "word" => OfficeFormat::Docx,
            "xlsx" | "excel" => OfficeFormat::Xlsx,
            "pptx" | "powerpoint" => OfficeFormat::Pptx,
            "rtf" => OfficeFormat::Rtf,
            "html" => OfficeFormat::Html,
            "md" | "markdown" => OfficeFormat::Markdown,
            other => return Err(js_err(format!("unsupported export format: {other}"))),
        };
        Ok(d.export_office(fmt))
    }

    // ── Edits: pages, bookmarks, comments, ink, forms, fill & sign, protection ───────

    pub fn apply_action(&mut self, doc: u64, action_json: &str) -> Result<String, JsValue> {
        let v: serde_json::Value = serde_json::from_str(action_json).map_err(|e| js_err(e.to_string()))?;
        let kind = v.get("kind").and_then(|k| k.as_str()).ok_or_else(|| js_err("missing action kind"))?;
        let edit = self.build_edit(kind, &v)?;
        self.session.apply(DocId(doc), edit).map_err(|e| js_err(e.to_string()))?;
        self.document(doc)
    }
}

impl LeafbindWebSession {
    fn get_doc(&self, doc: u64) -> Result<&Document, JsValue> {
        self.session.get(DocId(doc)).ok_or_else(|| js_err(format!("no open document with id {doc}")))
    }

    fn take_renderer(&mut self, doc: u64, bytes: &Arc<Vec<u8>>, config: RenderConfig) -> PageRenderer {
        self.renderers
            .get_mut(&doc)
            .and_then(|(b, idle)| Arc::ptr_eq(b, bytes).then(|| idle.pop()).flatten())
            .unwrap_or_else(|| PageRenderer::new(bytes.clone(), config))
    }

    fn return_renderer(&mut self, doc: u64, bytes: &Arc<Vec<u8>>, renderer: PageRenderer) {
        let entry = self.renderers.entry(doc).or_insert_with(|| (bytes.clone(), Vec::new()));
        if !Arc::ptr_eq(&entry.0, bytes) {
            *entry = (bytes.clone(), Vec::new());
        }
        if entry.1.len() < RENDERERS_PER_DOC {
            entry.1.push(renderer);
        }
    }

    fn page_text(&mut self, doc: u64, page: u32) -> Result<Arc<PageText>, JsValue> {
        let (bytes, password, pages) = {
            let d = self.get_doc(doc)?;
            (d.bytes.clone(), d.password.clone(), d.info.pages.len())
        };
        let index = page as usize;
        if index >= pages {
            return Err(js_err(format!("page {} out of range ({pages} pages)", index.saturating_add(1))));
        }
        let fresh = || TextCache {
            bytes: bytes.clone(),
            renderer: PageRenderer::new(bytes.clone(), RenderConfig { password: password.as_deref().map(Arc::from), ..RenderConfig::default() }),
            pages: vec![None; pages],
        };
        let entry = self.texts.entry(doc).or_insert_with(fresh);
        if !Arc::ptr_eq(&entry.bytes, &bytes) || entry.pages.len() != pages {
            *entry = fresh();
        }
        if let Some(Some(t)) = entry.pages.get(index) {
            return Ok(t.clone());
        }
        let out = entry.renderer.render(RenderRequest { page: index, kind: RequestKind::Text, tile: None, scale: 1.0, tag: 0, preview: false });
        let text = match (out.error, out.text) {
            (None, Some(t)) => t,
            (Some(e), _) => return Err(js_err(format!("text read failed: {e}"))),
            (None, None) => Arc::new(PageText::default()),
        };
        if let Some(slot) = entry.pages.get_mut(index) {
            *slot = Some(text.clone());
        }
        Ok(text)
    }

    fn build_edit(&self, kind: &str, v: &serde_json::Value) -> Result<Edit, JsValue> {
        let pages = |k: &str| -> Vec<usize> {
            v.get(k).and_then(|a| a.as_array()).map(|arr| arr.iter().filter_map(|x| x.as_u64().map(|n| n as usize)).collect()).unwrap_or_default()
        };
        let u = |k: &str| v.get(k).and_then(|x| x.as_u64()).unwrap_or(0) as usize;
        let s = |k: &str| v.get(k).and_then(|x| x.as_str()).unwrap_or("").to_string();
        let f = |k: &str, d: f64| v.get(k).and_then(|x| x.as_f64()).unwrap_or(d);
        let b = |k: &str, d: bool| v.get(k).and_then(|x| x.as_bool()).unwrap_or(d);
        let color = || -> [f64; 3] {
            v.get("color")
                .and_then(|c| c.as_array())
                .filter(|a| a.len() == 3)
                .map(|a| [a[0].as_f64().unwrap_or(0.0), a[1].as_f64().unwrap_or(0.0), a[2].as_f64().unwrap_or(0.0)])
                .unwrap_or([0.08, 0.48, 0.95])
        };
        let rect4 = |k: &str| -> [f64; 4] {
            v.get(k)
                .and_then(|c| c.as_array())
                .filter(|a| a.len() == 4)
                .map(|a| [a[0].as_f64().unwrap_or(0.0), a[1].as_f64().unwrap_or(0.0), a[2].as_f64().unwrap_or(0.0), a[3].as_f64().unwrap_or(0.0)])
                .unwrap_or([0.0, 0.0, 100.0, 30.0])
        };
        let strokes = |k: &str| -> Vec<Vec<[f64; 2]>> {
            v.get(k)
                .and_then(|a| a.as_array())
                .map(|ss| {
                    ss.iter()
                        .filter_map(|st| st.as_array())
                        .map(|pts| {
                            pts.iter()
                                .filter_map(|p| p.as_array().filter(|pa| pa.len() == 2))
                                .map(|pa| [pa[0].as_f64().unwrap_or(0.0), pa[1].as_f64().unwrap_or(0.0)])
                                .collect()
                        })
                        .collect()
                })
                .unwrap_or_default()
        };
        let base_style = || Style { color: color(), opacity: f("opacity", 1.0), width: f("width", 2.0), fill: None };

        match kind {
            "rotate_pages" => Ok(Edit::RotatePages { pages: pages("pages"), degrees: v.get("degrees").and_then(|x| x.as_i64()).unwrap_or(90) }),
            "delete_pages" => Ok(Edit::DeletePages { pages: pages("pages") }),
            "move_pages" => Ok(Edit::MovePages { pages: pages("pages"), to: u("to") }),
            "reverse_pages" => Ok(Edit::ReversePages { pages: pages("pages") }),
            "insert_blank_page" => Ok(Edit::InsertBlankPage { at: u("at"), width: f("width", 612.0), height: f("height", 792.0) }),
            "duplicate_pages" => Ok(Edit::DuplicatePages { pages: pages("pages"), at: v.get("at").and_then(|x| x.as_u64()).map(|n| n as usize) }),
            "crop_page" => {
                let which = PageBox::from_name(&s("box")).unwrap_or(PageBox::Crop);
                let margins = rect4("margins");
                let spec = if b("reset", false) { BoxSpec::Remove } else { BoxSpec::Margins(margins) };
                Ok(Edit::SetPageBox { pages: pages("pages"), which, spec })
            }
            "set_info" => Ok(Edit::SetInfo { key: s("key"), value: s("value") }),
            "add_bookmark" => Ok(Edit::AddBookmark { parent: pages("parent"), index: u("index"), title: s("title"), page: u("page"), left: None, top: None }),
            "rename_bookmark" => Ok(Edit::RenameBookmark { path: pages("path"), title: s("title") }),
            "delete_bookmark" => Ok(Edit::DeleteBookmark { path: pages("path") }),
            "comment_delete" => Ok(Edit::DeleteAnnotation { page: u("page"), index: u("index") }),
            "comment_set_contents" => Ok(Edit::SetAnnotationContents { page: u("page"), index: u("index"), text: s("text") }),
            "comment_reply" => Ok(Edit::ReplyToAnnotation { page: u("page"), index: u("index"), text: s("text"), author: s("author") }),
            "comment_set_status" => {
                let state = ReviewState::from_name(&s("state")).unwrap_or(ReviewState::None);
                Ok(Edit::SetAnnotationStatus { page: u("page"), index: u("index"), state, author: s("author") })
            }
            "comment_erase_ink" => {
                let path = strokes("path").into_iter().next().unwrap_or_default();
                Ok(Edit::EraseInk { page: u("page"), index: u("index"), path, radius: f("radius", 12.0) })
            }
            "comment_add_note" => Ok(Edit::AddAnnotation(NewAnnotation {
                page: u("page"),
                shape: Shape::Note { at: [f("x", 72.0), f("y", 72.0)], icon: NoteIcon::from_name(&s("icon")).unwrap_or_default() },
                style: base_style(),
                contents: s("contents"),
                author: s("author"),
            })),
            "comment_add_markup" => {
                let mk = match s("markup").to_ascii_lowercase().as_str() {
                    "underline" => Markup::Underline,
                    "strikeout" | "strikethrough" => Markup::StrikeOut,
                    "squiggly" => Markup::Squiggly,
                    _ => Markup::Highlight,
                };
                let quads = v
                    .get("rects")
                    .and_then(|r| r.as_array())
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|ri| ri.as_array().filter(|a| a.len() == 4))
                            .map(|a| rect_quad([a[0].as_f64().unwrap_or(0.0), a[1].as_f64().unwrap_or(0.0), a[2].as_f64().unwrap_or(0.0), a[3].as_f64().unwrap_or(0.0)]))
                            .collect()
                    })
                    .unwrap_or_default();
                Ok(Edit::AddAnnotation(NewAnnotation {
                    page: u("page"),
                    shape: Shape::TextMarkup { kind: mk, quads },
                    style: base_style(),
                    contents: s("contents"),
                    author: s("author"),
                }))
            }
            "comment_add_ink" => Ok(Edit::AddAnnotation(NewAnnotation {
                page: u("page"),
                shape: Shape::Ink { strokes: strokes("strokes") },
                style: base_style(),
                contents: s("contents"),
                author: s("author"),
            })),
            "comment_add_freetext" => Ok(Edit::AddAnnotation(NewAnnotation {
                page: u("page"),
                shape: Shape::TextBox { rect: rect4("rect"), font_size: f("font_size", 12.0) },
                style: base_style(),
                contents: s("contents"),
                author: s("author"),
            })),
            "comment_add_sound" => {
                use base64::Engine;
                let samples = base64::engine::general_purpose::STANDARD.decode(s("samples_b64")).map_err(|e| js_err(e.to_string()))?;
                Ok(Edit::AddAnnotation(NewAnnotation {
                    page: u("page"),
                    shape: Shape::Sound {
                        at: [f("x", 72.0), f("y", 72.0)],
                        rate: v.get("rate").and_then(|x| x.as_u64()).unwrap_or(16000) as u32,
                        channels: v.get("channels").and_then(|x| x.as_u64()).unwrap_or(1) as u8,
                        samples,
                    },
                    style: base_style(),
                    contents: s("contents"),
                    author: s("author"),
                }))
            }
            "fill_sign_text" => Ok(Edit::AddAnnotation(NewAnnotation {
                page: u("page"),
                shape: Shape::Typewriter { rect: rect4("rect"), font_size: f("font_size", 12.0) },
                style: base_style(),
                contents: s("contents"),
                author: s("author"),
            })),
            "fill_sign_mark" => {
                let mark = match s("mark").to_ascii_lowercase().as_str() {
                    "cross" => FillMark::Cross,
                    "dot" => FillMark::Dot,
                    "line" => FillMark::Line,
                    _ => FillMark::Check,
                };
                Ok(Edit::AddAnnotation(NewAnnotation {
                    page: u("page"),
                    shape: Shape::Mark { rect: rect4("rect"), mark },
                    style: base_style(),
                    contents: String::new(),
                    author: s("author"),
                }))
            }
            "fill_sign_signature" => Ok(Edit::AddAnnotation(NewAnnotation {
                page: u("page"),
                shape: Shape::Signature { strokes: strokes("strokes") },
                style: base_style(),
                contents: String::new(),
                author: s("author"),
            })),
            "form_fill" => {
                let val = match s("field_kind").as_str() {
                    "check" | "checkbox" => FieldValue::Check(b("checked", false)),
                    "radio" => FieldValue::Radio(v.get("value").and_then(|x| x.as_str()).map(str::to_string)),
                    "choice" | "combo" | "list" => {
                        let list = v
                            .get("values")
                            .and_then(|a| a.as_array())
                            .map(|arr| arr.iter().filter_map(|x| x.as_str().map(str::to_string)).collect())
                            .unwrap_or_default();
                        FieldValue::Choice(list)
                    }
                    _ => FieldValue::Text(s("value")),
                };
                Ok(Edit::SetFieldValue { name: s("name"), value: val })
            }
            "form_reset" => Ok(Edit::ResetForm { names: None }),
            "add_image" => {
                use base64::Engine;
                let bytes = base64::engine::general_purpose::STANDARD.decode(s("data_b64")).map_err(|e| js_err(e.to_string()))?;
                Ok(Edit::AddImage {
                    page: u("page"),
                    rect: v.get("rect").map(|_| rect4("rect")),
                    name: s("name"),
                    bytes: Arc::new(bytes),
                })
            }
            "add_attachment" => {
                use base64::Engine;
                let bytes = base64::engine::general_purpose::STANDARD.decode(s("data_b64")).map_err(|e| js_err(e.to_string()))?;
                Ok(Edit::AddAttachment {
                    name: s("name"),
                    bytes,
                    description: v.get("description").and_then(|x| x.as_str()).map(str::to_string),
                    mime: v.get("mime").and_then(|x| x.as_str()).map(str::to_string),
                })
            }
            "comment_add_attachment" => {
                use base64::Engine;
                let data = base64::engine::general_purpose::STANDARD.decode(s("data_b64")).map_err(|e| js_err(e.to_string()))?;
                Ok(Edit::AddAnnotation(NewAnnotation {
                    page: u("page"),
                    shape: Shape::Attachment {
                        at: [f("x", 72.0), f("y", 72.0)],
                        icon: AttachIcon::from_name(&s("icon")).unwrap_or_default(),
                        file: s("name"),
                        data,
                    },
                    style: base_style(),
                    contents: s("contents"),
                    author: s("author"),
                }))
            }
            "comment_add_line" => Ok(Edit::AddAnnotation(NewAnnotation {
                page: u("page"),
                shape: Shape::Line {
                    from: [f("x1", 72.0), f("y1", 72.0)],
                    to: [f("x2", 180.0), f("y2", 72.0)],
                    start: LineEnding::parse(&s("start")).unwrap_or(LineEnding::None),
                    end: LineEnding::parse(&s("end")).unwrap_or(LineEnding::OpenArrow),
                },
                style: base_style(),
                contents: s("contents"),
                author: s("author"),
            })),
            "comment_add_shape" => {
                let shape = if s("shape") == "oval" {
                    Shape::Oval { rect: rect4("rect") }
                } else {
                    Shape::Rectangle { rect: rect4("rect") }
                };
                Ok(Edit::AddAnnotation(NewAnnotation { page: u("page"), shape, style: base_style(), contents: s("contents"), author: s("author") }))
            }
            "flatten" => Ok(Edit::Flatten { comments: b("comments", true), fields: b("fields", true) }),
            "flatten_fill_sign" => Ok(Edit::FlattenFillSign),
            "sanitize" => Ok(Edit::Sanitize),
            "remove_protection" => Ok(Edit::RemoveProtection),
            "protect" => Ok(Edit::Protect(Protection {
                open_password: v.get("open_password").and_then(|x| x.as_str()).filter(|p| !p.is_empty()).map(str::to_string),
                permissions_password: v.get("owner_password").and_then(|x| x.as_str()).filter(|p| !p.is_empty()).map(str::to_string),
                printing: Printing::High,
                changes: Changes::AnyExceptExtract,
                copy: b("copy", true),
                accessibility: true,
                algorithm: pdfcraft_engine::Algorithm::Aes256,
                encrypt_metadata: true,
            })),
            other => Err(js_err(format!("unsupported action: {other}"))),
        }
    }
}

fn view_rect(p: &RenderPageInfo, r: [f32; 4]) -> Vec<f32> {
    let [ax, ay] = p.user_to_view(r[0], r[1]);
    let [bx, by] = p.user_to_view(r[2], r[3]);
    vec![ax.min(bx), ay.min(by), ax.max(bx), ay.max(by)]
}

fn rgb_u32(c: [f32; 3]) -> u32 {
    let ch = |v: f32| (v.clamp(0.0, 1.0) * 255.0).round() as u32;
    (ch(c[0]) << 16) | (ch(c[1]) << 8) | ch(c[2])
}

fn reading_blocks(text: &PageText, page: u32) -> Vec<ReadingBlockDto> {
    let mut lines: Vec<(usize, usize, f32, f32)> = Vec::new();
    for (i, g) in text.glyphs.iter().enumerate() {
        let line = text.line_of.get(i).copied().unwrap_or(0);
        match lines.last_mut() {
            Some(l) if text.line_of.get(l.0).copied() == Some(line) => {
                l.1 = i;
                l.2 = l.2.min(g.rect[1]);
                l.3 = l.3.max(g.rect[3]);
            }
            _ => lines.push((i, i, g.rect[1], g.rect[3])),
        }
    }
    let mut blocks: Vec<ReadingBlockDto> = Vec::new();
    let mut current: Option<(usize, usize, f32, f32)> = None;
    let flush = |c: Option<(usize, usize, f32, f32)>, blocks: &mut Vec<ReadingBlockDto>| {
        let Some((start, end, _, _)) = c else { return };
        let mut out = String::new();
        let mut map = Vec::new();
        for i in start..=end {
            let Some(g) = text.glyphs.get(i) else { continue };
            let new_line = i > start && text.line_of.get(i) != text.line_of.get(i - 1);
            if (new_line || text.space_before.get(i).copied().unwrap_or(false)) && !out.ends_with(' ') {
                out.push(' ');
                map.push(u32::try_from(i).unwrap_or(u32::MAX));
            }
            for ch in g.text.chars() {
                out.push(ch);
                map.push(u32::try_from(i).unwrap_or(u32::MAX));
            }
        }
        let trimmed = out.trim_end();
        if !trimmed.is_empty() {
            map.truncate(trimmed.chars().count());
            blocks.push(ReadingBlockDto {
                text: trimmed.to_string(),
                range: TextRangeDto { page, start: start as u32, end: end.saturating_add(1) as u32 },
                glyph_of_char: map,
            });
        }
    };
    for &(s, e, top, bottom) in &lines {
        let height = (bottom - top).max(0.1);
        current = match current {
            Some((cs, _, ctop, cbottom)) => {
                let prev_height = (cbottom - ctop).max(0.1);
                let gap = top - cbottom;
                let breaks = gap > prev_height * 0.5 || top < ctop - prev_height * 0.5 || (height / prev_height - 1.0).abs() > 0.3;
                if breaks {
                    flush(current, &mut blocks);
                    Some((s, e, top, bottom))
                } else {
                    Some((cs, e, top, bottom))
                }
            }
            None => Some((s, e, top, bottom)),
        };
    }
    flush(current, &mut blocks);
    blocks
}

fn document_info(d: &Document) -> DocumentInfoDto {
    let info = &d.info;
    DocumentInfoDto {
        id: d.id.0,
        name: d.name.clone(),
        pages: info.pages.iter().map(|p| PageInfoDto { width: p.width, height: p.height, label: p.label.clone(), rotation: p.rotation }).collect(),
        title: info.title.clone(),
        author: info.author.clone(),
        subject: info.subject.clone(),
        keywords: info.keywords.clone(),
        creator: info.creator.clone(),
        producer: info.producer.clone(),
        created: info.created.clone(),
        modified: info.modified.clone(),
        pdf_version: info.pdf_version.clone(),
        file_size: info.file_size as u64,
        encrypted: info.encrypted,
        tagged: info.tagged,
        read_only_reason: d.read_only_reason.clone(),
        allows_printing: d.allows_printing(),
        allows_copying: d.allows_copying(),
        allows_annotation: d.allows_annotation(),
        allows_form_filling: d.allows_form_filling(),
        allows_assembly: d.allows_assembly(),
        dirty: d.dirty,
        undo: d.can_undo().map(str::to_string),
        redo: d.can_redo().map(str::to_string),
        fields: u32::try_from(d.form.len()).unwrap_or(u32::MAX),
        has_outline: !info.outline.is_empty(),
        attachments: u32::try_from(
            info.attachments.iter().filter(|a| matches!(a.source, pdfcraft_render::AttachmentSource::Document { .. })).count(),
        )
        .unwrap_or(u32::MAX),
        signed: d.is_signed(),
        comments_hidden: d.comments_hidden(),
        generation: d.edit_generation(),
    }
}

fn flatten_outline(items: &[pdfcraft_render::OutlineItem], level: u32, out: &mut Vec<OutlineEntryDto>) {
    if level > 32 {
        return;
    }
    for item in items {
        out.push(OutlineEntryDto {
            title: item.title.clone(),
            level,
            page: item.page.and_then(|p| u32::try_from(p).ok()),
            children: u32::try_from(item.children.len()).unwrap_or(u32::MAX),
        });
        flatten_outline(&item.children, level.saturating_add(1), out);
    }
}
