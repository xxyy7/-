"""Render docs/report.md into a print-ready docs/report.html (A4).

Intentionally dependency-free: supports the small Markdown subset used by the
report (headings, paragraphs, lists, pipe tables, fenced code, images, bold,
inline code, links). Used together with headless Chrome:

    chrome --headless=new --print-to-pdf=... docs/report.html
"""

from __future__ import annotations

import html
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE / "report.md"
OUT = HERE / "report.html"

COVER = """\
<section class="cover">
  <div class="cover-top">北京大学 · 2026 年秋季学期</div>
  <div class="course">计算机基础（数据结构与算法）课程大作业</div>
  <h1>五子棋变体实验室</h1>
  <p class="subtitle">一套引擎，十四种棋盘：经典 · 重力 · 旋转 · 堆叠 · 扩张 · 迷雾 · 动态 · 球面 · 六边 · 八边 · 三足鼎立 · 可移动 · 自定义 · 五行连珠</p>
  <div class="cover-rule"></div>
  <table class="cover-info">
    <tr><th>姓　　名</th><td>田象屹</td></tr>
    <tr><th>院　　系</th><td>物理学院</td></tr>
    <tr><th>学　　号</th><td>2600011576</td></tr>
    <tr><th>任课教师</th><td>严洪飞</td></tr>
    <tr><th>项目名称</th><td>五子棋变体实验室（Gomoku Variant Lab）</td></tr>
    <tr><th>项目地址</th><td><a href="https://github.com/xxyy7/-">https://github.com/xxyy7/-</a></td></tr>
    <tr><th>复核提交</th><td>main 分支（最新提交见仓库历史）</td></tr>
  </table>
  <div class="cover-note">本作业由作者独立选题、设计与验证；AI 编程助手辅助代码与文档，具体范围见正文第 9、10 节。</div>
  <div class="cover-foot">2026 年 12 月 11 日</div>
</section>
"""

