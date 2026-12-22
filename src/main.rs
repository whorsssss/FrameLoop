#![windows_subsystem = "windows"]
use std::{
    fs::{self, File},
    io::{self, Read, Seek, Write},
    mem::{size_of, zeroed},
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    ptr::{null, null_mut as nil},
    sync::{
        atomic::{AtomicBool, AtomicUsize, Ordering::SeqCst},
        mpsc, Arc,
    },
    thread,
    time::{Duration, Instant},
};
use windows_sys::Win32::{
    Foundation::*,
    Graphics::{Gdi::*, GdiPlus::*},
    System::{DataExchange::*, LibraryLoader::*, Memory::*, Registry::*},
    UI::{Controls::Dialogs::*, Input::KeyboardAndMouse::*, Shell::*, WindowsAndMessaging::*},
};
fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(Some(0)).collect()
}
type P = (i32, i32);
#[derive(Default, Copy, Clone, Debug)]
struct R(i32, i32, i32, i32);
struct Canvas {
    data: Vec<u8>,
    w: i32,
    h: i32,
    img: *mut GpBitmap,
    g: *mut GpGraphics,
}
impl Drop for Canvas {
    fn drop(&mut self) {
        unsafe {
            GdipDeleteGraphics(self.g);
            GdipDisposeImage(self.img.cast());
        }
    }
}
impl Canvas {
    fn from(w: i32, h: i32, data: Vec<u8>) -> Self {
        unsafe {
            let (mut img, mut g) = (nil(), nil());
            assert_eq!(data.len(), w as usize * h as usize * 4);
            assert_eq!(
                GdipCreateBitmapFromScan0(w, h, w * 4, 0x22009, data.as_ptr(), &mut img),
                0
            );
            GdipGetImageGraphicsContext(img.cast(), &mut g);
            GdipSetSmoothingMode(g, 4);
            GdipSetTextRenderingHint(g, 4);
            Self { w, h, data, img, g }
        }
    }
    fn sync(&self) {
        unsafe {
            GdipFlush(self.g, 1);
        }
    }
    fn save(&self, path: &Path) -> bool {
        self.sync();
        unsafe {
            GdipSaveImageToFile(
                self.img.cast(),
                wide(&path.to_string_lossy()).as_ptr(),
                &windows_sys::core::GUID::from_u128(0x557cf406_1a04_11d3_9a73_0000f81ef32e),
                null(),
            ) == 0
        }
    }
}
unsafe fn make_icon() -> HICON {
    let mut bits = [0xff10151eu32; 32 * 32];
    for y in 0i32..32 {
        for x in 0i32..32 {
            let (i, j) = ((x - 16).abs(), (y - 16).abs());
            if (i.max(j) <= 12 && i.max(j) >= 10 && i.min(j) > 3)
                || (x >= 12 && x <= 21 && (y - 16).abs() * 3 <= (21 - x) * 2)
            {
                bits[(y * 32 + x) as usize] = GREEN
            }
        }
    }
    CreateIcon(
        GetModuleHandleW(null()),
        32,
        32,
        1,
        32,
        [0u8; 128].as_ptr(),
        bits.as_ptr().cast(),
    )
}

