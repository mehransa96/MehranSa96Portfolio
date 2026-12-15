# GMTec AI Journal

The two Cloudflare module Workers are deployed separately from the Pages workflow. The workflow publishes site/ and the standalone build only. A git push alone does not deploy Worker changes.

| Worker | Entry | Bindings | Routing |
| --- | --- | --- | --- |
| gmtec-portfolio | portfolio.mjs | NEWS (KV) | existing custom domains gmtec.ir and www.gmtec.ir |
| gmtec-news | worker.mjs | DB (KV), AI (Workers AI) | gmtec.ir/ai-news-api* |

Both KV bindings point to gmtec-news-archive. Reuse that namespace on redeploy. The portfolio proxy prefers the current GitHub Pages origin. If the origin lacks the news link, the proxy inserts the two links on the home page. On a 404 for the journal or either seed image, it serves the matching backup. Refresh the raw KV values static-ai-news.html, static-sheet.webp and static-audio.webp from site/ when changing the initial stories.

## Schedule and publication

Use UTC cron schedules `37 3 * * *` and `37 9 * * *`. The latter retries if nothing was published on the Tehran calendar day. A successful batch contains up to two illustrated bilingual items. Sources are RSS descriptions from OpenAI, Google, GitHub and Hugging Face in the last 72 hours. The editor ranks eligible announcements, the writer prepares both versions and the visual brief, a separate model call reviews against the supplied excerpt, and FLUX renders the image. Worker validation and the HTML renderer control structure. Verification is against the feed excerpt, and cannot guarantee factual accuracy.

The public API is read-only. Read the private KV key last for the latest run summary. Check Cron events on the gmtec-news Worker for failures before the final KV write. The posts key holds up to 60 entries. On publication, entries older than 90 days are removed. Image keys expire after 100 days. AI inference consumes Workers AI quota. No API keys are shipped to browsers.

## Checks and recovery

Run `node --test news/test.mjs` with Node 24 from the repository root. Tests use synthetic inputs. After deployment verify the public journal, both languages, source links, /ai-news-api and one image from the JSON response when populated. To pause automation remove only the two gmtec-news triggers. Existing content remains readable. To withdraw a story, save a backup of posts then remove the matching id from that JSON array. To restore a Worker use its previous Cloudflare deployment. Keep the KV namespace when rolling back.