CSS = """\
@page { size: A4; margin: 16mm 15mm 15mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body {
  margin: 0;
  color: #1c2129;
  font: 10.5pt/1.72 "Source Han Serif SC", "Noto Serif SC", "Songti SC", "SimSun", serif;
}
a { color: #8a5a12; text-decoration: none; border-bottom: 0.5pt solid #cfa76b; }
p { margin: 0 0 7pt; text-align: justify; orphans: 3; widows: 3; }
h1, h2, h3 { font-family: "Noto Sans SC", "Microsoft YaHei", "PingFang SC", sans-serif; }
h2 {
  font-size: 15pt;
  line-height: 1.35;
  margin: 17pt 0 8pt;
  padding-left: 9pt;
  border-left: 4pt solid #c08a35;
  break-after: avoid;
  page-break-after: avoid;
}
h3 {
  font-size: 11.5pt;
  margin: 11pt 0 5pt;
  color: #2a2f38;
  break-after: avoid;
  page-break-after: avoid;
}
strong { color: #14181e; }
code {
  font-family: Consolas, "Courier New", monospace;
  font-size: 9.3pt;
  background: #f4f1e8;
  padding: 0 2.5pt;
  border-radius: 2pt;
}
pre {
  background: #f8f6ef;
  border: 0.6pt solid #e0d9c9;
  border-left: 3pt solid #c08a35;
  padding: 7pt 9pt;
  margin: 6pt 0 10pt;
  font-size: 8.7pt;
  line-height: 1.45;
  white-space: pre-wrap;
  break-inside: avoid;
  page-break-inside: avoid;
}
pre code { background: none; padding: 0; font-size: inherit; }
table {
  width: 100%;
  border-collapse: collapse;
  margin: 6pt 0 10pt;
  font-family: "Noto Sans SC", "Microsoft YaHei", sans-serif;
  font-size: 8.7pt;
  line-height: 1.5;
  break-inside: auto;
  page-break-inside: auto;
}
thead { display: table-header-group; }
tr { break-inside: avoid; page-break-inside: avoid; }
th, td { border: 0.6pt solid #dcd4c4; padding: 3.5pt 5pt; vertical-align: top; }
th { background: #f5efe3; font-weight: 600; text-align: left; white-space: nowrap; }
tbody tr:nth-child(even) td { background: #fcfaf5; }
figure { margin: 8pt 0 10pt; text-align: center; break-inside: avoid; page-break-inside: avoid; }
figure img { width: 100%; border: 0.6pt solid #e3dccd; border-radius: 3pt; display: block; }
figcaption { font-size: 8.8pt; color: #5d6470; margin-top: 3pt; }
.grid2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 5mm;
  margin: 8pt 0 10pt;
  break-inside: avoid;
  page-break-inside: avoid;
}
.grid2 figure { margin: 0; }
.grid2 figcaption { font-size: 8.3pt; }
blockquote {
  margin: 8pt 0 10pt;
  padding: 6pt 9pt;
  border-left: 2pt solid #d8c9a8;
  background: #faf8f1;
  color: #454b55;
  font-size: 9.4pt;
}
hr { border: 0; border-top: 0.6pt solid #e6dfd0; margin: 10pt 0; }
.cover { height: 258mm; display: flex; flex-direction: column; page-break-after: always; }
.cover-top {
  font-family: "Noto Sans SC", "Microsoft YaHei", sans-serif;
  font-size: 9.5pt;
  letter-spacing: 0.16em;
  color: #8a6a33;
}
.cover .course { font-size: 11pt; color: #3c434e; margin-top: 7pt; }
.cover h1 { font-size: 30pt; letter-spacing: 0.03em; margin: 38mm 0 0; color: #171b22; }
.cover .subtitle { font-size: 13pt; color: #5b6470; margin-top: 6pt; }
.cover-rule {
  width: 48mm;
  height: 3.5pt;
  margin: 10mm 0 2mm;
  background: linear-gradient(90deg, #c08a35, #e6c68c);
}
.cover-info {
  width: 122mm;
  border-collapse: collapse;
  margin: 8mm 0 0;
  font-size: 10.5pt;
}
.cover-info th {
  width: 22mm;
  padding: 5pt 0;
  border: 0;
  background: none;
  color: #7a6a52;
  font-weight: 500;
  letter-spacing: 0.08em;
}
.cover-info td { padding: 5pt 0; border: 0; color: #20242b; }
.cover-info tr td, .cover-info tr th { background: transparent !important; }
.cover-info a { border: none; }
.cover-note {
  margin-top: 14mm;
  padding: 5pt 8pt;
  border-left: 2.5pt solid #c08a35;
  background: #faf7ef;
  color: #5a5245;
  font-size: 9pt;
  line-height: 1.6;
}
.cover-foot { margin-top: auto; font-size: 10pt; color: #6a7280; }
"""


def inline(text: str) -> str:
    text = html.escape(text)
    codes: list[str] = []

    def stash(match: re.Match[str]) -> str:
        codes.append(match.group(1))
        return f"\x00{len(codes) - 1}\x00"

    text = re.sub(r"`([^`]+)`", stash, text)
    text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"\[([^\]]+)\]\((https?://[^)]+)\)", r'<a href="\2">\1</a>', text)
    text = re.sub(r"\x00(\d+)\x00", lambda m: f"<code>{codes[int(m.group(1))]}</code>", text)
    return text


def is_table_row(line: str) -> bool:
    return line.startswith("|") and line.endswith("|")


def is_separator(line: str) -> bool:
    return bool(re.fullmatch(r"\|[\s:|-]+\|", line))


def split_row(line: str) -> list[str]:
    return [cell.strip() for cell in line.strip().strip("|").split("|")]


