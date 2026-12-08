# แผนงาน / Implementation milestones

- [x] ตรวจเวิร์กสเปซและ Bun 1.4.5 ที่ติดตั้งไว้ / Inspect workspace and installed Bun.
- [x] ตั้งค่าโปรเจกต์และล็อกเวอร์ชัน / Scaffold and lock dependencies.
- [x] พัฒนาและทดสอบเครื่องมือ PDF ทั้งเก้ารายการ รวมถึงการเซ็น PDF / Implement and test all nine PDF tools, including signing.
- [x] ตรวจหน้าเว็บภาษาไทยและอังกฤษ ธีม และเมนูมือถือ / Verify Thai and English UI, theme and mobile navigation.
- [x] ตรวจเว็บจริง ออฟไลน์ การยกเลิก และการคืนทรัพยากร / Verify browser flows, offline support, cancellation and resource cleanup.
- [x] บิลด์สำหรับ `/pdf-studio/` ตรวจแอสเซ็ต และจัดทำเอกสาร / Build for `/pdf-studio/`, verify assets and document.
- [x] เพิ่มเวิร์กโฟลว์ GitHub Actions ให้ทดสอบและส่งเฉพาะ `dist/` / Add a workflow that tests and deploys only `dist/`.
- [x] ได้รับอนุมัติให้สร้างรีโพซิทอรีสาธารณะและเผยแพร่ / Approved to create the public repository and deploy.
- [x] ตรวจ GitHub Actions และยืนยันว่าเว็บที่เผยแพร่ตอบ HTTP 200 / Verify successful deployment and an HTTP 200 response. [Workflow run](https://github.com/dbm-labs/pdf-studio/actions/runs/47771666075) · [Live site](https://dbm-labs.github.io/pdf-studio/)

## ผลการตรวจในเครื่อง / Local verification

| Check | Result |
| --- | --- |
| `bun run test` | 6 ผ่าน / 6 passed |
| `bun run build` | ผ่าน / Passed |
| `bun run test:browser` | 11 ผ่านใน Chrome บน Windows / 11 passed in Chrome on Windows |

ชุดทดสอบอ่าน PDF, PNG, JPEG และ ZIP ที่ดาวน์โหลดจริง ตรวจพาธและการแคชของ worker, ฟอนต์ไทยและแอสเซ็ต PDF.js รวมถึงประมวลผลหลังตัดการเชื่อมต่อ การทดสอบการลบไฟล์ตรวจการคืน Canvas, Worker และ URL ดาวน์โหลด

The browser suite checks actual PDF, PNG, JPEG and ZIP downloads, thumbnail selection for splitting and image export, saving noncontiguous pages to one PDF, original page numbering in exported images, assets under the Pages prefix, offline processing, and cleanup of canvases, workers and download URLs.

การทดสอบเซ็น PDF ตรวจ SHA-256 และลายเซ็น RSA จากไฟล์ดาวน์โหลดจริงขณะออฟไลน์ และเทียบตำแหน่งกับขนาดรูปลายเซ็นหลังลากบนหน้าที่หมุนและครอป / The offline signing test verifies the PDF digest and RSA signature and compares the rendered stamp with its dragged and resized preview on a cropped, rotated page.
