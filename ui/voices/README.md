Voice preview clips. Provenance: generated with Gemini `gemini-3.1-flash-tts-preview`
(original prebuilt voices Achird, Charon, Kore, Puck, Aoede, Sulafat), prompt
"Đọc tự nhiên, rõ ràng: Xin chào, mình là Kinora. Một câu lệnh, một thước phim.",
PCM → MP3 96k via ffmpeg. Same voices the pipeline uses.

SCRUM-23 adds Despina, Zephyr, Orus and Iapetus, selected by the user after
listening to eight candidates. These four clips use the same model and spoken
sentence, with a prompt requesting clear, natural Vietnamese at a brisk
conversational pace, within five seconds, without omitted or truncated words.
They were copied from the real local audition output, without regeneration:

| Voice | File | Duration | Encoding |
|---|---|---|---|
| Despina | despina.mp3 | 3.60 s | MP3, 96 kbps, 24 kHz, mono |
| Zephyr | zephyr.mp3 | 3.52 s | MP3, 96 kbps, 24 kHz, mono |
| Orus | orus.mp3 | 3.76 s | MP3, 96 kbps, 24 kHz, mono |
| Iapetus | iapetus.mp3 | 3.64 s | MP3, 96 kbps, 24 kHz, mono |

All ten voices use lowercase IDs for preview filenames. Temporary audition
scripts, unused candidates and credentials are not included here.
