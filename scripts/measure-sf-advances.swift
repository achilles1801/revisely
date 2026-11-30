// The system font's advance widths (SF Pro, as iOS draws chrome text), for the tests that check a line fits
// (jest/textWidth.ts; BEHAVIOUR.md ACT-37). Run on a Mac: `swift scripts/measure-sf-advances.swift > jest/sfAdvances.json`.
// Each style is measured at its own size, so SF Pro's optical sizes (Text under 20 pt, Display from 20) are as drawn.
import CoreText
import Foundation

let styles: [(name: String, size: CGFloat, weight: CGFloat)] = [
  ("meta", 13, 0.0),        // typeV2.meta: 13 pt regular (a row's words, the panel's quiet facts)
  ("body", 15, 0.0),        // typeV2.body: 15 pt regular (the panel's place)
  ("row", 15, 0.23),        // a row's name: 15 pt medium (500)
  ("gold", 16, 0.3),        // the Ramadan row's name: 16 pt semibold (600)
  ("figure", 16, 0.4),      // a row's figure: 16 pt bold (700)
  ("figure", 17, 0.4),      // the Ramadan row's
  ("figure", 20, 0.4),      // 20 pt bold (the week's name, a tile's value)
  ("title", 17, 0.3),       // 17 pt semibold (600): the panel's date
]
var chars = (32...126).map { Character(UnicodeScalar($0)!) }
chars += ["\u{00A0}", "\u{00B7}", "\u{2013}", "\u{2014}", "\u{2011}", "\u{2019}", "\u{2018}", "\u{201C}", "\u{201D}", "\u{2026}", "\u{2192}", "\u{203A}", "\u{00D7}"]
// What else an Activity row's strings hold (jest/rowVocabulary, which rowVocabulary.test checks).
chars += ["\u{00AB}", "\u{00BB}", "\u{00BD}", "\u{02BF}", "\u{0100}", "\u{1E63}", "\u{2212}", "\u{202F}"]
var out: [String: [String: Double]] = [:]
for s in styles {
  let traits: [CFString: Any] = [kCTFontWeightTrait: s.weight]
  let desc = CTFontDescriptorCreateWithAttributes([kCTFontTraitsAttribute: traits, kCTFontFamilyNameAttribute: ".AppleSystemUIFont"] as CFDictionary)
  let font = CTFontCreateWithFontDescriptor(desc, s.size, nil)
  var widths: [String: Double] = [:]
  for c in chars {
    let line = CTLineCreateWithAttributedString(NSAttributedString(string: String(c), attributes: [NSAttributedString.Key(kCTFontAttributeName as String): font]))
    widths[String(c)] = (CTLineGetTypographicBounds(line, nil, nil, nil) * 100).rounded() / 100
  }
  out["\(s.name)@\(Int(s.size))"] = widths
}
let data = try JSONSerialization.data(withJSONObject: out, options: [.sortedKeys])
print(String(data: data, encoding: .utf8)!)
