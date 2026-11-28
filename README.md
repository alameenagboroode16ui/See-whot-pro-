# Voice files (optional - the game also works without them)

Put the recorded files in these folders:

    public/voices/english/   public/voices/pidgin/   public/voices/yoruba/
    public/voices/igbo/      public/voices/hausa/

Each line has TWO files, one male and one female, named like this:

    p2-m.mp3   p2-f.mp3        (Pick Two)
    p3-m.mp3   p3-f.mp3        (Pick Three)
    hold-m.mp3 hold-f.mp3 ...  and so on

The full list of file names and the exact words to say is in `voice-script.csv` (open it in Excel or Google Sheets).

How the game uses them:
- Each time a voice line plays, the game picks the male or the female file at random, so the voices are mixed.
- If a file is missing, the game tries the other gender, then falls back to the phone's built-in English voice.
- Keep each clip short (1-3 seconds), loud and clear, MP3 format.

## Make all the files in one go
Run `python make-voices.py` from the main folder (needs `pip install edge-tts` and internet).
It makes every male + female mp3 with free Nigerian English voices and puts them in these folders.
Premium voices (pidgin, yoruba, igbo, hausa) only PLAY in the app after the player's payment is approved by the app. English is free for everybody.
