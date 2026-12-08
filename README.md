# PDF Studio — DevByMySelf

ทำให้ภรรยาใช้ แบ่งปันให้ทุกคน

**[เปิด PDF Studio](https://dbm-labs.github.io/pdf-studio/)**

เครื่องมือจัดการ PDF ฟรีในเบราว์เซอร์ รองรับภาษาไทยและอังกฤษ ใช้ได้ทั้งบนมือถือและคอมพิวเตอร์โดยไม่ต้องสมัครบัญชีหรือติดตั้งโปรแกรม

> ไฟล์ของคุณจะถูกประมวลผลภายในอุปกรณ์เท่านั้น ไม่มีการส่งข้อมูลไปยังเซิร์ฟเวอร์

## ใช้ทำอะไรได้บ้าง

- **รวมและแยก PDF** — ลากเพื่อจัดลำดับไฟล์ก่อนรวม เวลาแยกให้คลิกรูปย่อหรือพิมพ์ช่วงหน้า แล้วเลือกแยกไฟล์ตามช่วงหรือบันทึกทุกหน้าที่เลือกเป็น PDF ไฟล์เดียว
- **แปลง PDF เป็นรูปภาพ** — คลิกเลือกรูปย่อหรือพิมพ์ช่วงหน้า เว้นว่างเพื่อแปลงทุกหน้า เลือก PNG หรือ JPEG ที่ 72, 150, 300 หรือ 600 DPI ถ้าได้หลายรูปจะดาวน์โหลดเป็น ZIP
- **แปลงรูปภาพเป็น PDF** — เลือกและจัดลำดับรูป PNG, JPEG, WebP, GIF, BMP หรือ AVIF โดยแต่ละรูปเป็นหนึ่งหน้า
- **จัดการหน้าเอกสาร** — คลิกภาพขนาดย่อเพื่อดูแบบขยาย แล้วจัดเรียง ลบ หรือหมุนหน้าที่ต้องการ
- **เซ็น PDF** — ใช้ใบรับรอง `.p12` หรือ `.pfx` ที่มีคีย์ RSA เพื่อเซ็นดิจิทัลทั้งไฟล์ หรือลากและปรับขนาดรูปลายเซ็น PNG/JPEG บนหน้าตัวอย่าง ใช้ทั้งสองอย่างพร้อมกันได้

หลังเปิดเว็บออนไลน์ครั้งแรก ให้รอข้อความ **พร้อมใช้งานออฟไลน์** แล้วเปิดเว็บจากเบราว์เซอร์เดิมได้แม้อินเทอร์เน็ตหลุด ไฟล์ PDF ต้องปลดล็อกก่อนใช้ และการคัดลอกหน้าอาจไม่เก็บลายเซ็นดิจิทัล บุ๊กมาร์ก หรือการทำงานของแบบฟอร์ม

สำหรับการเซ็น ให้ใช้ PDF ต้นฉบับที่ยังไม่มีลายเซ็นดิจิทัล รูปลายเซ็นแสดงบนหน้าเอกสาร ส่วนใบรับรองใช้ตรวจความครบถ้วนของไฟล์และข้อมูลผู้เซ็น ความน่าเชื่อถือของใบรับรองขึ้นอยู่กับโปรแกรมตรวจสอบและผู้ออกใบรับรอง

## English

Built for my wife. Shared with everyone.

PDF Studio is a free Thai and English PDF toolkit with light and dark themes. It processes files on your device. [Open PDF Studio](https://dbm-labs.github.io/pdf-studio/)

- Merge PDFs by dragging files into order. To split a PDF, click thumbnails or enter ranges, then save the selected pages as one PDF or separate the ranges into individual PDFs. Multiple output files download as a ZIP.
- Click thumbnails or enter page ranges to export selected pages to PNG or JPEG at 72, 150, 300 or 600 DPI. Leave the selection blank to export the whole PDF. Combine PNG, JPEG, WebP, GIF, BMP and AVIF images into a PDF.
- Preview, reorder, delete and rotate pages using thumbnails.
- Sign the whole PDF with an RSA `.p12` or `.pfx`, drag and resize a PNG/JPEG signature image on a page preview, or do both together. Start with an unsigned PDF. Certificate trust depends on the issuer and the viewer.
- After the first online visit shows **Ready for offline use**, reopen the site in the same browser without an internet connection.

Use unlocked PDFs. Available memory and canvas size affect large files and 600 DPI exports. Page-copy operations may lose digital signatures, bookmarks or interactive form behavior. PDF compression was deferred because a lossless rewrite can increase file size, while raster compression can reduce quality and remove searchable text.

## Development

Run these commands with Bun and Node.js installed. Vite serves the app at the `/pdf-studio/` path.

```powershell
bun install --frozen-lockfile
bun run dev
```

```powershell
bun run test
bun run build
bun x playwright install chromium
bun run test:browser
```

Preview the production build with `bun run preview` at `http://localhost:4173/pdf-studio/`. If PowerShell cannot find Bun, run the installed executable with `& "$env:USERPROFILE\.bun\bin\bun.exe"` in place of `bun`. Set `PDF_STUDIO_CHROME` to a Chrome executable to use it for browser tests. Set `PDF_STUDIO_TEST_URL` to the hosted URL with a trailing slash to run those tests against the live site.

| Path | Role |
| --- | --- |
| `src/components/` | File picker, page thumbnails and tool controls |
| `src/pdf/` | PDF processing, image export and ZIP creation |
| `src/service-worker.js` | Offline cache for the app and local PDF.js resources |
| `dist/` | Production website, including local fonts, workers and license notices |

GitHub Actions tests changes and publishes the verified `dist/` directory from `main`. The Pages source is configured to use GitHub Actions. [Deployment workflow](.github/workflows/deploy.yml)

[Project status](TASKS.md) · [Third-party licenses](THIRD_PARTY_LICENSES.md)
