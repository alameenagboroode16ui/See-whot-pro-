"""
SEE WHOT PRO - makes ALL voice mp3 files (male + female, Nigerian accent) in one go.

HOW TO RUN (on a computer or laptop with internet):
    1) pip install edge-tts
    2) python make-voices.py
It reads voice-script.csv and fills public/voices/ with 104 mp3 files
(english, pidgin, yoruba, igbo, hausa - each line has a -m.mp3 and a -f.mp3).
Then upload the public/voices folder to GitHub. Render updates by itself.

If a voice name is rejected, run:  edge-tts --list-voices | grep NG   and change MALE / FEMALE below.
You can run it again any time: files that already exist are skipped.
"""
import asyncio, csv, os, unicodedata
import edge_tts

MALE, FEMALE = "en-NG-AbeoNeural", "en-NG-EzinneNeural"   # Nigerian English voices
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "public", "voices")

def clean(text, vid):
    # Yoruba/Igbo/Hausa: drop the dots/accents so the Nigerian voice reads the words smoothly
    if vid in ("english", "pidgin"):
        return text
    text = text.translate({ord('Ɗ'): 'D', ord('ɗ'): 'd', ord('Ɓ'): 'B', ord('ɓ'): 'b', ord('Ƙ'): 'K', ord('ƙ'): 'k', ord('ʼ'): "'"})
    return "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c))

async def make(text, voice, path):
    for attempt in range(3):
        try:
            await edge_tts.Communicate(text, voice, rate="-5%", volume="+20%").save(path)
            return True
        except Exception as e:
            print("   retry", attempt + 1, e)
            await asyncio.sleep(2)
    return False

async def main():
    rows = list(csv.DictReader(open(os.path.join(HERE, "voice-script.csv"), encoding="utf-8-sig")))
    done = fail = 0
    for r in rows:
        vid, key, line = r["voice (folder name)"], r["key"], r["line to record"]
        os.makedirs(os.path.join(OUT, vid), exist_ok=True)
        for g, voice in (("m", MALE), ("f", FEMALE)):
            path = os.path.join(OUT, vid, f"{key}-{g}.mp3")
            if os.path.exists(path) and os.path.getsize(path) > 500:
                continue
            ok = await make(clean(line, vid), voice, path)
            print(("OK   " if ok else "FAIL ") + f"{vid}/{key}-{g}.mp3")
            done += ok; fail += (not ok)
    print(f"\nFinished. Made {done} files, {fail} failed. Folder: {OUT}")

asyncio.run(main())
