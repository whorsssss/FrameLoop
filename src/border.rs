//! A non-activating ring. The desktop and all input remain live in its center.
use super::*;

pub struct Border {
    hwnd: usize,
    thread: Option<thread::JoinHandle<()>>,
}
impl Drop for Border {
    fn drop(&mut self) {
        unsafe {
            PostMessageW(self.hwnd as HWND, WM_CLOSE, 0, 0);
        }
        if let Some(worker) = self.thread.take() {
            let _ = worker.join();
        }
    }
}
fn bounds(r: R, d: R, t: i32, excluded: bool) -> R {
    let R(x, y, w, h) = r;
    // On a display edge, move just that stroke inside only when Windows can exclude it.
    let mut a = x - t;
    let mut b = y - t;
    let mut c = x + w + t;
    let mut e = y + h + t;
    if excluded && w > 2 * t && h > 2 * t {
        a = a.max(d.0);
        b = b.max(d.1);
        c = c.min(d.0 + d.2);
        e = e.min(d.1 + d.3);
    }
    R(a, b, c - a, e - b)
}
unsafe fn paint(dc: HDC, r: RECT) {
    let red = CreateSolidBrush(0x004647ff);
    let edge = CreateSolidBrush(0x0020222c);
    FillRect(dc, &r, red);
    FrameRect(dc, &r, edge);
    DeleteObject(red);
    DeleteObject(edge);
}
unsafe extern "system" fn proc(h: HWND, msg: u32, w: usize, l: isize) -> isize {
    match msg {
        WM_NCHITTEST => HTTRANSPARENT as isize,
        WM_MOUSEACTIVATE => MA_NOACTIVATE as isize,
        WM_ERASEBKGND => 1,
        WM_PAINT => {
            let mut ps = zeroed();
            let dc = BeginPaint(h, &mut ps);
            let mut r = zeroed();
            GetClientRect(h, &mut r);
            paint(dc, r);
            EndPaint(h, &ps);
            0
        }
        WM_CLOSE => {
            DestroyWindow(h);
            0
        }
        WM_DESTROY => {
            PostQuitMessage(0);
            0
        }
        _ => DefWindowProcW(h, msg, w, l),
    }
}
unsafe fn create(r: R, desktop: R, t: i32, visible: bool) -> Res<HWND> {
    let name = wide("FrameLoop.RecordingBorder");
    let mut wc: WNDCLASSW = zeroed();
    wc.hInstance = GetModuleHandleW(null());
    wc.lpszClassName = name.as_ptr();
    wc.lpfnWndProc = Some(proc);
    RegisterClassW(&wc);
    let h = CreateWindowExW(
        WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW | WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOPMOST,
        name.as_ptr(),
        wide("FrameLoop Recording").as_ptr(),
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
        return Err(err(io::Error::last_os_error()));
    }
    let setup = || -> Res<()> {
        if SetLayeredWindowAttributes(h, 0, 255, LWA_ALPHA) == 0 {
            return Err(err(io::Error::last_os_error()));
        }
        let mut affinity = 0;
        let excluded = SetWindowDisplayAffinity(h, 0x11) != 0
            && GetWindowDisplayAffinity(h, &mut affinity) != 0
            && affinity == 0x11;
        let R(x, y, width, height) = bounds(r, desktop, t, excluded);
        if SetWindowPos(h, HWND_TOPMOST, x, y, width, height, SWP_NOACTIVATE) == 0 {
            return Err(err(io::Error::last_os_error()));
        }
        let outer = CreateRectRgn(0, 0, width, height);
        let hole = CreateRectRgn(t, t, width - t, height - t);
        let ok =
            !outer.is_null() && !hole.is_null() && CombineRgn(outer, outer, hole, RGN_DIFF) > 1;
        DeleteObject(hole);
        if !ok || SetWindowRgn(h, outer, 0) == 0 {
            DeleteObject(outer);
            return Err("Could not draw the recording border".into());
        }
        if visible {
            ShowWindow(h, SW_SHOWNOACTIVATE);
            InvalidateRect(h, null(), 0);
            UpdateWindow(h);
        }
        Ok(())
    };
    if let Err(e) = setup() {
        DestroyWindow(h);
        return Err(e);
    }
    Ok(h)
}
impl Border {
    pub fn open(r: R, d: R, scale: f64, visible: bool) -> Res<Self> {
        let t = (3. * scale).round().clamp(3., 10.) as i32;
        let (tx, rx) = mpsc::channel();
        let thread = thread::spawn(move || unsafe {
            match create(r, d, t, visible) {
                Ok(h) => {
                    if tx.send(Ok(h as usize)).is_err() {
                        DestroyWindow(h);
                        return;
                    }
                    let mut m = zeroed();
                    while GetMessageW(&mut m, nil(), 0, 0) > 0 {
                        TranslateMessage(&m);
                        DispatchMessageW(&m);
                    }
                }
                Err(e) => {
                    let _ = tx.send(Err(e));
                }
            }
        });
        Ok(Self {
            hwnd: rx.recv().map_err(err)??,
            thread: Some(thread),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn ring_geometry() {
        let d = R(-1920, 0, 1920, 1080);
        for r in [
            R(-1680, 140, 820, 520),
            d,
            R(-1920, 0, 1, 1),
            R(-800, 480, 800, 600),
        ] {
            for t in [3, 4, 6, 9] {
                let R(x, y, w, h) = bounds(r, d, t, false);
                assert_eq!((x + t, y + t, w - 2 * t, h - 2 * t), (r.0, r.1, r.2, r.3));
            }
        }
        let R(x, y, w, h) = bounds(d, d, 4, true);
        assert_eq!((x, y, w, h), (-1920, 0, 1920, 1080));
    }
    #[test]
    fn hidden_native_border() {
        for _ in 0..2 {
            let frame = Border::open(R(100, 80, 640, 480), R(0, 0, 1920, 1080), 1., false).unwrap();
            let hwnd = frame.hwnd as HWND;
            unsafe {
                assert_eq!(IsWindowVisible(hwnd), 0);
                let style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
                let flags = WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_NOACTIVATE;
                assert_eq!(style & flags, flags);
                assert_eq!(
                    SendMessageW(hwnd, WM_NCHITTEST, 0, 0),
                    HTTRANSPARENT as isize
                );
                let ring = CreateRectRgn(0, 0, 0, 0);
                assert!(GetWindowRgn(hwnd, ring) > 1);
                for (x, y) in [(0, 0), (2, 250), (643, 100), (400, 483)] {
                    assert_ne!(PtInRegion(ring, x, y), 0)
                }
                let inner = RECT {
                    left: 3,
                    top: 3,
                    right: 643,
                    bottom: 483,
                };
                assert_eq!(RectInRegion(ring, &inner), 0);
                DeleteObject(ring);
                drop(frame);
                assert_eq!(IsWindow(hwnd), 0);
            }
        }
    }
}
