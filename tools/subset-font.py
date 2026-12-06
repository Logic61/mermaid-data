#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""从本机 Noto Serif SC 生成站点用的衬线字体子集。

站点正文全部来自 data/*.js 与 js/**.js，字符集是封闭的，所以可以只保留用到的字形。
改动数据或文案后需要重新运行：

    python tools/subset-font.py

源字体路径可用环境变量 JR_SERIF_SRC 覆盖。输出 assets/fonts/NotoSerifSC-{400,500}.woff2。
"""
import glob
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.environ.get('JR_SERIF_SRC', r'C:\Windows\Fonts\NotoSerifSC-VF.ttf')
OUT_DIR = os.path.join(ROOT, 'assets', 'fonts')
WEIGHTS = (400, 500)

TEXT_GLOBS = ('*.html', 'css/*.css', 'js/*.js', 'js/pages/*.js', 'data/*.js')


def collect_chars():
    chars = set()
    for pattern in TEXT_GLOBS:
        for path in glob.glob(os.path.join(ROOT, pattern)):
            with open(path, encoding='utf-8') as fh:
                chars.update(fh.read())
    # 常用标点与数字字母兜底，避免筛选片、计数等动态拼出的字符落到后备字体
    chars.update('0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ')
    chars.update('  ')
    chars.update('·—…「」『』《》〈〉（）〔〕【】、。，；：？！“”‘’×→←↑↓≈±°′″')
    return ''.join(sorted(c for c in chars if c.isprintable() or c == ' '))


def build(text, weight):
    font = TTFont(SRC)
    if 'fvar' in font:
        font = instancer.instantiateVariableFont(font, {'wght': weight}, inplace=False)

    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.layout_features = ['kern', 'liga', 'locl', 'vert']
    opts.name_IDs = [1, 2, 3, 4, 6]
    opts.notdef_outline = True
    opts.hinting = False
    opts.desubroutinize = True

    sub = subset.Subsetter(opts)
    sub.populate(text=text)
    sub.subset(font)

    out = os.path.join(OUT_DIR, 'NotoSerifSC-%d.woff2' % weight)
    font.flavor = 'woff2'
    font.save(out)
    return out, os.path.getsize(out), font.getBestCmap()


def main():
    if not os.path.exists(SRC):
        sys.exit('找不到源字体：%s（用 JR_SERIF_SRC 指定）' % SRC)
    os.makedirs(OUT_DIR, exist_ok=True)

    text = collect_chars()
    print('字符数：%d' % len(text))
    for weight in WEIGHTS:
        path, size, cmap = build(text, weight)
        print('%s  %.0f KB' % (os.path.relpath(path, ROOT).replace('\\', '/'), size / 1024))

    missing = sorted(c for c in text if ord(c) not in cmap)
    if missing:
        # 源字体本身没有的字符（谚文、多调希腊文等）会按字回退到栈内下一个字体，不影响渲染
        print('源字体未覆盖、回退到后备字体：%s' % ''.join(missing))


if __name__ == '__main__':
    main()
