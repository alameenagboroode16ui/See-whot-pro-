# Voice files (optional - the game works without them)

The game plays a file if it exists, otherwise the phone's built-in voice reads the line.

## Two ways to name a file
1. **One voice (simplest):** the words of the line, lowercase, with dashes, in the `voices` folder.
   Examples: `voices/hold-on-jor.mp3`, `voices/i-want-triangle-jor.mp3`, `voices/last-card.mp3`, `voices/pick-four.mp3`
2. **Male + female (mixed at random):** `voices/<voice>/<key>-m.mp3` and `-f.mp3`, voice = english, pidgin, yoruba, hausa, igbo.
   Examples: `voices/pidgin/p2-4-m.mp3` (card 2, total 4), `voices/igbo/want-circle-f.mp3`, `voices/yoruba/susp-m.mp3`

`voice-script.csv` lists EVERY line with both file names. Open it in Excel or Google Sheets.

## Make them automatically
`python make-voices.py` (needs `pip install edge-tts` and internet) or open `make-voices-colab.ipynb` in Google Colab. Keep each clip short (1-3 seconds), loud and clear, MP3.

Premium voices (pidgin, yoruba, hausa, igbo) only play after the Paystack payment is accepted. English is free.

## Sound Box (optional mp3 files)
The Sound Box has exactly 6 sounds. If a file is missing, the phone speaks the text instead. Put the files in `voices/soundbox/`:
`baddest.mp3`, `i-too-good.mp3`, `you-too-sabi.mp3`, `you-na-too-sabi.mp3`, `you-sabi-se-you-bad-gon-no-worry.mp3` (Pidgin), `you-no-sabi-game.mp3`.
