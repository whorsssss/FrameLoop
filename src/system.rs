use super::*;
pub const HOT: u32 = WM_APP + 1;
pub const TRAY: u32 = WM_APP + 2;
pub static ACTIVE: AtomicBool = AtomicBool::new(false);
pub static TEST: AtomicBool = AtomicBool::new(false);
static PRINT_ALIAS: AtomicBool = AtomicBool::new(false);
static WIN: AtomicUsize = AtomicUsize::new(0);
pub static COMBO: AtomicUsize = AtomicUsize::new(0);
pub static LISTEN: AtomicUsize = AtomicUsize::new(0);
pub static OLD: AtomicUsize = AtomicUsize::new(0);
static HELD: [AtomicBool; 256] = [const { AtomicBool::new(false) }; 256];
const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
fn reg(key: &str, name: &str, def: u32) -> u32 {
    unsafe {
        let mut v = def;
        let mut n = 4;
        if RegGetValueW(
            HKEY_CURRENT_USER,
            wide(key).as_ptr(),
            wide(name).as_ptr(),
            RRF_RT_REG_DWORD,
            nil(),
            &mut v as *mut _ as _,
            &mut n,
        ) == 0
        {
            v
        } else {
            def
        }
    }
}
pub fn snip() -> bool {
    reg(
        r"Control Panel\Keyboard",
        "PrintScreenKeyForSnippingEnabled",
        1,
    ) != 0
}
pub fn previous_shortcut() -> (u32, u32) {
    let Ok(path) = fs::read_to_string(config().join("shortcut-source")) else {
        return (0, 44);
    };
    let source = path.trim();
    (
        reg(source, "Hotkey_main_mod", 0),
        if reg(source, "Hotkey_main_enabled", 0) == 0 {
            0
        } else {
            reg(source, "Hotkey_main_vk", 0)
        },
    )
}
pub fn keys(m: u32, k: u32) -> String {
    let mut s = String::new();
    for (bit, name) in [(2, "Ctrl"), (1, "Alt"), (4, "Shift"), (8, "Win")] {
        if m & bit != 0 {
            s += name;
            s += " + "
        }
    }
    s + &match k {
        44 => "Print Screen".into(),
        144 => "Num Lock".into(),
        112..=135 => format!("F{}", k - 111),
        32 => "Space".into(),
        13 => "Enter".into(),
        48..=90 => char::from_u32(k).unwrap().to_string(),
        0 => "отключено".into(),
        _ => format!("VK {k}"),
    }
}
pub fn config() -> PathBuf {
    PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap()).join("FrameLoop")
}
pub fn pressed(v: i32) -> bool {
    unsafe { GetAsyncKeyState(v) < 0 }
}
pub fn number() -> bool {
    unsafe { GetKeyState(144) & 1 != 0 }
}
fn send(k: u8, up: bool) {
    unsafe {
        keybd_event(
            k,
            MapVirtualKeyW(k as _, 0) as _,
            if up { KEYEVENTF_KEYUP } else { 0 }
                | if k == 144 || k == 44 {
                    KEYEVENTF_EXTENDEDKEY
                } else {
                    0
                },
            0x464c50,
        )
    }
}
pub fn ensure() {
    if !number() {
        send(144, false);
        send(144, true)
    }
}
pub fn launch() {
    let (m, k) = previous_shortcut();
    if k == 0 || k > 255 {
        return;
    }
    let mut mods = vec![];
    for (bit, v) in [(2, 17), (1, 18), (4, 16), (8, 91)] {
        if m & bit != 0 && !pressed(v) {
            mods.push(v as u8);
            send(v as _, false)
        }
    }
    send(k as _, false);
    send(k as _, true);
    for v in mods.into_iter().rev() {
        send(v, true)
    }
}
pub fn apply(enable: bool, m: u32, k: u32) -> bool {
    unsafe {
        let name = wide("FrameLoop");
        let key = wide(RUN);
        let cfg = config().join("keys");
        if enable {
            let exe = wide(&format!(
                "\"{}\" --startup",
                std::env::current_exe().unwrap().display()
            ));
            if fs::write(&cfg, format!("{m} {k}")).is_err() {
                return false;
            }
            if RegSetKeyValueW(
                HKEY_CURRENT_USER,
                key.as_ptr(),
                name.as_ptr(),
                REG_SZ,
                exe.as_ptr() as _,
                (exe.len() * 2) as _,
            ) != 0
            {
                let _ = fs::remove_file(cfg);
                return false;
            }
            activate(m, k);
        } else {
            ACTIVE.store(false, SeqCst);
            let _ = fs::remove_file(&cfg);
            let code = RegDeleteKeyValueW(HKEY_CURRENT_USER, key.as_ptr(), name.as_ptr());
            if code != 0 && code != 2 {
                return false;
            }
        }
        true
    }
}
pub fn activate(m: u32, k: u32) {
    PRINT_ALIAS.store(m == 7 && k == 89 && !snip(), SeqCst);
    COMBO.store((m * 256 + k) as _, SeqCst);
    ACTIVE.store(true, SeqCst);
    if OLD.load(SeqCst) % 256 == 144 {
        ensure()
    }
}

