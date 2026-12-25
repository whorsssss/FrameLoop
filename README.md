# FrameLoop

Capture a region on any monitor, draw while recording, then trim and share the result as a looping GIF or WebM video. For a still image, annotate the selection and copy or save a PNG.

[Download for Windows x64](https://github.com/whorsssss/FrameLoop/releases/latest) · [Report a bug](https://github.com/whorsssss/FrameLoop/issues/new?template=bug.yml) · [Suggest an improvement](https://github.com/whorsssss/FrameLoop/issues/new?template=idea.yml)

![FrameLoop editor with a selected text annotation, timeline and export controls](docs/images/editor.png)

## Install

1. Extract the Windows ZIP into a permanent folder. Keep **FrameLoop.exe** and **WebView2Loader.dll** together. The computer needs the Microsoft Edge WebView2 Runtime.
2. For GIF and WebM recording, install [FFmpeg](https://ffmpeg.org/download.html) with GIF and libvpx-vp9 support. Put **ffmpeg.exe** beside the app or on PATH. Restart FrameLoop after changing PATH. Still captures work without FFmpeg.
3. Run **FrameLoop.exe**. The interface is in English.
4. Choose a capture shortcut and click the check mark to apply it and launch at sign-in. To try a capture first, click the selection icon at the lower left.

<img src="docs/images/settings.png" width="664" alt="Keyboard shortcut settings">

Choosing **Print Screen** can turn off the Windows Snipping Tool binding for that key. Use **Restore shortcuts** in the footer to remove FrameLoop from startup and restore the saved Windows binding. The other capture choices are **Win + Shift + S** and **Ctrl + Alt + Shift + Y**. With the latter, Print Screen also works when the Windows binding is off.

**Your screenshot app** is an optional shortcut relay. On a fresh install, it forwards a key combination to Print Screen. Keep your screenshot app running and listening for that key. Click the field and press a different shortcut to assign it, or click **×** to leave it disabled. Apply with the check mark. The relay does not write to your screenshot app’s settings.

## Capture and annotate

Left-click the tray icon or press the capture shortcut. All monitors dim. Drag a rectangle on any screen. The annotation toolbar follows the lower-right corner of the selection. Drag the handles to resize it or drag empty space inside it with Select to move it.

![Region selection with a raw mouse path, a smoothed freehand arrow and the open brush palette](docs/images/capture.png)

- Use the pen, highlighter, line, rectangle or freehand arrow.
- Choose **T**, click and type. **Shift + Enter** inserts a line. **Enter** selects the finished text. Move it by dragging, resize it at the corners and rotate it with the upper handle. These transforms apply only to text. Double-click to edit. Text uses the bundled Caveat handwriting font, so there is nothing to install. If Lapkoi is installed in Windows, FrameLoop uses it instead.
- Click the color swatch to open the palette. Choose a preset or a custom color and set the brush size in the same panel.
- **Ctrl + Z** undoes an edit. **Delete** removes the selected annotation. **Ctrl + C** copies the image and closes the capture window. **Ctrl + S** saves a PNG. **Esc** cancels.

## Record and export

1. Click the red record button. The red border marks the recording area. The cursor is captured. Audio is not recorded.
2. Click the pen next to the timer to draw live. Open the palette from the color swatch to choose the pen color and size. Clear removes ink from subsequent frames. Turn off the pen to clear the current layer and interact with the underlying app again. Earlier frames keep their strokes.
3. Click Stop or press the capture shortcut again. Drag the timeline handles to trim. Press Space or click an empty part of the preview with Select to pause or resume. Use the arrow keys to step through frames. Annotations added in the editor appear throughout the trimmed clip.
4. Choose GIF or WebM and the frame rate. The initial rate is 12 FPS. The chosen rate also applies to the next recording. Raising it after capture repeats frames. Compare the source and encoded output with the two buttons at the top.
5. For a smaller GIF, try the palette button. It uses 64 colors without dithering. Gradients may show bands. Above 30 MB the size turns red. Copy and Save still work when encoding finishes. With lots of motion, try WebM.
6. Press **Ctrl + C** to copy the export and close the editor. If encoding is still running, FrameLoop copies the export when it is ready.

## Tray and feedback

Right-click the icon for **Settings**, **Report a bug**, **Suggest an improvement** or **Exit**. Both feedback actions are also available in Settings. Each opens a GitHub form in your browser. Review the report before submitting. Issues are public. Remove private details from screenshots.

## How it works

The Rust backend uses Win32 for the tray, keyboard shortcuts, virtual desktop capture, cursor compositing, file dialogs and clipboard. Tauri 2 hosts an HTML, CSS and JavaScript interface in WebView2. Canvas renders the annotations. LZ4-compressed frames are indexed in temporary storage so you can scrub and trim before export. FFmpeg encodes GIF with a generated palette and frame differences, or WebM with VP9, then decodes the output for preview.

Settings live in `%LOCALAPPDATA%\FrameLoop`. Captures are processed locally. Long recordings can use substantial temporary disk space. Copying an animation places a file reference on the clipboard. Keep the corresponding `%TEMP%\FrameLoop-*` file until you have pasted it.

## Build on Windows

The tested toolchain is Rust 1.88 for `x86_64-pc-windows-gnu` with MinGW tools **gcc**, **as**, **dlltool** and **windres** on PATH.

```powershell
cargo test --release --locked
cargo build --release --locked
```

The [Caveat](https://github.com/googlefonts/caveat) font in **ui/fonts** is embedded in the executable. It is licensed under the [SIL Open Font License 1.1](ui/fonts/OFL.txt).

Copy the x64 **WebView2Loader.dll** from webview2-com-sys 0.38.2 beside **target\release\FrameLoop.exe**. With FFmpeg installed, run `./target/release/FrameLoop.exe --smoke` in a writable directory. A successful run writes **FrameLoop.smoke** after checking a synthetic recording, live ink, playback controls and GIF decoding. The example screenshots above use synthetic input in the app interface.
