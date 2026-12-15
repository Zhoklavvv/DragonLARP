"""Упаковка webapp в APK как assets/www.

aapt2 link -A на Windows кладёт файлы в zip с обратными слэшами
(assets\\www\\index.html). AssetManager такие имена не находит,
getAssets().open("www/index.html") падает, и WebView показывает
ERR_HTTP_RESPONSE_CODE_FAILURE вместо игры. Поэтому ассеты добавляются
отдельным шагом с нормальными прямыми слэшами.

    python tools/apk_assets.py DragonLARP.apk webapp
"""

import os
import sys
import zipfile


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    apk, root = sys.argv[1], sys.argv[2]
    if not os.path.isfile(apk):
        print(f"нет файла {apk}")
        return 2
    if not os.path.isdir(root):
        print(f"нет каталога {root}")
        return 2

    files = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames.sort()
        for name in sorted(filenames):
            full = os.path.join(dirpath, name)
            rel = os.path.relpath(full, root).replace(os.sep, "/")
            files.append((full, f"assets/www/{rel}"))

    with zipfile.ZipFile(apk, "a", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        existing = {info.filename for info in zf.infolist()}
        added = 0
        for full, arc in files:
            if arc in existing:
                continue
            zf.write(full, arc)
            added += 1

    total = sum(os.path.getsize(full) for full, _ in files)
    print(f"assets/www: {added} файлов, {total / (1024 * 1024):.2f} МБ")
    return 0


if __name__ == "__main__":
    sys.exit(main())
