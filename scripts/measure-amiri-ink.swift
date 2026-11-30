// How far Amiri's ink reaches from the baseline, shaped by CoreText (the engine iOS draws with), as fractions of the font
// size: the highest and lowest of every word of the Qur'an (theme/v2's AMIRI_INK, which arabicFullV2's line holds), and
// of the 114 surah names as the app writes them without harakat (AMIRI_NAME_INK, arabicV2's line). The voweled surah
// names are printed too: they carry harakat, so they take arabicFullV2 (src/design/__tests__/arabicLines.test.tsx).
//
//   swift scripts/measure-amiri-ink.swift            (from the repository's root, on a Mac)
//   swift scripts/measure-amiri-ink.swift tests/scenarios/fixtures/amiriSides.json     (and write what reaches past a line's ends)
//
// Nov 22 2026, Amiri-Regular.ttf as bundled: ascent 1.124, descent 0.634 (hhea). Qur'an words: 1.481 above (ظَمَأٌۭ) and
// 0.950 below; the median word reaches 1.149 above, past the font's own ascent. Surah names: 1.001 above (الأحزاب, الأنبياء) and
// 0.651 below (القلم). Run it again if the font, the word text (src/data/quranWords.dat) or the names
// (src/lib/quranData.ts) change, and update AMIRI_INK and AMIRI_NAME_INK.

import CoreText
import Foundation

let font = URL(fileURLWithPath: "assets/fonts/Amiri-Regular.ttf") as CFURL
var error: Unmanaged<CFError>?
guard CTFontManagerRegisterFontsForURL(font, .process, &error) else {
  fatalError("Couldn't load assets/fonts/Amiri-Regular.ttf (run from the repository's root)")
}
let size: CGFloat = 100
let amiri = CTFontCreateWithName("Amiri-Regular" as CFString, size, nil)

let data = try Data(contentsOf: URL(fileURLWithPath: "src/data/quranWords.dat"))
guard let json = try JSONSerialization.jsonObject(with: data) as? [String: Any], let verses = json["uthmani"] as? [String] else {
  fatalError("src/data/quranWords.dat has no uthmani verses")
}
// Words are separated by spaces; a no-break space keeps يا أيها one word, as on the page.
let words = Set(verses.flatMap { $0.split(separator: " ").map(String.init) })

/** The highest and lowest ink of these texts, with the text that reaches each. */
func reach(_ texts: [String]) -> (above: (CGFloat, String), below: (CGFloat, String), medianAbove: CGFloat) {
  var above: [(CGFloat, String)] = []
  var below: [(CGFloat, String)] = []
  for text in texts {
    let line = CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: [kCTFontAttributeName as NSAttributedString.Key: amiri]))
    let ink = CTLineGetBoundsWithOptions(line, .useGlyphPathBounds)
    above.append(((ink.origin.y + ink.size.height) / size, text))
    below.append((-ink.origin.y / size, text))
  }
  above.sort { $0.0 < $1.0 }
  below.sort { $0.0 < $1.0 }
  return (above.last!, below.last!, above[above.count / 2].0)
}

/** Every string `field: '…'` in src/lib/quranData.ts. */
func quranData(_ field: String) throws -> [String] {
  let source = try String(contentsOfFile: "src/lib/quranData.ts", encoding: .utf8)
  let pattern = try NSRegularExpression(pattern: field + ": '([^']+)'")
  return pattern.matches(in: source, range: NSRange(source.startIndex..., in: source)).map {
    String(source[Range($0.range(at: 1), in: source)!])
  }
}

// Every letter a mark's card can draw by itself, with each sign (src/lib/reciteLive/letterPlace): an alone letter whose bowl or
// tail would hold its kasra has the shape it has at a word's start (a zero-width joiner after it).
var cardLetters: [String] = []
let cardSigns: [String] = ["\u{64E}", "\u{64F}", "\u{650}", "\u{64B}", "\u{64C}", "\u{64D}", "\u{652}", "\u{651}\u{64E}", "\u{651}\u{64F}", "\u{651}\u{650}", "\u{651}\u{64B}", "\u{651}\u{64C}", "\u{651}\u{64D}"]
let cardBowls: Set<Unicode.Scalar> = Set("\u{639}\u{63A}\u{62C}\u{62D}\u{62E}\u{645}".unicodeScalars)
for letter in "\u{621}\u{623}\u{625}\u{624}\u{626}\u{627}\u{628}\u{629}\u{62A}\u{62B}\u{62C}\u{62D}\u{62E}\u{62F}\u{630}\u{631}\u{632}\u{633}\u{634}\u{635}\u{636}\u{637}\u{638}\u{639}\u{63A}\u{641}\u{642}\u{643}\u{644}\u{645}\u{646}\u{647}\u{648}\u{649}\u{64A}".unicodeScalars {
  // An alif, and a hamza on its seat, are never doubled.
  let never = "\u{623}\u{625}\u{624}\u{626}\u{627}".unicodeScalars.contains(letter)
  for sign in cardSigns where !(never && sign.unicodeScalars.contains("\u{651}")) {
    cardLetters.append(String(letter) + sign + (cardBowls.contains(letter) ? "\u{200D}" : ""))
  }
}