pub fn set_snip(on: bool) -> bool {
    unsafe {
        let path = wide(r"Control Panel\Keyboard");
        let name = wide("PrintScreenKeyForSnippingEnabled");
        let n = on as u32;
        let ok = RegSetKeyValueW(
            HKEY_CURRENT_USER,
            path.as_ptr(),
            name.as_ptr(),
            REG_DWORD,
            &n as *const _ as _,
            4,
        ) == 0;
        if ok {
            SendNotifyMessageW(HWND_BROADCAST, WM_SETTINGCHANGE, 0, 0);
        }
        ok && snip() == on
    }
}
fn matches_key(test: bool, k: u32, m: u32, sc: u32) -> bool {
    let print = k == 44 || (sc == 55 && k == 255) || k == 42;
    let alt = k == 89 && m == 7;
    if test {
        return print || alt || k == 144 || k == 83 && m == 12;
    }
    ACTIVE.load(SeqCst)
        && (OLD.load(SeqCst) == (m * 256 + k) as usize
            || match COMBO.load(SeqCst) {
                44 => print && m == 0,
                1881 => alt || (PRINT_ALIAS.load(SeqCst) && print && m == 0),
                3155 => k == 83 && m == 12,
                _ => false,
            })
}
unsafe extern "system" fn hook(code: i32, w: usize, l: isize) -> isize {
    if code == 0 {
        let e = &*(l as *const KBDLLHOOKSTRUCT);
        let k = e.vkCode;
        if e.dwExtraInfo != 0x464c50 && k < 256 {
            let test = TEST.load(SeqCst);
            let up = e.flags & LLKHF_UP != 0;
            let held = &HELD[k as usize];
            if held.load(SeqCst) {
                if up {
                    held.store(false, SeqCst);
                }
                return 1;
            }
            let m = pressed(18) as u32
                + 2 * pressed(17) as u32
                + 4 * pressed(16) as u32
                + 8 * (pressed(91) || pressed(92)) as u32;
            let target = LISTEN.load(SeqCst);
            let listen = test && target != 0 && GetForegroundWindow() as usize == target;
            let take = if listen {
                !matches!(k,16..=18|91|92|160..=165)
            } else {
                matches_key(test, k, m, e.scanCode)
            };
            if !test
                && take
                && k == 89
                && m == 7
                && COMBO.load(SeqCst) == 1881
                && PRINT_ALIAS.load(SeqCst)
                && previous_shortcut() == (7, 89)
            {
                return CallNextHookEx(nil(), code, w, l);
            }
            if take && (!up || matches!(k, 42 | 44 | 255)) {
                if !up {
                    held.store(true, SeqCst);
                }
                PostMessageW(
                    WIN.load(SeqCst) as HWND,
                    HOT,
                    (m * 256 + k) as _,
                    (e.scanCode
                        + ((e.flags & 16) << 12)
                        + ((up as u32) << 17)
                        + ((test as u32) << 18)) as _,
                );
                return 1;
            }
        }
    }
    CallNextHookEx(nil(), code, w, l)
}

