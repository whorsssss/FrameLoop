"use strict";
const english = {
  "Old screenshot": "Your screenshot app",
  "Свернуть в трей": "Minimize to tray",
  "Закрыть настройки": "Close settings",
  "Горячие клавиши": "Keyboard shortcuts",
  "Нажмите клавиши для проверки или сразу включите назначения.":
    "Press a shortcut to test it or apply your settings.",
  "Захват области": "Capture a region",
  "Клавиши FrameLoop": "FrameLoop shortcut",
  "Цифровой блок останется включён": "The numeric keypad will stay enabled",
  Отключено: "Disabled",
  Отключить: "Disable",
  "Выделить область": "Select a region",
  "Применить и запускать при входе в Windows":
    "Apply and start FrameLoop when you sign in",
  "Включить и свернуть": "Apply and minimize",
  "Вернуть назначения": "Restore shortcuts",
  "Выйти из FrameLoop": "Exit FrameLoop",
  "Сообщить об ошибке": "Report a bug",
  "Предложить улучшение": "Suggest an improvement",
  "Выделите область": "Select a region",
  Отмена: "Cancel",
  "Рисовать во время записи": "Draw while recording",
  "Цвет карандаша": "Pen color",
  "Очистить рисунок": "Clear drawing",
  Стоп: "Stop",
  Исходник: "Source",
  Результат: "Output",
  "Закрыть без сохранения": "Close without saving",
  Пробел: "Space",
  "Считаю вес…": "Calculating size…",
  "Упростить палитру GIF до 64 цветов": "Reduce GIF palette to 64 colors",
  "Частота кадров": "Frame rate",
  "Формат записи": "Recording format",
  "Зацикленный GIF": "Looping GIF",
  "Видео WebM": "WebM video",
  Сохранить: "Save",
  Копировать: "Copy",
  "Записать GIF": "Record",
  "Текст…": "Text…",
  "Введите текст, Enter для подтверждения":
    "Enter text and press Enter to confirm",
  "Выбрать для правки или удаления": "Select to edit or delete",
  "Карандаш со сглаживанием": "Smooth pen",
  Маркер: "Highlighter",
  Линия: "Line",
  Прямоугольник: "Rectangle",
  "Стрелка от руки": "Freehand arrow",
  "Стрелка-сплайн · изгиб меняется за ручки":
    "Curved arrow · drag handles to adjust",
  "Текст · кликните по кадру или начните печатать":
    "Text · click the frame or start typing",
  Белый: "White",
  Чёрный: "Black",
  "Цвет · повторный клик для выбора": "Color · click again to choose",
  "Размер кисти": "Brush size",
  "Общий размер кисти": "Brush size for all tools",
  "Отменить Ctrl+Z": "Undo Ctrl+Z",
  Удалить: "Delete",
  "Назначения включены. Проверьте клавиши или измените сочетание.":
    "Shortcuts are active. Test them here or choose a new combination.",
  "Нажмите поле и задайте клавишу": "Click the field and press a shortcut",
  "Переназначение отключено": "Shortcut disabled",
  "Перезапустите FrameLoop для подключения клавиатуры.":
    "Restart FrameLoop to enable keyboard shortcuts.",
  "При включении отключим привязку Print Screen к «Ножницам».":
    "Applying this shortcut will turn off Print Screen for Snipping Tool.",
  "Также работает Print Screen. ": "Print Screen is also active. ",
  "Крестик отключает вызов другой программы.":
    "Click × to disable the shortcut for your screenshot app.",
  "Кликните по кадру или начните печатать": "Click the frame or start typing",
  Текст: "Text",
  "Углы меняют размер, верхняя ручка поворачивает текст":
    "Drag corners to resize or the top handle to rotate",
  "Вернуть полную палитру": "Restore full palette",
  " МБ": " MB",
  Пауза: "Pause",
  Воспроизвести: "Play",
  " с": " s",
  "Назначения восстановлены": "Shortcuts restored",
  "Файл скопирован": "File copied",
  "Файл сохранён": "File saved",
  "  ·  отпускание": "  ·  key up",
  "  ·  ПО": "  ·  software",
  Ошибка: "Error",
  Проверка: "Test",
  "Не удалось построить рамку записи": "Could not draw the recording border",
  "Ошибка предпросмотра": "Could not preview the recording",
  "Выберите разные клавиши": "Choose different shortcuts",
  "Перехват клавиш недоступен": "Global shortcuts are unavailable",
  "Windows не разрешила изменение. Выберите Ctrl + Alt + Shift + Y.":
    "Windows blocked the change. Choose Ctrl + Alt + Shift + Y.",
  "Ошибка записи автозапуска": "Could not enable startup",
  "Не удалось отключить автозапуск": "Could not disable startup",
  "Не удалось вернуть параметры Windows": "Could not restore Windows settings",
  "Проверьте рамку выделения": "Check the selected region",
  "Оставьте место для таймера сверху или снизу":
    "Leave room for the timer above or below the selection",
  "Нет записи": "No recording",
  "Windows не поддерживает исключение панели из захвата":
    "Windows cannot exclude the toolbar from capture",
  Слой: "Layer",
  "Ошибка записи": "Recording failed",
  Подготовка: "Preparing",
  "Неверный слой": "Invalid layer",
  "Неверный диапазон": "Invalid range",
  "Идёт пересчёт": "Recalculating",
  "Дождитесь расчёта": "Wait for encoding to finish",
  "Буфер занят": "Clipboard is busy",
  "Не удалось экспортировать снимок": "Could not export the screenshot",
};
function tr(source) {
  return document.documentElement.lang === "en"
    ? (english[source] ?? source)
    : source;
}
const bindings = [];
function localize(lang) {
  if (!bindings.length) {
    for (const node of document.querySelectorAll("body *")) {
      for (const attr of ["aria-label", "title", "placeholder"]) {
        const text = node.getAttribute(attr);
        if (Object.hasOwn(english, text))
          bindings.push(() => node.setAttribute(attr, tr(text)));
      }
      for (const child of node.childNodes) {
        if (child.nodeType !== Node.TEXT_NODE) continue;
        const text = child.data.trim();
        if (Object.hasOwn(english, text))
          bindings.push(() => (child.data = tr(text)));
      }
    }
  }
  document.documentElement.lang = lang;
  bindings.forEach((apply) => apply());
  for (const button of document.querySelectorAll("[data-lang]")) {
    const selected = button.dataset.lang === lang;
    button.classList.toggle("on", selected);
    button.setAttribute("aria-pressed", String(selected));
  }
}
