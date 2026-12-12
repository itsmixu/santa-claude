from app.judge import cap_letter, cap_words

LONG = """Dear Linus,

The elves combed through GuitarPedal, uemacs and ScrollWheel and found not a single leaked secret, which means Santa barely had to look away at all. Your commit messages read like a craftsman's diary: "Count the modes there are, rather than one more" made the reindeer laugh. Your comments explain why, not what, and the narrating ones in uemacs are mostly heirlooms from decades past.

A few lumps of coal-dust: three giant commits in GuitarPedal, and an "Update the main branch with all the recent cleanup work" that bundled up a whole sleigh. "/* Initialize the editor. */" is a comment cheering the code on.

Keep the copper pours careful and the inductors happy. Enjoy your stocking.

Warmly,
Santa Claude"""


def test_letter_capped_at_sentence_with_signoff():
    out = cap_letter(LONG)
    body = out.rsplit("\n\n", 1)[0]
    assert len(body.split()) <= 104  # greeting + 100
    assert body.count("\n\n") <= 2  # greeting + two paragraphs
    assert body.rstrip().endswith((".", "!", "?", "…", '"'))
    assert out.endswith("Santa Claude") and out.startswith("Dear Linus,")
    assert "Enjoy your stocking" not in out


def test_short_letter_untouched_and_signed():
    out = cap_letter("Dear Ada,\n\nNo secrets, no slop. Nice list.\n\nSanta Claude")
    assert out == "Dear Ada,\n\nNo secrets, no slop. Nice list.\n\nSanta Claude"
    assert cap_letter("All clean. Nice!").endswith("\n\nSanta Claude")


def test_headline_cap():
    assert len(cap_words("one two three four five six seven eight nine ten eleven twelve", 10).split()) <= 10
