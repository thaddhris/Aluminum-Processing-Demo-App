# Safety evidence images

Image files are loaded by the Safety Incidents modal as evidence on every record
within a category. Two images per category, served from this folder:

| Category   | Files                                         |
|------------|-----------------------------------------------|
| Violations | `violations-1.webp`, `violations-2.jpg`       |
| Incidents  | `incidents-1.webp`, `incidents-2.jpg`         |
| Near-miss  | `near-miss-1.webp`, `near-miss-2.webp`        |
| PPE        | `ppe-1.webp`, `ppe-2.jpg`                     |
| CAPA       | re-uses `violations-1.webp` (no dedicated image yet) |
| Permits    | re-uses `violations-2.jpg` (no dedicated image yet)  |

To swap any image, drop a new file with the same name into this folder. The dev
server picks it up immediately. If a file is missing, the modal falls back to a
thematic picsum placeholder via the `<img onError>` handler so the UI never
breaks.
