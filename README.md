# PDF Studio — DevByMySelf

**ทำให้ภรรยาใช้ แบ่งปันให้ทุกคน**

**Built for my wife. Shared with everyone.**

## ภาษาไทย

PDF Studio เป็นเครื่องมือจัดการ PDF ฟรี เปิดใช้ได้ในเบราว์เซอร์โดยไม่ต้องสมัครบัญชีหรือติดตั้งโปรแกรม รองรับภาษาไทยและอังกฤษ พร้อมธีมสว่างและมืด

> ไฟล์ของคุณจะถูกประมวลผลภายในอุปกรณ์เท่านั้น ไม่มีการส่งข้อมูลไปยังเซิร์ฟเวอร์

| เครื่องมือ | วิธีใช้ |
| --- | --- |
| รวมไฟล์ PDF | เลือก PDF อย่างน้อยสองไฟล์แล้วจัดลำดับด้วยการลากหรือกดลูกศร |
| แยกไฟล์ PDF | ระบุช่วง เช่น `1-3, 5` หนึ่งช่วงจะได้ PDF หนึ่งไฟล์ หลายช่วงจะได้ ZIP |
| PDF เป็นรูปภาพ | เลือก PNG หรือ JPEG ที่ 72, 150, 300 หรือ 600 DPI เอกสารหลายหน้าจะได้ ZIP |
| รูปภาพเป็น PDF | จัดลำดับรูป PNG, JPEG, WebP, GIF, BMP หรือ AVIF แต่ละรูปจะเป็นหนึ่งหน้า |
| จัดเรียง ลบ หมุน และดูตัวอย่าง | ใช้ภาพขนาดย่อจัดการหน้า คลิกภาพเพื่อดูแบบขยาย |

หลังเปิดเว็บขณะออนไลน์และเห็นข้อความ “พร้อมใช้งานออฟไลน์” ให้เปิดจากเบราว์เซอร์เดิมได้แม้ไม่มีอินเทอร์เน็ต โปรดใช้ PDF ที่ปลดล็อกแล้ว ไฟล์ใหญ่มากและการส่งออกที่ 600 DPI ขึ้นอยู่กับหน่วยความจำและขนาด Canvas ที่เบราว์เซอร์รองรับ การแบ่งหรือรวมไฟล์อาจสูญเสียลายเซ็นดิจิทัล บุ๊กมาร์ก และการทำงานของแบบฟอร์ม

ประเมินการลดขนาด PDF แล้ว รุ่นนี้ยังไม่รวมฟีเจอร์ดังกล่าว การเขียน PDF ใหม่แบบไม่ลดคุณภาพอาจทำให้ไฟล์ใหญ่ขึ้น ส่วนการแปลงหน้าเป็นภาพแล้วบีบอัดจะลดคุณภาพและอาจสูญเสียข้อความที่ค้นหาได้

## English

PDF Studio is a free browser-based PDF toolkit with Thai and English interfaces and light and dark themes. Open it in a browser without an account or an installation.

| Tool | How to use it |
| --- | --- |
| Merge PDF | Select at least two PDFs, then drag the files or use the arrow buttons to reorder them. |
| Split PDF | Enter ranges such as `1-3, 5`. One range downloads a PDF. Multiple ranges download a ZIP. |
| PDF to images | Choose PNG or JPEG at 72, 150, 300 or 600 DPI. Multiple pages download as a ZIP. |
| Images to PDF | Arrange PNG, JPEG, WebP, GIF, BMP or AVIF files. Each image becomes one page. |
| Reorder, delete, rotate and preview | Use the page thumbnails to edit the document and click a thumbnail to enlarge it. |

After the first online visit shows “Ready for offline use,” reopen the site in the same browser without an internet connection. Use unlocked PDFs. Very large files and 600 DPI exports depend on available browser memory and canvas capacity. Page-copy operations may lose digital signatures, bookmarks and interactive form behavior.

PDF compression was evaluated and deferred. A lossless rewrite can increase the file size, while rasterizing and recompressing pages can reduce quality and remove searchable text.

## การพัฒนา / Development

ใช้ Bun และ Node.js สำหรับเครื่องมือพัฒนาเท่านั้น / Bun and Node.js are for development tooling.

```powershell
bun install --frozen-lockfile
bun run dev
bun run test
bun run build
bun x playwright install chromium
bun run test:browser
```

หาก PowerShell หา Bun ไม่พบ ให้ใช้ `& "$env:USERPROFILE\.bun\bin\bun.exe"` แทนคำสั่ง `bun` หากมี Chrome อยู่แล้ว ตั้งค่า `PDF_STUDIO_CHROME` เป็นพาธของไฟล์โปรแกรมก่อนรัน browser tests ได้

If Bun is missing from the current PowerShell session, invoke the existing executable with `& "$env:USERPROFILE\.bun\bin\bun.exe"` in place of `bun`. Set `PDF_STUDIO_CHROME` to an existing Chrome executable to run the browser suite without downloading Chromium.

`bun run preview` serves the production build at `http://localhost:4173/pdf-studio/`. The dev server also uses the `/pdf-studio/` prefix.

## โครงสร้าง / Architecture

- `src/components/` contains the file picker, sorting, previews and tool controls.
- `src/pdf/` contains the processing engines. Core PDF changes, image embedding and ZIP creation run in a dedicated Web Worker. PDF.js parses in its own worker and renders to browser canvases. Raster exports render one page at a time and release the canvas after encoding.
- `src/service-worker.js` caches the production app and bundled PDF.js assets. Document bytes stay in memory during processing. Browser storage holds the application cache and theme and language preferences.
- `dist/` is the production artifact. It contains HTML, JavaScript, CSS, workers, local fonts, PDF.js resources and license notices.

## การเผยแพร่ / Deployment

GitHub Pages ของ `dbm-labs/pdf-studio` ใช้ **Settings → Pages → Source → GitHub Actions** เวิร์กโฟลว์ตรวจ pull request และบิลด์จาก `main` ก่อนเผยแพร่เฉพาะ `dist/`

The workflow tests pull requests and publishes only the verified `dist/` artifact from `main`. The Vite base path is `/pdf-studio/`. [Live GitHub Pages site](https://dbm-labs.github.io/pdf-studio/) · [GitHub Pages workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

ตั้งค่า `PDF_STUDIO_TEST_URL=https://dbm-labs.github.io/pdf-studio/` ก่อนรัน browser tests เพื่อทดสอบเว็บที่เผยแพร่ / Set this environment variable to run the browser suite against the live site.

[Implementation status](./TASKS.md) · [Third-party licenses](./THIRD_PARTY_LICENSES.md)