def convert(md: str) -> str:
    start = md.index("## 摘要")
    lines = md[start:].splitlines()
    out: list[str] = []
    para: list[str] = []
    in_grid = False
    grid_figs: list[str] = []
    first_figure = True
    list_kind: str | None = None
    list_items: list[str] = []

    def flush_para() -> None:
        nonlocal para
        if para:
            out.append("<p>" + inline(" ".join(para)) + "</p>")
            para = []

    def flush_list() -> None:
        nonlocal list_kind, list_items
        if list_kind and list_items:
            tag = "ul" if list_kind == "ul" else "ol"
            body = "".join(f"<li>{inline(item)}</li>" for item in list_items)
            out.append(f"<{tag}>{body}</{tag}>")
        list_kind, list_items = None, []

    i = 0
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        if stripped == "":
            flush_para()
            flush_list()
            i += 1
            continue

        if stripped == "<!--grid-->":
            flush_para()
            flush_list()
            grid_figs = []
            in_grid = True
            i += 1
            continue

        if stripped == "<!--/grid-->":
            flush_para()
            flush_list()
            if grid_figs:
                out.append('<div class="grid2">' + "".join(grid_figs) + "</div>")
                grid_figs = []
            in_grid = False
            i += 1
            continue

        if stripped == "<!--PB-->":
            flush_para()
            flush_list()
            out.append('<div style="page-break-after: always"></div>')
            i += 1
            continue

        if stripped.startswith("```"):
            flush_para()
            flush_list()
            block: list[str] = []
            i += 1
            while i < len(lines) and not lines[i].strip().startswith("```"):
                block.append(lines[i])
                i += 1
            i += 1
            out.append("<pre><code>" + html.escape("\n".join(block)) + "</code></pre>")
            continue

        heading = re.match(r"^(#{2,4})\s+(.*)$", stripped)
        if heading:
            flush_para()
            flush_list()
            level = len(heading.group(1))
            out.append(f"<h{level}>{inline(heading.group(2))}</h{level}>")
            i += 1
            continue

        if is_table_row(stripped) and i + 1 < len(lines) and is_separator(lines[i + 1].strip()):
            flush_para()
            flush_list()
            header = split_row(stripped)
            i += 2
            rows: list[list[str]] = []
            while i < len(lines) and is_table_row(lines[i].strip()):
                rows.append(split_row(lines[i].strip()))
                i += 1
            thead = "".join(f"<th>{inline(c)}</th>" for c in header)
            tbody = "".join(
                "<tr>" + "".join(f"<td>{inline(c)}</td>" for c in row) + "</tr>" for row in rows
            )
            out.append(f"<table><thead><tr>{thead}</tr></thead><tbody>{tbody}</tbody></table>")
            continue

        figure = re.fullmatch(r"!\[([^\]]*)\]\(([^)]+)\)", stripped)
        if figure:
            flush_para()
            flush_list()
            alt, src = figure.group(1), figure.group(2)
            hero = "" if in_grid or not first_figure else " hero"
            first_figure = False
            caption = f"<figcaption>{inline(alt)}</figcaption>" if alt else ""
            fig = (
                f'<figure class="{hero.strip()}"><img src="{html.escape(src)}" alt="{html.escape(alt)}" />'
                f"{caption}</figure>"
            )
            if in_grid:
                grid_figs.append(fig)
                if len(grid_figs) == 2:
                    out.append('<div class="grid2">' + "".join(grid_figs) + "</div>")
                    grid_figs = []
            else:
                out.append(fig)
            i += 1
            continue

        if stripped.startswith("> "):
            flush_para()
            flush_list()
            quote: list[str] = []
            while i < len(lines) and lines[i].strip().startswith("> "):
                quote.append(lines[i].strip()[2:])
                i += 1
            out.append("<blockquote><p>" + inline(" ".join(quote)) + "</p></blockquote>")
            continue

        bullet = re.match(r"^[-*]\s+(.*)$", stripped)
        ordered = re.match(r"^\d+\.\s+(.*)$", stripped)
        if bullet or ordered:
            flush_para()
            kind = "ul" if bullet else "ol"
            if list_kind != kind:
                flush_list()
                list_kind = kind
            list_items.append((bullet or ordered).group(1))
            i += 1
            continue

        if stripped == "---":
            flush_para()
            flush_list()
            out.append("<hr />")
            i += 1
            continue

        if list_kind:
            flush_list()
        para.append(stripped)
        i += 1

    flush_para()
    flush_list()
    return "\n".join(out)


def main() -> None:
    body = convert(SRC.read_text(encoding="utf-8"))
    doc = f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>五子棋变体实验室 · 课程大作业报告</title>
<style>{CSS}</style>
</head>
<body>
{COVER}
{body}
</body>
</html>
"""
    OUT.write_text(doc, encoding="utf-8")
    print(f"wrote {OUT} ({len(doc)} bytes)")


if __name__ == "__main__":
    main()