use serde_json::{json, Value};
use std::{
    result::Result::Ok,
    sync::{Mutex, OnceLock},
};
use tauri::{
    ipc::{InvokeBody, Request, Response},
    Manager, WebviewWindow,
};
mod system;
use system::*;
mod border;
mod media;
use media::*;
const GREEN: u32 = 0xffeeeeef;
static APP: OnceLock<tauri::AppHandle> = OnceLock::new();
static READY: AtomicBool = AtomicBool::new(false);
static HOST: AtomicUsize = AtomicUsize::new(0);
static SMOKE: AtomicBool = AtomicBool::new(false);
fn notify(name: &str, data: Value) {
    if let Some(app) = APP.get() {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.eval(format!("window.receive?.({},{})", json!(name), data));
        }
    }
}
unsafe fn tray(h: HWND, cmd: u32) {
    let mut t: NOTIFYICONDATAW = zeroed();
    t.cbSize = size_of::<NOTIFYICONDATAW>() as _;
    t.hWnd = h;
    t.uID = 1;
    t.uFlags = NIF_ICON | NIF_TIP | NIF_MESSAGE;
    t.uCallbackMessage = TRAY;
    t.hIcon = make_icon();
    let tip = wide("FrameLoop");
    t.szTip[..tip.len()].copy_from_slice(&tip);
    Shell_NotifyIconW(cmd, &t);
    DestroyIcon(t.hIcon);
}
static ENGLISH: AtomicBool = AtomicBool::new(false);
const SHOW_SETTINGS: u32 = WM_APP + 3;
fn feedback(idea: bool) -> Res<()> {
    let url = if idea {
        "https://github.com/whorsssss/FrameLoop/issues/new?template=idea.yml"
    } else {
        "https://github.com/whorsssss/FrameLoop/issues/new?template=bug.yml"
    };
    let result = unsafe {
        ShellExecuteW(
            nil(),
            wide("open").as_ptr(),
            wide(url).as_ptr(),
            null(),
            null(),
            SW_SHOWNORMAL,
        )
    };
    if result as usize <= 32 {
        return Err("Could not open GitHub".into());
    }
    Ok(())
}
unsafe fn show_menu(h: HWND) {
    let menu = CreatePopupMenu();
    if menu.is_null() {
        return;
    }
    let labels = if ENGLISH.load(SeqCst) {
        ["Settings", "Report a bug", "Suggest an improvement", "Exit"]
    } else {
        [
            "Настройки",
            "Сообщить об ошибке",
            "Предложить улучшение",
            "Выйти",
        ]
    };
    for (index, label) in labels.iter().enumerate() {
        if index == 3 {
            AppendMenuW(menu, MF_SEPARATOR, 0, null());
        }
        AppendMenuW(menu, MF_STRING, index + 1, wide(label).as_ptr());
    }
    let (x, y) = pointer();
    SetForegroundWindow(h);
    let choice = TrackPopupMenu(
        menu,
        TPM_RETURNCMD | TPM_RIGHTBUTTON | TPM_NONOTIFY,
        x,
        y,
        0,
        h,
        null(),
    );
    PostMessageW(h, WM_NULL, 0, 0);
    DestroyMenu(menu);
    match choice {
        1 => notify("action", json!("settings")),
        2 | 3 => {
            if let Err(e) = feedback(choice == 3) {
                notify("error", json!(e));
            }
        }
        4 => notify("action", json!("exit")),
        _ => {}
    }
}
unsafe extern "system" fn proc(h: HWND, m: u32, w: usize, l: isize) -> isize {
    match m {
        HOT => {
            let k = w as u32 % 256;
            if l & 262144 != 0 {
                notify(
                    "key",
                    json!({"key":w,"name":keys(w as u32/256,k),"sc":l&65535,"up":l&131072!=0,"injected":l&65536!=0}),
                )
            } else if w == OLD.load(SeqCst) {
                if k == 144 {
                    ensure();
                }
                thread::spawn(|| {
                    for _ in 0..200 {
                        if ![16, 17, 18, 91, 92].into_iter().any(pressed) {
                            launch();
                            return;
                        }
                        thread::sleep(Duration::from_millis(15));
                    }
                });
            } else {
                notify("action", json!("hot"))
            }
            0
        }
        SHOW_SETTINGS => {
            notify("action", json!("settings"));
            0
        }
        TRAY => {
            match l as u32 {
                WM_LBUTTONUP => notify("action", json!("shot")),
                WM_RBUTTONUP => show_menu(h),
                _ => {}
            }
            0
        }
        WM_CLOSE => {
            tray(h, NIM_DELETE);
            DestroyWindow(h);
            PostQuitMessage(0);
            0
        }
        _ if m >= 0xc000 && m == RegisterWindowMessageW(wide("TaskbarCreated").as_ptr()) => {
            tray(h, NIM_ADD);
            0
        }
        _ => DefWindowProcW(h, m, w, l),
    }
}
unsafe fn host(tx: mpsc::Sender<bool>) {
    let class = wide("FrameLoop.Tauri.2");
    let mut wc: WNDCLASSW = zeroed();
    wc.hInstance = GetModuleHandleW(null());
    wc.lpszClassName = class.as_ptr();
    wc.lpfnWndProc = Some(proc);
    RegisterClassW(&wc);
    let h = CreateWindowExW(
        WS_EX_TOOLWINDOW,
        class.as_ptr(),
        wide("FrameLoop").as_ptr(),
        WS_POPUP,
        0,
        0,
        1,
        1,
        nil(),
        nil(),
        wc.hInstance,
        null(),
    );
    if h.is_null() {
        return;
    }
    HOST.store(h as _, SeqCst);
    tray(h, NIM_ADD);
    let ok = install(h);
    READY.store(ok, SeqCst);
    let _ = fs::create_dir_all(config());
    OLD.store(
        fs::read_to_string(config().join("old"))
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(0),
        SeqCst,
    );
    if ok {
        let data = fs::read_to_string(config().join("keys")).unwrap_or_default();
        match data.trim() {
            "0 44" => activate(0, 44),
            "7 89" => activate(7, 89),
            "12 83" => activate(12, 83),
            _ => {}
        }
    }
    let _ = tx.send(ok);
    let mut msg = zeroed();
    while GetMessageW(&mut msg, nil(), 0, 0) > 0 {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
}
#[derive(Default)]
struct Session {
    desktop: R,
    timer: R,
    recording: R,
    screen: Vec<u8>,
    layer: Arc<Vec<u8>>,
    source: Option<Arc<Frames>>,
    result: Option<Product>,
    stop: Arc<AtomicBool>,
    job: Option<thread::JoinHandle<io::Result<Frames>>>,
    cancel: Arc<AtomicBool>,
    generation: u64,
}
static STATE: OnceLock<Mutex<Session>> = OnceLock::new();
fn state() -> std::sync::MutexGuard<'static, Session> {
    STATE.get_or_init(Default::default).lock().unwrap()
}
fn blend(data: &mut [u8], layer: &[u8]) {
    for (dst, src) in data.chunks_exact_mut(4).zip(layer.chunks_exact(4)) {
        let a = src[3] as u32;
        if a != 0 {
            for i in 0..3 {
                dst[i] = ((src[2 - i] as u32 * a + dst[i] as u32 * (255 - a) + 127) / 255) as u8
            }
        }
    }
}
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
type Res<T> = Result<T, String>;
fn settings() -> Value {
    json!({"old":OLD.load(SeqCst),"oldName":keys(OLD.load(SeqCst) as u32/256,OLD.load(SeqCst) as u32%256),"ready":READY.load(SeqCst),"snip":snip(),"english":ENGLISH.load(SeqCst),"num":number(),"active":ACTIVE.load(SeqCst),"key":COMBO.load(SeqCst),"startup":std::env::args().any(|s|s=="--startup")&&ACTIVE.load(SeqCst),"fps":fs::read_to_string(config().join("fps")).ok().and_then(|s|s.parse::<usize>().ok()).unwrap_or(12).clamp(1,30),"smoke":SMOKE.load(SeqCst)})
}
#[tauri::command]
fn control(window: WebviewWindow, cmd: String, value: u32) -> Res<Value> {
    if SMOKE.load(SeqCst) {
        if cmd == "fixture" {
            let mut f = Frames::new(320, 180, 12).map_err(err)?;
            for i in 0..6 {
                let mut frame = vec![30 + i * 3; 320 * 180 * 4];
                if i == 2 {
                    blend(&mut frame, &LIVE.lock().unwrap());
                }
                f.push(&frame).map_err(err)?;
            }
            state().source = Some(Arc::new(f));
        }
        if cmd == "verified" {
            state().source = None;
            state().result = None;
            let _ = fs::write("FrameLoop.smoke", value.to_string());
            window.app_handle().exit(0)
        }
        return Ok(settings());
    }
    match cmd.as_str() {
        "listen" => LISTEN.store(
            if value == 1 {
                window.hwnd().map_err(err)?.0 as usize
            } else {
                0
            },
            SeqCst,
        ),
        "language" => {
            fs::write(
                config().join("language"),
                if value == 1 { "en" } else { "ru" },
            )
            .map_err(err)?;
            ENGLISH.store(value == 1, SeqCst);
        }
        "bug" | "idea" => {
            feedback(cmd == "idea")?;
        }
        "focus" => {
            reveal(&window)?;
        }
        "test" => TEST.store(value == 1, SeqCst),
        "apply" => {
            let old = value >> 12;
            let value = value & 4095;
            if old != 0 && (old == value || (value == 1881 && old == 44)) {
                return Err("Выберите разные клавиши".into());
            }
            if !READY.load(SeqCst) || !matches!(value, 44 | 1881 | 3155) {
                return Err("Перехват клавиш недоступен".into());
            }
            if value == 44 && snip() {
                let path = config().join("snip-before");
                if !path.exists() {
                    fs::write(path, "1").map_err(err)?
                }
                if !set_snip(false) {
                    return Err(
                        "Windows не разрешила изменение. Выберите Ctrl + Alt + Shift + Y.".into(),
                    );
                }
            }
            fs::write(config().join("old"), old.to_string()).map_err(err)?;
            OLD.store(old as _, SeqCst);
            if !apply(true, value / 256, value % 256) {
                return Err("Ошибка записи автозапуска".into());
            }
            TEST.store(false, SeqCst);
        }
        "reset" => {
            if !apply(false, 0, 0) {
                return Err("Не удалось отключить автозапуск".into());
            }
            let path = config().join("snip-before");
            if let Ok(s) = fs::read_to_string(&path) {
                if !set_snip(s.trim() == "1") {
                    return Err("Не удалось вернуть параметры Windows".into());
                }
                let _ = fs::remove_file(path);
            }
            COMBO.store(0, SeqCst);
        }
        "drag" => window.start_dragging().map_err(err)?,
        "exit" => {
            unsafe {
                SendMessageW(HOST.load(SeqCst) as HWND, WM_CLOSE, 0, 0);
            }
            window.app_handle().exit(0)
        }
        "hide" => {
            TEST.store(false, SeqCst);
            window.hide().map_err(err)?;
            let mut s = state();
            s.cancel.store(true, SeqCst);
            s.stop.store(true, SeqCst);
            *s = Session::default();
        }
        "fps" if (1..=30).contains(&value) => {
            fs::write(config().join("fps"), value.to_string()).map_err(err)?
        }
        _ => {}
    }
    Ok(settings())
}
fn place(win: &WebviewWindow, r: R) -> Res<()> {
    win.set_position(tauri::PhysicalPosition::new(r.0, r.1))
        .map_err(err)?;
    win.set_size(tauri::PhysicalSize::new(r.2 as u32, r.3 as u32))
        .map_err(err)?;
    Ok(())
}
fn reveal(win: &WebviewWindow) -> Res<()> {
    win.show().map_err(err)?;
    win.set_focus().map_err(err)
}
#[tauri::command]
fn panel(window: WebviewWindow, kind: String) -> Res<Value> {
    if SMOKE.load(SeqCst) {
        return Ok(json!(null));
    }
    if kind == "show" {
        reveal(&window)?;
        return Ok(json!(null));
    }
    TEST.store(kind == "settings", SeqCst);
    window.hide().map_err(err)?;
    let h = window.hwnd().map_err(err)?.0 as HWND;
    unsafe {
        SetWindowDisplayAffinity(h, 0);
    }
    let R(x, y, w, height) = monitor(pointer(), true);
    let scale = window.scale_factor().unwrap_or(1.);
    let (a, b) = if kind == "settings" {
        (664., 490.)
    } else {
        (1180., 802.)
    };
    let (a, b) = (
        ((a * scale) as i32).min(w),
        ((b * scale) as i32).min(height),
    );
    if kind == "shot" {
        thread::sleep(Duration::from_millis(155));
        let r = unsafe {
            R(
                GetSystemMetrics(SM_XVIRTUALSCREEN),
                GetSystemMetrics(SM_YVIRTUALSCREEN),
                GetSystemMetrics(SM_CXVIRTUALSCREEN),
                GetSystemMetrics(SM_CYVIRTUALSCREEN),
            )
        };
        let data = grab(r, false).map_err(err)?;
        let mut s = state();
        s.desktop = r;
        s.screen = data;
        drop(s);
        place(&window, r)?;
        let screens: Vec<_> = window
            .available_monitors()
            .unwrap_or_default()
            .into_iter()
            .map(|m| {
                let p = m.position();
                let size = m.size();
                [p.x - r.0, p.y - r.1, size.width as i32, size.height as i32]
            })
            .collect();
        return Ok(json!([r.2, r.3, screens]));
    }
    place(&window, R(x + (w - a) / 2, y + (height - b) / 2, a, b))?;
    reveal(&window)?;
    Ok(settings())
}
fn area(s: &Session, [x, y, w, h]: [i32; 4]) -> Res<R> {
    if x < 0
        || y < 0
        || w <= 0
        || h <= 0
        || x.saturating_add(w) > s.desktop.2
        || y.saturating_add(h) > s.desktop.3
    {
        return Err("Проверьте рамку выделения".into());
    }
    Ok(R(x, y, w, h))
}
#[tauri::command]
fn record_area(window: WebviewWindow, region: [i32; 4], fps: usize) -> Res<()> {
    let mut s = state();
    let R(x, y, w, h) = area(&s, region)?;
    let d = s.desktop;
    let r = R(x + d.0, y + d.1, w, h);
    if !(1..=30).contains(&fps) {
        return Err("FPS".into());
    }
    window.hide().map_err(err)?;
    let z = window.scale_factor().unwrap_or(1.);
    let (a, b) = ((376. * z) as i32, (66. * z) as i32);
    let R(mx, my, mw, mh) = monitor((r.0 + w / 2, r.1 + h / 2), false);
    let py = if r.1 + h + b + 6 <= my + mh {
        y + h + 6
    } else {
        (y - b - 6).max(my - d.1)
    };
    let px = (x + w - a).clamp(mx - d.0, mx - d.0 + (mw - a).max(0));
    let hwnd = window.hwnd().map_err(err)?.0 as HWND;
    s.timer = R(px + d.0, py + d.1, a, b);
    s.recording = r;
    *LIVE.lock().unwrap() = Arc::default();
    place(&window, s.timer)?;
    if unsafe { SetWindowDisplayAffinity(hwnd, 0x11) } == 0 && py < y + h && py + b > y {
        place(&window, d)?;
        reveal(&window)?;
        return Err("Оставьте место для таймера сверху или снизу".into());
    }
    let border = match border::Border::open(r, d, z, true) {
        Ok(b) => b,
        Err(e) => {
            unsafe {
                SetWindowDisplayAffinity(hwnd, 0);
            }
            place(&window, d)?;
            reveal(&window)?;
            return Err(e);
        }
    };
    reveal(&window)?;
    s.screen = vec![];
    s.stop = Arc::default();
    let stop = s.stop.clone();
    s.job = Some(thread::spawn(move || {
        thread::sleep(Duration::from_millis(115));
        let _border = border;
        record(r, fps, stop)
    }));
    Ok(())
}
#[tauri::command]
fn live_mode(window: WebviewWindow, enabled: bool) -> Res<Value> {
    let s = state();
    if s.job.is_none() {
        return Err("Нет записи".into());
    }
    let t = s.timer;
    let r = s.recording;
    let x = t.0.min(r.0);
    let y = t.1.min(r.1);
    let whole = R(
        x,
        y,
        (t.0 + t.2).max(r.0 + r.2) - x,
        (t.1 + t.3).max(r.1 + r.3) - y,
    );
    if enabled
        && unsafe { SetWindowDisplayAffinity(window.hwnd().map_err(err)?.0 as HWND, 0x11) } == 0
    {
        return Err("Windows не поддерживает исключение панели из захвата".into());
    }
    place(&window, if enabled { whole } else { t })?;
    Ok(json!([
        whole.2,
        r.0 - x,
        r.1 - y,
        t.0 - x,
        t.1 - y,
        t.2,
        t.3
    ]))
}
static LIVE: std::sync::LazyLock<Mutex<Arc<Vec<u8>>>> = std::sync::LazyLock::new(Default::default);
#[tauri::command]
fn live_layer(request: Request<'_>) -> Res<()> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("Слой".into());
    };
    *LIVE.lock().unwrap() = Arc::new(data.clone());
    Ok(())
}
#[tauri::command]
fn stop_record() -> Res<Value> {
    let mut s = state();
    s.stop.store(true, SeqCst);
    let f = s
        .job
        .take()
        .ok_or("Нет записи")?
        .join()
        .map_err(|_| "Ошибка записи")?
        .map_err(err)?;
    *LIVE.lock().unwrap() = Arc::default();
    let data = json!([f.w, f.h, f.fps, f.index.len()]);
    s.source = Some(Arc::new(f));
    Ok(data)
}
#[tauri::command]
fn pixels(index: usize, decoded: bool) -> Res<Response> {
    let s = state();
    let mut data = if let Some(src) = &s.source {
        if decoded {
            s.result.as_ref().ok_or("Подготовка")?.decoded.get(index)
        } else {
            src.get(index)
        }
        .map_err(err)?
    } else {
        s.screen.clone()
    };
    drop(s);
    for p in data.chunks_exact_mut(4) {
        p.swap(0, 2);
        p[3] = 255
    }
    Ok(Response::new(data))
}
#[tauri::command]
fn overlay(request: Request<'_>) -> Res<()> {
    let InvokeBody::Raw(data) = request.body() else {
        return Err("Неверный слой".into());
    };
    state().layer = Arc::new(data.clone());
    Ok(())
}
#[tauri::command]
fn encode(start: usize, end: usize, fps: usize, format: String, generation: u64) -> Res<()> {
    let mut s = state();
    s.cancel.store(true, SeqCst);
    s.result = None;
    s.generation = generation;
    if end == 0 {
        return Ok(());
    }
    let src = s.source.clone().ok_or("Нет записи")?;
    if end > src.index.len() || start >= end || !(1..=30).contains(&fps) {
        return Err("Неверный диапазон".into());
    }
    s.cancel = Arc::default();
    let job = Job {
        src,
        lo: start,
        hi: end,
        fps,
        layer: s.layer.clone(),
        fmt: match format.as_str() {
            "webm" => Format::Web,
            "small" => Format::Small,
            _ => Format::Gif,
        },
        cancel: s.cancel.clone(),
    };
    thread::spawn(move || {
        let tok = job.cancel.clone();
        let res = job.run();
        let mut s = state();
        if tok.load(SeqCst) || s.generation != generation {
            return;
        }
        let data = match res {
            Ok(p) => {
                let b = p.bytes;
                s.result = Some(p);
                json!({"generation":generation,"bytes":b})
            }
            Err(e) => json!({"generation":generation,"error":e.to_string()}),
        };
        drop(s);
        notify("encoded", data);
    });
    Ok(())
}
#[tauri::command]
fn export(window: WebviewWindow, region: [i32; 4], copy: bool, generation: u64) -> Res<bool> {
    let hwnd = window.hwnd().map_err(err)?.0 as HWND;
    let mut s = state();
    if s.source.is_some() {
        if s.generation != generation {
            return Err("Идёт пересчёт".into());
        }
        let p = s.result.as_mut().ok_or("Дождитесь расчёта")?;
        if copy {
            if !clip(hwnd, Some(&p.path), None) {
                return Err("Буфер занят".into());
            }
            p.keep = true
        } else if let Some(path) = dialog(hwnd, p.path.extension().unwrap().to_str().unwrap()) {
            fs::copy(&p.path, path).map_err(err)?;
        } else {
            return Ok(false);
        }
    } else {
        let R(x, y, w, h) = area(&s, region)?;
        let mut v = Vec::new();
        for j in y..y + h {
            let i = ((j * s.desktop.2 + x) * 4) as usize;
            v.extend_from_slice(&s.screen[i..i + w as usize * 4]);
        }
        blend(&mut v, &s.layer);
        let img = Canvas::from(w, h, v);
        let ok = if copy {
            clip(hwnd, None, Some(&img))
        } else if let Some(path) = dialog(hwnd, "png") {
            img.save(&path)
        } else {
            return Ok(false);
        };
        if !ok {
            return Err("Не удалось экспортировать снимок".into());
        }
    }
    Ok(true)
}
fn main() {
    let smoke = std::env::args().any(|s| s == "--smoke");
    SMOKE.store(smoke, SeqCst);
    ENGLISH.store(
        !smoke && fs::read_to_string(config().join("language")).is_ok_and(|s| s.trim() == "en"),
        SeqCst,
    );
    unsafe {
        if !smoke {
            let old = FindWindowW(wide("FrameLoop.Tauri.2").as_ptr(), null());
            if !old.is_null() {
                PostMessageW(old, SHOW_SETTINGS, 0, 0);
                return;
            }
        }
        let mut token = 0;
        let mut input: GdiplusStartupInput = zeroed();
        input.GdiplusVersion = 1;
        GdiplusStartup(&mut token, &input, nil());
    }
    tauri::Builder::default()
        .setup(move |app| {
            let _ = APP.set(app.handle().clone());
            if !smoke {
                let (tx, rx) = mpsc::channel();
                thread::spawn(move || unsafe { host(tx) });
                let _ = rx.recv();
            }
            let win = tauri::WebviewWindowBuilder::new(
                app,
                "main",
                tauri::WebviewUrl::App("index.html".into()),
            )
            .title("FrameLoop")
            .inner_size(664., 490.)
            .transparent(true)
            .decorations(false)
            .shadow(false)
            .visible(false)
            .focused(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .disable_drag_drop_handler()
            .build()?;
            win.on_window_event(|e| {
                if let tauri::WindowEvent::CloseRequested { api, .. } = e {
                    api.prevent_close();
                    notify("action", json!("close"))
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            control,
            panel,
            record_area,
            stop_record,
            live_mode,
            live_layer,
            pixels,
            overlay,
            encode,
            export
        ])
        .run(tauri::generate_context!())
        .expect("Tauri runtime");
}