pub fn install(hwnd: HWND) -> bool {
    WIN.store(hwnd as _, SeqCst);
    let (tx, rx) = mpsc::channel();
    thread::spawn(move || unsafe {
        let h = SetWindowsHookExW(WH_KEYBOARD_LL, Some(hook), GetModuleHandleW(null()), 0);
        let _ = tx.send(!h.is_null());
        let mut msg = zeroed();
        while GetMessageW(&mut msg, nil(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    });
    rx.recv().unwrap_or(false)
}
pub fn dialog(h: HWND, ext: &str) -> Option<PathBuf> {
    unsafe {
        let mut of: OPENFILENAMEW = zeroed();
        let mut buf = [0u16; 4096];
        let name = wide(&format!("FrameLoop.{ext}"));
        buf[..name.len()].copy_from_slice(&name);
        let filter = wide(&format!("{} (*.{ext})\0*.{ext}\0", ext.to_uppercase()));
        let def = wide(ext);
        of.lStructSize = size_of::<OPENFILENAMEW>() as _;
        of.hwndOwner = h;
        of.lpstrFile = buf.as_mut_ptr();
        of.nMaxFile = 4096;
        of.lpstrFilter = filter.as_ptr();
        of.lpstrDefExt = def.as_ptr();
        of.Flags = OFN_OVERWRITEPROMPT | OFN_NOCHANGEDIR | OFN_PATHMUSTEXIST;
        if GetSaveFileNameW(&mut of) == 0 {
            None
        } else {
            Some(String::from_utf16_lossy(&buf[..buf.iter().position(|v| *v == 0).unwrap()]).into())
        }
    }
}
pub fn clip(h: HWND, file: Option<&Path>, image: Option<&Canvas>) -> bool {
    unsafe {
        let (format, data) = if let Some(path) = file {
            let mut v = vec![0u8; 20];
            v[0] = 20;
            v[16] = 1;
            for n in wide(&path.to_string_lossy()).into_iter().chain(Some(0)) {
                v.extend(n.to_le_bytes())
            }
            (15, v)
        } else {
            let c = image.unwrap();
            c.sync();
            let mut b = info(c.w, c.h);
            b.bmiHeader.biHeight = c.h;
            let mut v = std::slice::from_raw_parts(&b as *const _ as *const u8, 40).to_vec();
            for row in c.data.chunks_exact(c.w as usize * 4).rev() {
                v.extend_from_slice(row)
            }
            (8, v)
        };
        let mem = GlobalAlloc(GMEM_MOVEABLE, data.len());
        if mem.is_null() {
            return false;
        }
        let p = GlobalLock(mem);
        if p.is_null() {
            GlobalFree(mem);
            return false;
        }
        std::ptr::copy_nonoverlapping(data.as_ptr(), p.cast(), data.len());
        GlobalUnlock(mem);
        let mut ok = false;
        if OpenClipboard(h) != 0 {
            EmptyClipboard();
            ok = !SetClipboardData(format, mem).is_null();
            CloseClipboard();
        }
        if !ok {
            GlobalFree(mem);
        }
        ok
    }
}
pub fn monitor(p: P, work: bool) -> R {
    unsafe {
        let mut mi: MONITORINFO = zeroed();
        mi.cbSize = size_of::<MONITORINFO>() as _;
        GetMonitorInfoW(MonitorFromPoint(POINT { x: p.0, y: p.1 }, 2), &mut mi);
        let r = if work { mi.rcWork } else { mi.rcMonitor };
        R(r.left, r.top, r.right - r.left, r.bottom - r.top)
    }
}
pub fn pointer() -> P {
    unsafe {
        let mut p = zeroed();
        GetCursorPos(&mut p);
        (p.x, p.y)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn assignments() {
        assert!(matches_key(true, 44, 0, 55));
        assert!(matches_key(true, 83, 12, 31));
        assert!(matches_key(true, 144, 0, 69));
        assert!(!matches_key(false, 44, 0, 55));
        ACTIVE.store(true, SeqCst);
        COMBO.store(44, SeqCst);
        assert!(matches_key(false, 44, 0, 55));
        assert!(!matches_key(false, 89, 7, 21));
        COMBO.store(1881, SeqCst);
        assert!(!matches_key(false, 44, 0, 55));
        PRINT_ALIAS.store(true, SeqCst);
        assert!(matches_key(false, 44, 0, 55));
        assert!(!matches_key(false, 44, 2, 55));
        assert!(matches_key(false, 89, 7, 21));
        assert!(!matches_key(false, 89, 3, 21));
        OLD.store(144, SeqCst);
        assert!(matches_key(false, 144, 0, 69));
        OLD.store(0, SeqCst);
        assert!(!matches_key(false, 144, 0, 69));
        OLD.store(2 * 256 + 119, SeqCst);
        assert!(matches_key(false, 119, 2, 66));
        assert!(!matches_key(false, 119, 0, 66));
        ACTIVE.store(false, SeqCst);
    }
}
