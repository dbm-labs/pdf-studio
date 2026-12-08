# สัญญาอนุญาตไลบรารี / Third-party licenses

เวอร์ชันที่ใช้จริงอยู่ใน `bun.lock` ตัวบิลด์คัดลอกข้อความสัญญาอนุญาตและประกาศของแพ็กเกจที่ใช้บนเว็บ รวมถึงไลบรารีที่แพ็กเกจเหล่านั้นเรียกใช้ ไปยัง `dist/licenses/`

Resolved versions are recorded in `bun.lock`. The build copies the browser package and transitive dependency notices into `dist/licenses/`.

| Package | License |
| --- | --- |
| React, React DOM, dnd-kit, i18next, react-i18next, Zustand, pdf-lib, Tailwind CSS | MIT |
| `@signpdf` packages, Buffer | MIT |
| node-forge | BSD-3-Clause OR GPL-2.0. The BSD option is used here. |
| JSZip | MIT OR GPL-3.0-or-later. The MIT option is used here. |
| PDF.js (`pdfjs-dist`) and Class Variance Authority | Apache-2.0 |
| Lucide React | ISC, with additional notices in the package license |
| Noto Sans Thai Variable (Fontsource) | SIL Open Font License 1.1 |

PDF.js also supplies CMaps, standard fonts, an ICC profile, and WASM codecs. Their upstream license files are copied alongside the assets in `dist/pdf-assets/`.

Bun, Vite, TypeScript, and Playwright are development tools and are available under their upstream licenses. The deployed application ships browser assets from `dist/`.