let f = { (x: CGFloat) in String(format: "%.3f", x) }
print("font ascent \(f(CTFontGetAscent(amiri) / size)) descent \(f(CTFontGetDescent(amiri) / size))")
let groups: [(String, [String])] = [
  ("Qur'an words", Array(words)),
  ("surah names", try quranData("nameArabic")),
  ("voweled surah names", try quranData("nameArabicVoweled")),
  ("a card's letters", cardLetters),
]
for (name, texts) in groups {
  let r = reach(texts)
  print("\(name) (\(texts.count)): above \(f(r.above.0)) (\(r.above.1)), below \(f(r.below.0)) (\(r.below.1)), median above \(f(r.medianAbove))")
}

// How far a line's ink reaches past its ends (theme/v2's AMIRI_SIDE_INK, AyahArabic's room at the sides): a word's ink before its
// first letter's place (a line begins there, on the right) and after its last letter's, with a pause mark after it or without.
// The Quran's own text has the drawn words, so an open tanween's small meem goes (lib/recite/drawn).
let openTanween = try NSRegularExpression(pattern: "([\\u064B\\u064C][\\u0651\\u0653-\\u0655]*)\\u06ED|(\\u064D[\\u0651\\u0653-\\u0655]*)\\u06E2")
let drawnWords = words.map { openTanween.stringByReplacingMatches(in: $0, range: NSRange($0.startIndex..., in: $0), withTemplate: "$1$2") }
let pauseMarks = (0x6D6...0x6DC).map { String(Unicode.Scalar($0)!) }

/** The ink past each end of a text's own width: at its start (the right) and its end. */
func past(_ text: String) -> (start: CGFloat, end: CGFloat) {
  let line = CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: [kCTFontAttributeName as NSAttributedString.Key: amiri]))
  let ink = CTLineGetBoundsWithOptions(line, .useGlyphPathBounds)
  let width = CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
  return ((ink.origin.x + ink.size.width - width) / size, -ink.origin.x / size)
}
let starts = drawnWords.map { (past($0).start, $0) }.sorted { $0.0 < $1.0 }
let ends = drawnWords.map { (past($0).end, $0) }.sorted { $0.0 < $1.0 }
let marked = drawnWords.flatMap { w in pauseMarks.map { (past(w + "\u{A0}" + $0).end, w + $0) } }.sorted { $0.0 < $1.0 }
print("past the sides: start \(f(starts.last!.0)) (\(starts.last!.1)), end \(f(ends.last!.0)) (\(ends.last!.1)), end with a pause mark \(f(marked.last!.0)) (\(marked.last!.1))")
print("words past the start by 0.02 or more: \(starts.filter { $0.0 >= 0.02 }.count) of \(starts.count); past the end: \(ends.filter { $0.0 >= 0.02 }.count)")

// The words past the line's ends and by how much (thousandths of the size, rounded up), for the test that the room holds every
// one of them (tests/scenarios/properties/arabicSides.property.ts):
//   swift scripts/measure-amiri-ink.swift tests/scenarios/fixtures/amiriSides.json
if CommandLine.arguments.count > 1 {
  func grouped(_ reach: [(CGFloat, String)]) -> [String: [String]] {
    var out: [String: [String]] = [:]
    for (r, word) in reach where r > 0.0005 { out[String(Int((r * 1000).rounded(.up))), default: []].append(word) }
    return out.mapValues { $0.sorted() }
  }
  let sides: [String: Any] = ["start": grouped(starts), "end": grouped(ends), "marked": String(Int((marked.last!.0 * 1000).rounded(.up)))]
  let json = try JSONSerialization.data(withJSONObject: sides, options: [.sortedKeys])
  try json.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
}
