use super::*;
#[cfg(test)]
pub const LIMIT: u64 = 30_000_000;
pub fn info(w: i32, h: i32) -> BITMAPINFO {
    unsafe {
        let mut b: BITMAPINFO = zeroed();
        b.bmiHeader.biSize = size_of::<BITMAPINFOHEADER>() as _;
        b.bmiHeader.biWidth = w;
        b.bmiHeader.biHeight = -h;
        b.bmiHeader.biPlanes = 1;
        b.bmiHeader.biBitCount = 32;
        b
    }
}
pub fn grab(R(x, y, w, h): R, cursor: bool) -> io::Result<Vec<u8>> {
    unsafe {
        let screen = GetDC(nil());
        let dc = CreateCompatibleDC(screen);
        let mut bits = nil();
        let bmp = CreateDIBSection(screen, &info(w, h), 0, &mut bits, nil(), 0);
        let old = SelectObject(dc, bmp);
        let ok = BitBlt(dc, 0, 0, w, h, screen, x, y, SRCCOPY | CAPTUREBLT);
        if cursor {
            let mut ci: CURSORINFO = zeroed();
            ci.cbSize = size_of::<CURSORINFO>() as _;
            if GetCursorInfo(&mut ci) != 0 && ci.flags == 1 {
                let mut ic = zeroed();
                if GetIconInfo(ci.hCursor, &mut ic) != 0 {
                    DrawIconEx(
                        dc,
                        ci.ptScreenPos.x - x - ic.xHotspot as i32,
                        ci.ptScreenPos.y - y - ic.yHotspot as i32,
                        ci.hCursor,
                        0,
                        0,
                        0,
                        nil(),
                        DI_NORMAL | DI_DEFAULTSIZE,
                    );
                    DeleteObject(ic.hbmMask);
                    DeleteObject(ic.hbmColor);
                }
            }
        }
        GdiFlush();
        let result = if ok == 0 || bits.is_null() {
            Err(io::Error::last_os_error())
        } else {
            Ok(std::slice::from_raw_parts(bits as *const u8, (w * h * 4) as usize).to_vec())
        };
        SelectObject(dc, old);
        DeleteObject(bmp);
        DeleteDC(dc);
        ReleaseDC(nil(), screen);
        result
    }
}
pub struct Frames {
    pub w: i32,
    pub h: i32,
    pub fps: usize,
    pub index: Vec<(u64, usize)>,
    file: File,
    path: PathBuf,
}
impl Drop for Frames {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.path);
    }
}
pub fn unique(ext: &str) -> PathBuf {
    static ID: AtomicUsize = AtomicUsize::new(0);
    let time = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_millis();
    std::env::temp_dir().join(format!(
        "FrameLoop-{}-{}.{ext}",
        time,
        ID.fetch_add(1, SeqCst)
    ))
}
impl Frames {
    pub fn new(w: i32, h: i32, fps: usize) -> io::Result<Self> {
        let path = unique("frames");
        let file = File::options()
            .create_new(true)
            .read(true)
            .write(true)
            .open(&path)?;
        Ok(Self {
            w,
            h,
            fps,
            file,
            path,
            index: vec![],
        })
    }
    pub fn push(&mut self, v: &[u8]) -> io::Result<()> {
        let data = lz4_flex::compress(v);
        let pos = self.file.stream_position()?;
        self.file.write_all(&data)?;
        self.index.push((pos, data.len()));
        Ok(())
    }
    pub fn get(&self, i: usize) -> io::Result<Vec<u8>> {
        use std::os::windows::fs::FileExt;
        let (pos, n) = self.index[i.min(self.index.len() - 1)];
        let mut data = vec![0; n];
        let mut off = 0;
        while off < n {
            let read = self.file.seek_read(&mut data[off..], pos + off as u64)?;
            if read == 0 {
                return Err(io::ErrorKind::UnexpectedEof.into());
            }
            off += read;
        }
        lz4_flex::decompress(&data, (self.w * self.h * 4) as usize).map_err(io::Error::other)
    }
}
pub fn record(r: R, fps: usize, stop: Arc<AtomicBool>) -> io::Result<Frames> {
    let mut f = Frames::new(r.2, r.3, fps)?;
    let start = Instant::now();
    loop {
        let mut frame = grab(r, true)?;
        let ink = LIVE.lock().unwrap().clone();
        if ink.len() == frame.len() {
            blend(&mut frame, &ink);
        }
        let target = (start.elapsed().as_secs_f64() * fps as f64).floor() as usize;
        while f.index.len() < target {
            let prev = f.index.last().copied();
            if let Some(prev) = prev {
                f.index.push(prev)
            } else {
                break;
            }
        }
        f.push(&frame)?;
        let next = Duration::from_secs_f64(f.index.len() as f64 / fps as f64);
        while start.elapsed() < next && !stop.load(SeqCst) {
            thread::sleep(Duration::from_millis(3))
        }
        if stop.load(SeqCst) {
            break;
        }
    }
    Ok(f)
}
#[derive(Clone, Copy, PartialEq)]
pub enum Format {
    Gif,
    Small,
    Web,
}
pub struct Product {
    pub path: PathBuf,
    pub bytes: u64,
    pub decoded: Frames,
    pub keep: bool,
}
impl Drop for Product {
    fn drop(&mut self) {
        if !self.keep {
            let _ = fs::remove_file(&self.path);
        }
    }
}
fn ff() -> Command {
    let local = std::env::current_exe()
        .unwrap()
        .with_file_name("ffmpeg.exe");
    let mut c = Command::new(if local.exists() {
        local
    } else {
        "ffmpeg.exe".into()
    });
    c.creation_flags(0x08000000)
        .args(["-hide_banner", "-loglevel", "error", "-nostdin", "-y"]);
    c
}
pub struct Job {
    pub src: Arc<Frames>,
    pub lo: usize,
    pub hi: usize,
    pub fps: usize,
    pub layer: Arc<Vec<u8>>,
    pub fmt: Format,
    pub cancel: Arc<AtomicBool>,
}
impl Job {
    pub fn run(self) -> io::Result<Product> {
        let s = &self.src;
        let (w, h) = (s.w, s.h);
        let count = ((self.hi - self.lo) * self.fps).div_ceil(s.fps);
        let web = self.fmt == Format::Web;
        let path = unique(if web { "webm" } else { "gif" });
        let mut out = Product {
            path,
            bytes: 0,
            decoded: Frames::new(w, h, self.fps)?,
            keep: false,
        };
        let palette = unique("png");
        let result = (|| {
            for pass in (if web { 1 } else { 0 })..=1 {
                let mut cmd = ff();
                cmd.args([
                    "-f",
                    "rawvideo",
                    "-pix_fmt",
                    "bgr0",
                    "-s",
                    &format!("{w}x{h}"),
                    "-framerate",
                    &self.fps.to_string(),
                    "-i",
                    "pipe:0",
                ]);
                if web {
                    cmd.args([
                        "-c:v",
                        "libvpx-vp9",
                        "-deadline",
                        "realtime",
                        "-cpu-used",
                        "5",
                        "-row-mt",
                        "1",
                        "-b:v",
                        "0",
                        "-crf",
                        "30",
                        "-pix_fmt",
                        "yuv444p",
                    ])
                    .arg(&out.path);
                } else if pass == 0 {
                    cmd.args([
                        "-vf",
                        if self.fmt == Format::Small {
                            "palettegen=max_colors=64:reserve_transparent=0"
                        } else {
                            "palettegen=reserve_transparent=0"
                        },
                        "-frames:v",
                        "1",
                        "-update",
                        "1",
                    ])
                    .arg(&palette);
                } else {
                    cmd.arg("-i")
                        .arg(&palette)
                        .args([
                            "-lavfi",
                            if self.fmt == Format::Small {
                                "paletteuse=dither=none:diff_mode=rectangle"
                            } else {
                                "paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle"
                            },
                            "-gifflags",
                            "+offsetting+transdiff",
                            "-loop",
                            "0",
                        ])
                        .arg(&out.path);
                }
                let mut child = cmd.stdin(Stdio::piped()).stderr(Stdio::piped()).spawn()?;
                let mut pipe = child.stdin.take().unwrap();
                let send: io::Result<()> = (|| {
                    for j in 0..count {
                        if self.cancel.load(SeqCst) {
                            return Err(io::ErrorKind::Interrupted.into());
                        }
                        let i = self.lo + j * s.fps / self.fps;
                        let mut frame = s.get(i)?;
                        blend(&mut frame, &self.layer);
                        pipe.write_all(&frame)?;
                    }
                    Ok(())
                })();
                drop(pipe);
                if send.is_err() {
                    let _ = child.kill();
                }
                let status = child.wait_with_output()?;
                if !status.status.success() {
                    return Err(io::Error::other(format!(
                        "FFmpeg {}",
                        String::from_utf8_lossy(&status.stderr)
                    )));
                }
                send?;
            }
            Ok(())
        })();
        let _ = fs::remove_file(palette);
        result?;
        out.bytes = fs::metadata(&out.path)?.len();
        let mut decoder = ff()
            .arg("-i")
            .arg(&out.path)
            .args([
                "-fps_mode",
                "passthrough",
                "-pix_fmt",
                "bgra",
                "-f",
                "rawvideo",
                "pipe:1",
            ])
            .stdout(Stdio::piped())
            .spawn()?;
        let mut pipe = decoder.stdout.take().unwrap();
        let mut raw = vec![0; (w * h * 4) as usize];
        let decode: io::Result<()> = (|| {
            while pipe.read_exact(&mut raw).is_ok() {
                if self.cancel.load(SeqCst) {
                    return Err(io::ErrorKind::Interrupted.into());
                }
                out.decoded.push(&raw)?;
            }
            Ok(())
        })();
        drop(pipe);
        if decode.is_err() {
            let _ = decoder.kill();
        }
        let status = decoder.wait()?;
        decode?;
        if !status.success() || out.decoded.index.is_empty() {
            return Err(io::Error::other("Could not preview the recording"));
        }
        Ok(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn formats_and_trim() -> io::Result<()> {
        let mut f = Frames::new(321, 181, 12)?;
        for i in 0..24 {
            let mut frame = vec![64; 321 * 181 * 4];
            for x in 0..220 {
                frame[(321 * i + x) * 4] = 255;
            }
            f.push(&frame)?;
        }
        let src = Arc::new(f);
        let mut layer = vec![0; 321 * 181 * 4];
        for p in layer.chunks_exact_mut(4).take(321 * 18) {
            p.copy_from_slice(&[255, 0, 0, 255]);
        }
        let layer = Arc::new(layer);
        for fmt in [Format::Gif, Format::Small, Format::Web] {
            let p = Job {
                src: src.clone(),
                lo: 3,
                hi: 21,
                fps: 12,
                layer: layer.clone(),
                fmt,
                cancel: Arc::default(),
            }
            .run()?;
            assert_eq!(p.bytes, fs::metadata(&p.path)?.len());
            assert!(p.bytes < LIMIT);
            assert_eq!(p.decoded.index.len(), 18);
            let v = p.decoded.get(0)?;
            assert!(v[2] > 175 && v[0] < 100);
            if fmt != Format::Web {
                let data = fs::read(&p.path)?;
                assert!(data.windows(16).any(|s| s == b"NETSCAPE2.0\x03\x01\0\0\0"))
            }
        }
        Ok(())
    }
}
